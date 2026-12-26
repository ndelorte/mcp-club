import { readFileSync } from "node:fs";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { esquemaDatos } from "../src/datos/esquema.ts";
import { fuenteEnMemoria } from "../src/datos/fuente-json.ts";
import type { FuenteDatos } from "../src/datos/fuente.ts";
import { crearServidor } from "../src/servidor.ts";

const archivo = new URL("../datos/club-ejemplo.json", import.meta.url);
const datos = esquemaDatos.parse(JSON.parse(readFileSync(archivo, "utf8")));
const ejemplo = fuenteEnMemoria(datos);

/** Conecta un cliente MCP real con el servidor, sin levantar otro proceso. */
async function conectar(fuente: FuenteDatos = ejemplo) {
  const [ladoCliente, ladoServidor] = InMemoryTransport.createLinkedPair();
  await crearServidor(fuente, datos.club).connect(ladoServidor);
  const cliente = new Client({ name: "tests", version: "1.0.0" });
  await cliente.connect(ladoCliente);
  const llamar = async (name: string, args: Record<string, unknown>) => {
    const r = await cliente.callTool({ name, arguments: args });
    const texto = r.content.map((c) => (c.type === "text" ? c.text : "")).join("\n");
    return { error: r.isError === true, texto, datos: r.structuredContent };
  };
  return { cliente, llamar };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("contrato", () => {
  it("ofrece seis herramientas, todas de solo lectura y con esquema de salida", async () => {
    const { cliente } = await conectar();
    const { tools } = await cliente.listTools();
    expect(tools.map((t) => t.name)).toEqual([
      "canchas_libres",
      "turnos_del_dia",
      "fixture",
      "tabla_posiciones",
      "resultados_jugador",
      "ranking",
    ]);
    for (const t of tools) {
      expect(t.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
      expect(t.outputSchema).toBeDefined();
    }
  });

  it("las instrucciones avisan que los datos son ficticios y hasta cuándo llegan", async () => {
    const { cliente } = await conectar();
    expect(cliente.getInstructions()).toMatch(/ficticio.*2027-03-01 al 2027-04-04/);
  });

  it("el texto de la respuesta es el mismo JSON que los datos estructurados", async () => {
    const { llamar } = await conectar();
    const r = await llamar("tabla_posiciones", { categoria: "Damas A" });
    expect(JSON.parse(r.texto)).toEqual(r.datos);
  });
});

describe("canchas_libres", () => {
  it("devuelve los huecos donde entra la duración pedida", async () => {
    const { llamar } = await conectar();
    const r = await llamar("canchas_libres", {
      fecha: "2027-03-24",
      desde: "18:00",
      hasta: "22:00",
      duracionMinutos: 90,
    });
    expect(r.datos).toEqual({
      fecha: "2027-03-24",
      dia: "miércoles",
      franja: { desde: "18:00", hasta: "22:00" },
      duracionMinutos: 90,
      canchas: [
        { cancha: 1, huecos: [{ desde: "19:30", hasta: "21:00", inicios: ["19:30"] }] },
        { cancha: 2, huecos: [{ desde: "20:00", hasta: "22:00", inicios: ["20:00", "20:30"] }] },
        { cancha: 3, huecos: [] },
        { cancha: 4, huecos: [] },
      ],
    });
  });

  it("recorta la franja al horario del club", async () => {
    const { llamar } = await conectar();
    const pedido = { fecha: "2027-03-28", desde: "06:00", hasta: "23:00" };
    const r = await llamar("canchas_libres", pedido);
    expect(r.datos).toMatchObject({ dia: "domingo", franja: { desde: "08:00", hasta: "20:00" } });
  });

  it("un turno liberado o cancelado no ocupa la cancha, y uno fuera de servicio sí", async () => {
    const turno = { fecha: "2027-03-01", desde: "10:00", hasta: "11:00", titular: "X" };
    const { llamar } = await conectar({
      ...ejemplo,
      turnosDel: () =>
        Promise.resolve([
          { ...turno, id: "1", cancha: 1, tipo: "fijo", estado: "liberado" },
          { ...turno, id: "2", cancha: 2, tipo: "del_dia", estado: "cancelado" },
          { ...turno, id: "3", cancha: 3, tipo: "fuera_de_servicio", estado: "confirmado" },
        ]),
    });
    const pedido = { fecha: "2027-03-01", desde: "10:00", hasta: "11:00" };
    const r = await llamar("canchas_libres", pedido);
    const libre = [{ desde: "10:00", hasta: "11:00", inicios: ["10:00"] }];
    expect(r.datos).toMatchObject({
      canchas: [
        { cancha: 1, huecos: libre },
        { cancha: 2, huecos: libre },
        { cancha: 3, huecos: [] },
        { cancha: 4, huecos: libre },
      ],
    });
  });

  it("si no hay lugar, lo avisa sin marcarlo como error", async () => {
    const { llamar } = await conectar();
    const r = await llamar("canchas_libres", {
      fecha: "2027-03-24",
      desde: "21:00",
      hasta: "22:00",
      duracionMinutos: 90,
    });
    expect(r.error).toBe(false);
    expect(r.texto).toMatch(/"aviso":"No hay ninguna cancha/);
  });

  it("si el club está cerrado, lo avisa", async () => {
    const { llamar } = await conectar({
      ...ejemplo,
      club: () => Promise.resolve({ ...datos.club, horarios: [] }),
    });
    const r = await llamar("canchas_libres", { fecha: "2027-03-24" });
    expect(r.datos).toMatchObject({ franja: null, aviso: "El club está cerrado ese día." });
  });

  it.each([
    [{ fecha: "2027-02-30" }, /fecha que exista/],
    [{ fecha: "24/03/2027" }, /AAAA-MM-DD/],
    [{ fecha: "2027-06-01" }, /van del 2027-03-01 al 2027-04-04/],
    [{ fecha: "2027-03-24", desde: "18:15" }, /en punto o y media/],
    [{ fecha: "2027-03-24", desde: "20:00", hasta: "18:00" }, /al revés/],
    [{ fecha: "2027-03-28", desde: "21:00" }, /abre de 08:00 a 20:00/],
    [{ fecha: "2027-03-24", duracionMinutos: 45 }, /duracionMinutos/],
    [{ fecha: "2027-03-24", franja: "noche" }, /franja/],
  ])("explica qué está mal en %j", async (args, mensaje) => {
    const { llamar } = await conectar();
    const r = await llamar("canchas_libres", args);
    expect(r.error).toBe(true);
    expect(r.texto).toMatch(mensaje);
  });
});

describe("turnos_del_dia", () => {
  it("muestra todos los turnos confirmados y ninguno liberado o cancelado", async () => {
    const { llamar } = await conectar();
    for (const fecha of ["2027-03-01", "2027-03-22", "2027-04-04"]) {
      const delDia = datos.turnos.filter((t) => t.fecha === fecha);
      const confirmados = delDia.filter((t) => t.estado === "confirmado").map((t) => t.id);
      const r = await llamar("turnos_del_dia", { fecha });
      const { turnos } = r.datos as { turnos: { id: string }[] };
      expect(turnos.map((t) => t.id).sort()).toEqual(confirmados.sort());
    }
    expect(datos.turnos.some((t) => t.fecha === "2027-03-22" && t.estado !== "confirmado")).toBe(
      true,
    );
  });

  it.each(["2027-02-28", "2027-04-05"])("para el %s avisa que no hay datos", async (fecha) => {
    const { llamar } = await conectar();
    const r = await llamar("turnos_del_dia", { fecha });
    expect(r.error).toBe(true);
    expect(r.texto).toMatch(/No hay turnos cargados/);
  });

  it("filtra por cancha y tipo", async () => {
    const { llamar } = await conectar();
    const r = await llamar("turnos_del_dia", { fecha: "2027-03-27", cancha: 1, tipo: "liga" });
    const { turnos } = r.datos as { turnos: { cancha: number; tipo: string }[] };
    expect(turnos).toHaveLength(6);
    expect(turnos.every((t) => t.cancha === 1 && t.tipo === "liga")).toBe(true);
  });

  it("no deja pasar contacto ni pagos aunque la fuente los traiga", async () => {
    const { llamar } = await conectar({
      ...ejemplo,
      turnosDel: async (fecha) =>
        (await ejemplo.turnosDel(fecha)).map((t) => ({ ...t, telefono: "000", pagado: 5000 })),
    });
    const r = await llamar("turnos_del_dia", { fecha: "2027-03-24" });
    const { turnos } = r.datos as { turnos: object[] };
    expect(turnos.length).toBeGreaterThan(0);
    for (const t of turnos) {
      expect(Object.keys(t).sort()).toEqual(["cancha", "desde", "hasta", "id", "tipo", "titular"]);
    }
    expect(r.texto).not.toMatch(/telefono|pagado/);
  });

  it("una cancha que no existe devuelve las que hay", async () => {
    const { llamar } = await conectar();
    const r = await llamar("turnos_del_dia", { fecha: "2027-03-24", cancha: 9 });
    expect(r.error).toBe(true);
    expect(r.texto).toMatch(/1, 2, 3, 4/);
  });

  it("si no hay turnos con esos filtros, lo avisa", async () => {
    const { llamar } = await conectar();
    const r = await llamar("turnos_del_dia", { fecha: "2027-03-24", tipo: "torneo" });
    expect(r.error).toBe(false);
    expect(r.datos).toMatchObject({
      turnos: [],
      aviso: "No hay turnos confirmados con esos filtros.",
    });
  });
});

describe("competencias", () => {
  it("el fixture separa lo jugado de lo pendiente", async () => {
    const { llamar } = await conectar();
    const series = async (estado?: string) => {
      const r = await llamar("fixture", { categoria: "caballeros a", ...(estado && { estado }) });
      return (r.datos as { series: { estado: string; resultado: string | null }[] }).series;
    };
    const jugadas = await series("jugadas");
    const pendientes = await series("pendientes");
    expect(jugadas).toHaveLength(9);
    expect(jugadas.every((s) => s.resultado !== null)).toBe(true);
    expect(jugadas.filter((s) => s.estado === "walkover")).toHaveLength(1);
    expect(pendientes).toHaveLength(6);
    expect(pendientes.every((s) => s.resultado === null)).toBe(true);
    expect(await series()).toHaveLength(15);
  });

  it("el ganador de cada serie es el que ganó más partidos", async () => {
    const { llamar } = await conectar();
    const r = await llamar("fixture", { categoria: "Damas A", estado: "jugadas" });
    const { series } = r.datos as {
      series: { local: string; visitante: string; resultado: string; ganador: string }[];
    };
    for (const s of series) {
      const [local = 0, visitante = 0] = s.resultado.split("-").map(Number);
      expect(s.ganador).toBe(local > visitante ? s.local : s.visitante);
    }
  });

  it("la tabla coincide con los ganadores que muestra el fixture", async () => {
    const { llamar } = await conectar();
    const tabla = await llamar("tabla_posiciones", { categoria: "Damas A" });
    const fixture = await llamar("fixture", { categoria: "Damas A" });
    const { series } = fixture.datos as { series: { ganador: string | null }[] };
    for (const fila of (tabla.datos as { tabla: { equipo: string; ganadas: number }[] }).tabla) {
      expect(fila.ganadas).toBe(series.filter((s) => s.ganador === fila.equipo).length);
    }
  });

  it("los resultados de un jugador suman lo que dice el resumen", async () => {
    const { llamar } = await conectar();
    const r = await llamar("resultados_jugador", { jugador: "bruno ceibo" });
    const { partidos, ...resumen } = r.datos as {
      partidos: { gano: boolean; fecha: string; companero: string | null }[];
    };
    expect(resumen).toEqual({
      jugador: "Bruno Ceibo",
      equipos: [{ equipo: "Volea", categoria: "Caballeros A" }],
      jugados: 7,
      ganados: 4,
      perdidos: 3,
    });
    expect(partidos.filter((p) => p.gano)).toHaveLength(4);
    const fechas = partidos.map((p) => p.fecha);
    expect(fechas).toEqual(fechas.toSorted().reverse());
    expect(partidos.map((p) => p.companero).filter(Boolean)).toEqual(["Benicio Quebracho"]);
  });

  it("el ranking respeta el límite e informa el total", async () => {
    const { llamar } = await conectar();
    const r = await llamar("ranking", { categoria: "Damas Primera", limite: 3 });
    expect(r.datos).toMatchObject({
      totalJugadores: 11,
      ranking: [
        { posicion: 1, jugador: "Jazmín Cardenal", puntos: 3400 },
        { posicion: 2, jugador: "Helena Tero", puntos: 1700 },
        { posicion: 3, jugador: "Inés Espinillo", puntos: 1300 },
      ],
    });
  });

  it.each([
    ["fixture", { categoria: "Mixto" }, /Caballeros A, Damas A/],
    ["ranking", { categoria: "Damas A" }, /Caballeros Primera, Damas Primera/],
    ["resultados_jugador", { jugador: "Ceibo" }, /Bruno Ceibo, Yago Ceibo, Nina Ceibo/],
    ["resultados_jugador", { jugador: "Fulano" }, /No hay ningún jugador/],
  ])("%s con %j orienta al modelo", async (herramienta, args, mensaje) => {
    const { llamar } = await conectar();
    const r = await llamar(herramienta, args);
    expect(r.error).toBe(true);
    expect(r.texto).toMatch(mensaje);
  });
});

it("si la fuente trae datos con otra forma, también queda registrado y no se filtra", async () => {
  const registro = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { llamar } = await conectar({
    ...ejemplo,
    club: () => Promise.resolve({ ...datos.club, actualizadoAl: new Date() as unknown as string }),
  });
  const r = await llamar("ranking", { categoria: "Damas Primera" });
  expect(r.texto).toBe("Error interno al consultar los datos del club.");
  expect(registro).toHaveBeenCalledOnce();
});

it("una falla interna no muestra detalles al modelo", async () => {
  const registro = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const { llamar } = await conectar({
    ...ejemplo,
    liga: () => Promise.reject(new Error("clave=secreta")),
  });
  const r = await llamar("fixture", { categoria: "Damas A" });
  expect(r.error).toBe(true);
  expect(r.texto).toBe("Error interno al consultar los datos del club.");
  expect(registro).toHaveBeenCalledOnce();
});
