import { describe, expect, it } from "vitest";
import type { CategoriaLiga, Circuito, Serie } from "../src/datos/esquema.ts";
import { buscarCategoria, buscarJugador } from "../src/dominio/busqueda.ts";
import { huecosLibres, seSolapan } from "../src/dominio/disponibilidad.ts";
import { ErrorConsulta } from "../src/dominio/errores.ts";
import { calcularTabla } from "../src/dominio/liga.ts";
import { invertirMarcador, leerMarcador } from "../src/dominio/marcador.ts";
import { calcularRanking } from "../src/dominio/ranking.ts";
import { partidosDe } from "../src/dominio/resultados.ts";
import { aHora, aMinutos, nombreDia, sumarDias } from "../src/dominio/tiempo.ts";

const h = aMinutos;

describe("tiempo", () => {
  it("convierte horas en minutos y al revés", () => {
    expect(aMinutos("18:30")).toBe(1110);
    expect(aHora(510)).toBe("08:30");
  });

  it("sabe el día de la semana y cambia de mes", () => {
    expect(nombreDia("2027-03-22")).toBe("lunes");
    expect(sumarDias("2027-02-28", 1)).toBe("2027-03-01");
  });
});

describe("huecos libres", () => {
  const franja = { desde: h("18:00"), hasta: h("22:00") };

  it("los turnos contiguos no se solapan", () => {
    expect(seSolapan({ desde: 600, hasta: 660 }, { desde: 660, hasta: 720 })).toBe(false);
    expect(seSolapan({ desde: 600, hasta: 661 }, { desde: 660, hasta: 720 })).toBe(true);
  });

  it("sin turnos, toda la franja está libre", () => {
    expect(huecosLibres([], franja, 60)).toEqual([franja]);
  });

  it("descarta los huecos donde no entra la duración", () => {
    const ocupados = [
      { desde: h("20:30"), hasta: h("21:00") },
      { desde: h("18:30"), hasta: h("19:30") },
    ];
    expect(huecosLibres(ocupados, franja, 60)).toEqual([
      { desde: h("19:30"), hasta: h("20:30") },
      { desde: h("21:00"), hasta: h("22:00") },
    ]);
    expect(huecosLibres(ocupados, franja, 90)).toEqual([]);
  });

  it("recorta los turnos que empiezan antes o terminan después de la franja", () => {
    const ocupados = [
      { desde: h("17:00"), hasta: h("19:00") },
      { desde: h("21:00"), hasta: h("23:00") },
    ];
    expect(huecosLibres(ocupados, franja, 60)).toEqual([{ desde: h("19:00"), hasta: h("21:00") }]);
  });

  it("un turno posterior a la franja no estira el hueco", () => {
    const ocupados = [{ desde: h("22:30"), hasta: h("23:00") }];
    expect(huecosLibres(ocupados, franja, 60)).toEqual([franja]);
  });

  it("ignora los turnos que están enteros fuera de la franja", () => {
    const ocupados = [
      { desde: h("10:00"), hasta: h("11:00") },
      { desde: h("22:00"), hasta: h("23:00") },
    ];
    expect(huecosLibres(ocupados, franja, 60)).toEqual([franja]);
  });
});

describe("marcador", () => {
  it("cuenta sets y games", () => {
    expect(leerMarcador("6-4 3-6 7-6")).toEqual({
      setsLocal: 2,
      setsVisitante: 1,
      gamesLocal: 16,
      gamesVisitante: 16,
      ganaLocal: true,
    });
  });

  it("se puede leer desde el otro lado", () => {
    expect(invertirMarcador("6-4 3-6 7-6")).toBe("4-6 6-3 6-7");
  });

  it.each(["6-4", "6-4 4-6", "6-6 6-4", "6-4 6-4 3-6"])(
    "rechaza %s, que no puede ser un final",
    (marcador) => {
      expect(() => leerMarcador(marcador)).toThrow();
    },
  );
});

describe("búsqueda", () => {
  const jugadores = [{ nombre: "Inés Tero" }, { nombre: "Ramiro Tero" }, { nombre: "Ana Teros" }];

  it("ignora mayúsculas y acentos, y acepta el nombre incompleto o desordenado", () => {
    expect(buscarJugador(jugadores, "INES").nombre).toBe("Inés Tero");
    expect(buscarJugador(jugadores, "tero ramiro").nombre).toBe("Ramiro Tero");
  });

  it("una coincidencia exacta gana aunque otro nombre empiece igual", () => {
    const parecidos = [{ nombre: "Ana Teros" }, { nombre: "Ana Tero" }];
    expect(buscarJugador(parecidos, "ana tero").nombre).toBe("Ana Tero");
  });

  it("si hay varios, los nombra para que se pueda elegir", () => {
    expect(() => buscarJugador(jugadores, "tero")).toThrow(/3 jugadores.*Inés Tero, Ramiro Tero/);
  });

  it("si no hay ninguno, lo dice", () => {
    expect(() => buscarJugador(jugadores, "ceibo")).toThrow(ErrorConsulta);
    expect(() => buscarJugador(jugadores, "???")).toThrow(ErrorConsulta);
  });

  it("una categoría inexistente o ambigua devuelve las opciones", () => {
    const categorias = [{ nombre: "Damas A" }, { nombre: "Damas B" }];
    expect(buscarCategoria(categorias, "damas-b", "la liga").nombre).toBe("Damas B");
    expect(() => buscarCategoria(categorias, "damas", "la liga")).toThrow(
      /ambigua.*Damas A, Damas B/,
    );
    expect(() => buscarCategoria(categorias, "Mixto", "la liga")).toThrow(
      /no existe.*Damas A, Damas B/,
    );
  });
});

const partido = (marcador: string) => ({
  modalidad: "single" as const,
  local: ["J1"],
  visitante: ["J2"],
  marcador,
});
const serie = (id: string, local: string, visitante: string) => ({
  id,
  numeroFecha: 1,
  fecha: "2027-03-06",
  hora: "09:00",
  local,
  visitante,
});
const categoria = (series: Serie[]): CategoriaLiga => ({
  id: "x",
  nombre: "X",
  equipos: ["A", "B", "C"].map((id) => ({ id, nombre: `Equipo ${id}`, jugadores: [] })),
  series,
});

describe("tabla de posiciones", () => {
  it("suma 2 por ganar, 1 por perder y 0 por no presentarse", () => {
    const tabla = calcularTabla(
      categoria([
        {
          ...serie("1", "A", "B"),
          estado: "jugada",
          partidos: [partido("6-0 6-0"), partido("6-4 6-4"), partido("4-6 4-6")],
        },
        { ...serie("2", "C", "B"), estado: "walkover", ganador: "visitante" },
        { ...serie("3", "A", "C"), estado: "programada" },
      ]),
    );
    expect(tabla).toMatchObject([
      { equipo: "Equipo B", jugadas: 2, puntos: 3, difPartidos: 2, difSets: 4, difGames: 24 },
      { equipo: "Equipo A", jugadas: 1, puntos: 2, difPartidos: 1, difSets: 2, difGames: 12 },
      { equipo: "Equipo C", jugadas: 1, puntos: 0, difPartidos: -3, difSets: -6, difGames: -36 },
    ]);
  });

  // En cada caso B queda arriba por el criterio probado, y A lo estaría por los que siguen.
  it.each([
    [
      "partidos",
      ["6-0 6-0", "6-0 6-0", "6-0 6-7 6-7"],
      ["7-6 0-6 7-6", "7-6 0-6 7-6", "7-6 0-6 7-6"],
    ],
    ["sets", ["6-0 6-0", "6-0 6-0", "6-7 6-7"], ["7-6 7-6", "7-6 7-6", "0-6 7-6 0-6"]],
    ["games", ["6-4 6-4", "6-4 6-4", "6-4 6-4"], ["6-3 6-4", "6-4 6-4", "6-4 6-4"]],
  ])("a igual cantidad de puntos, desempata por diferencia de %s", (_, deA, deB) => {
    const ganada = (id: string, local: string, marcadores: string[]): Serie => ({
      ...serie(id, local, "C"),
      estado: "jugada",
      partidos: marcadores.map(partido),
    });
    const tabla = calcularTabla(categoria([ganada("1", "A", deA), ganada("2", "B", deB)]));
    expect(tabla.map((f) => f.equipo)).toEqual(["Equipo B", "Equipo A", "Equipo C"]);
    expect(tabla[0]?.puntos).toBe(tabla[1]?.puntos);
  });
});

describe("circuito", () => {
  const jugadores = ["A", "B", "C", "D"].map((id) => ({ id, nombre: `Jugador ${id}` }));
  const cruce = (torneo: string, ronda: "semifinal" | "final", local: string, v: string) => ({
    torneo,
    categoria: "x",
    ronda,
    fecha: "2027-01-10",
    local,
    visitante: v,
    marcador: "6-4 6-4",
  });
  const circuito: Circuito = {
    nombre: "Circuito",
    anio: 2027,
    categorias: [{ id: "x", nombre: "X" }],
    torneos: [
      { id: "gs", nombre: "Grande", tipo: "grand_slam" },
      { id: "n", nombre: "Normal", tipo: "normal" },
    ],
    partidos: [
      cruce("gs", "semifinal", "A", "B"),
      cruce("gs", "semifinal", "C", "D"),
      cruce("gs", "final", "A", "C"),
      cruce("n", "semifinal", "B", "A"),
    ],
  };

  it("suma por la ronda alcanzada, y quien sigue en juego todavía no suma", () => {
    const ranking = calcularRanking(circuito, "x", jugadores);
    expect(ranking.map((f) => [f.jugador, f.puntos, f.torneosJugados, f.torneosGanados])).toEqual([
      ["Jugador A", 2400, 2, 1],
      ["Jugador C", 1300, 1, 0],
      ["Jugador B", 800, 1, 0],
      ["Jugador D", 800, 1, 0],
    ]);
  });

  it("a igual cantidad de puntos y torneos, queda arriba quien ganó más", () => {
    const pierde = (torneo: string, ronda: "cuartos" | "semifinal", id: string) => ({
      ...cruce(torneo, "semifinal", "B", id),
      ronda,
    });
    const partidos = [
      cruce("n", "final", "D", "B"),
      pierde("n2", "cuartos", "D"),
      pierde("n3", "cuartos", "D"),
      pierde("gs", "semifinal", "A"),
      pierde("n", "semifinal", "A"),
      pierde("n2", "cuartos", "A"),
    ];
    const torneos = [
      ...circuito.torneos,
      { id: "n2", nombre: "Otro", tipo: "normal" as const },
      { id: "n3", nombre: "Otro más", tipo: "normal" as const },
    ];
    const ranking = calcularRanking({ ...circuito, torneos, partidos }, "x", jugadores);
    expect(ranking.slice(0, 2).map((f) => [f.jugador, f.puntos, f.torneosGanados])).toEqual([
      ["Jugador D", 1400, 1],
      ["Jugador A", 1400, 0],
    ]);
  });

  it("los cuartos valen el doble en un Grand Slam", () => {
    const partidos = ["gs", "n"].map((torneo) => ({
      ...cruce(torneo, "semifinal", "B", torneo === "gs" ? "A" : "C"),
      ronda: "cuartos" as const,
    }));
    const ranking = calcularRanking({ ...circuito, partidos }, "x", jugadores);
    expect(ranking.map((f) => [f.jugador, f.puntos])).toEqual([
      ["Jugador A", 400],
      ["Jugador C", 200],
    ]);
  });

  it("a igual cantidad de puntos, queda arriba quien jugó menos torneos", () => {
    const partidos = [
      cruce("gs", "semifinal", "C", "D"),
      cruce("n", "semifinal", "D", "B"),
      cruce("n2", "semifinal", "D", "B"),
    ];
    const torneos = [...circuito.torneos, { id: "n2", nombre: "Otro", tipo: "normal" as const }];
    const ranking = calcularRanking({ ...circuito, torneos, partidos }, "x", jugadores);
    expect(ranking.map((f) => [f.jugador, f.puntos, f.torneosJugados])).toEqual([
      ["Jugador D", 800, 1],
      ["Jugador B", 800, 2],
    ]);
  });

  it("muestra cada partido desde el lado del jugador consultado", () => {
    const liga = { nombre: "Liga", categorias: [] };
    const [primero] = partidosDe("C", jugadores, liga, circuito);
    expect(primero).toMatchObject({ rivales: ["Jugador D"], marcador: "6-4 6-4", gano: true });
    expect(partidosDe("D", jugadores, liga, circuito)).toMatchObject([
      { rivales: ["Jugador C"], marcador: "4-6 4-6", gano: false, companero: null },
    ]);
  });
});
