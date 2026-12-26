import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { generar, serializar } from "../scripts/generador.ts";
import { esquemaDatos } from "../src/datos/esquema.ts";
import { seSolapan } from "../src/dominio/disponibilidad.ts";
import { aMinutos, diaSemana } from "../src/dominio/tiempo.ts";

const datos = generar();
const { club, jugadores, liga, circuito } = datos;
const confirmados = datos.turnos.filter((t) => t.estado === "confirmado");

describe("datos de ejemplo", () => {
  it("el archivo versionado es exactamente lo que produce el generador", () => {
    const archivo = readFileSync(new URL("../datos/club-ejemplo.json", import.meta.url), "utf8");
    expect(serializar(datos)).toBe(archivo);
  });

  it("el esquema rechaza un archivo con un marcador imposible", () => {
    const partidos = circuito.partidos.map((p) => ({ ...p, marcador: "6-4 6-4 3-6" }));
    const roto = { ...datos, circuito: { ...circuito, partidos } };
    expect(esquemaDatos.safeParse(datos).success).toBe(true);
    expect(esquemaDatos.safeParse(roto).success).toBe(false);
  });

  it("ningún turno confirmado pisa a otro en la misma cancha", () => {
    const intervalo = (t: { desde: string; hasta: string }) => ({
      desde: aMinutos(t.desde),
      hasta: aMinutos(t.hasta),
    });
    const choques = confirmados.filter((a, i) =>
      confirmados
        .slice(i + 1)
        .some(
          (b) =>
            a.fecha === b.fecha && a.cancha === b.cancha && seSolapan(intervalo(a), intervalo(b)),
        ),
    );
    expect(choques).toEqual([]);
  });

  it("todos los turnos caen dentro del horario y del período del club", () => {
    for (const t of datos.turnos) {
      const horario = club.horarios.find((h) => h.dia === diaSemana(t.fecha));
      expect(horario && t.desde >= horario.abre && t.hasta <= horario.cierra).toBe(true);
      expect(t.fecha >= club.turnosDesde && t.fecha <= club.turnosHasta).toBe(true);
    }
  });

  it("los nombres de jugadores no se repiten", () => {
    expect(new Set(jugadores.map((j) => j.nombre)).size).toBe(jugadores.length);
  });

  it("cada serie de la liga tiene reservadas sus tres canchas", () => {
    for (const categoria of liga.categorias) {
      for (const s of categoria.series) {
        const canchas = confirmados.filter(
          (t) =>
            t.tipo === "liga" &&
            t.fecha === s.fecha &&
            t.desde === s.hora &&
            t.titular.startsWith(categoria.nombre),
        );
        expect(canchas).toHaveLength(3);
      }
    }
  });

  it("cada partido de marzo del circuito tiene su cancha", () => {
    const partidos = circuito.partidos.filter((p) => p.torneo === "marzo");
    expect(confirmados.filter((t) => t.tipo === "torneo")).toHaveLength(partidos.length);
  });
});
