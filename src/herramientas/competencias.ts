import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import type { FuenteDatos } from "../datos/fuente.ts";
import { buscarCategoria, buscarJugador } from "../dominio/busqueda.ts";
import { calcularTabla, resultadoSerie } from "../dominio/liga.ts";
import { calcularRanking } from "../dominio/ranking.ts";
import { partidosDe } from "../dominio/resultados.ts";
import { registrar, salidaAviso } from "./comun.ts";

const entradaCategoriaLiga = z
  .string()
  .min(1)
  .describe('Categoría de la liga por equipos, por ejemplo "Caballeros A"');

const esquemasFixture = {
  inputSchema: z.strictObject({
    categoria: entradaCategoriaLiga,
    estado: z
      .enum(["jugadas", "pendientes"])
      .optional()
      .describe("Para ver solo las series ya jugadas o solo las que faltan"),
  }),
  outputSchema: z.strictObject({
    liga: z.string(),
    categoria: z.string(),
    series: z.array(
      z.strictObject({
        numeroFecha: z.number(),
        fecha: z.string(),
        hora: z.string(),
        local: z.string(),
        visitante: z.string(),
        estado: z.enum(["programada", "jugada", "walkover"]),
        resultado: z
          .string()
          .nullable()
          .describe("Partidos ganados por el local y por el visitante, por ejemplo 2-1"),
        ganador: z.string().nullable(),
      }),
    ),
    aviso: salidaAviso,
  }),
};

const esquemasTabla = {
  inputSchema: z.strictObject({ categoria: entradaCategoriaLiga }),
  outputSchema: z.strictObject({
    liga: z.string(),
    categoria: z.string(),
    actualizadoAl: z.string(),
    tabla: z.array(
      z.strictObject({
        posicion: z.number(),
        equipo: z.string(),
        jugadas: z.number(),
        ganadas: z.number(),
        perdidas: z.number(),
        puntos: z.number(),
        difPartidos: z.number(),
        difSets: z.number(),
        difGames: z.number(),
      }),
    ),
  }),
};

const esquemasResultados = {
  inputSchema: z.strictObject({
    jugador: z.string().min(1).describe("Nombre, apellido o nombre completo del jugador"),
  }),
  outputSchema: z.strictObject({
    jugador: z.string(),
    equipos: z
      .array(z.strictObject({ equipo: z.string(), categoria: z.string() }))
      .describe("Equipos de la liga en los que juega"),
    jugados: z.number(),
    ganados: z.number(),
    perdidos: z.number(),
    partidos: z.array(
      z.strictObject({
        fecha: z.string(),
        competencia: z.string(),
        categoria: z.string(),
        instancia: z.string(),
        modalidad: z.enum(["single", "dobles"]),
        companero: z.string().nullable(),
        rivales: z.array(z.string()),
        marcador: z.string().describe("Desde el lado del jugador consultado"),
        gano: z.boolean(),
      }),
    ),
    aviso: salidaAviso,
  }),
};

const esquemasRanking = {
  inputSchema: z.strictObject({
    categoria: z
      .string()
      .min(1)
      .describe('Categoría del circuito individual, por ejemplo "Damas Primera"'),
    limite: z
      .number()
      .int()
      .min(1)
      .max(50)
      .default(10)
      .describe("Cuántos puestos mostrar, de 1 a 50"),
  }),
  outputSchema: z.strictObject({
    circuito: z.string(),
    anio: z.number(),
    categoria: z.string(),
    actualizadoAl: z.string(),
    totalJugadores: z.number(),
    ranking: z.array(
      z.strictObject({
        posicion: z.number(),
        jugador: z.string(),
        puntos: z.number(),
        torneosJugados: z.number(),
        torneosGanados: z.number(),
      }),
    ),
    aviso: salidaAviso,
  }),
};

export function registrarCompetencias(servidor: McpServer, fuente: FuenteDatos) {
  registrar(
    servidor,
    "fixture",
    {
      title: "Fixture de la liga",
      description:
        "Series de una categoría de la liga por equipos: día, hora, equipos y resultado si ya se jugó.",
      ...esquemasFixture,
    },
    async ({ categoria: texto, estado }) => {
      const liga = await fuente.liga();
      const categoria = buscarCategoria(liga.categorias, texto, "la liga");
      const equipos = new Map(categoria.equipos.map((e) => [e.id, e.nombre]));
      const series = categoria.series
        .filter((s) => !estado || (s.estado === "programada") === (estado === "pendientes"))
        .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`))
        .map((s) => {
          const r = resultadoSerie(s);
          const local = equipos.get(s.local) ?? s.local;
          const visitante = equipos.get(s.visitante) ?? s.visitante;
          return {
            numeroFecha: s.numeroFecha,
            fecha: s.fecha,
            hora: s.hora,
            local,
            visitante,
            estado: s.estado,
            resultado: r && `${r.partidosLocal}-${r.partidosVisitante}`,
            ganador: r && (r.ganaLocal ? local : visitante),
          };
        });
      return {
        liga: liga.nombre,
        categoria: categoria.nombre,
        series,
        ...(series.length === 0 && { aviso: "No hay series con ese filtro." }),
      };
    },
  );

  registrar(
    servidor,
    "tabla_posiciones",
    {
      title: "Tabla de posiciones",
      description:
        "Tabla de una categoría de la liga por equipos, calculada con los resultados cargados. Serie ganada 2 puntos, perdida 1, ausente 0.",
      ...esquemasTabla,
    },
    async ({ categoria: texto }) => {
      const [liga, club] = await Promise.all([fuente.liga(), fuente.club()]);
      const categoria = buscarCategoria(liga.categorias, texto, "la liga");
      return {
        liga: liga.nombre,
        categoria: categoria.nombre,
        actualizadoAl: club.actualizadoAl,
        tabla: calcularTabla(categoria),
      };
    },
  );

  registrar(
    servidor,
    "resultados_jugador",
    {
      title: "Resultados de un jugador",
      description:
        "Equipos y partidos de un jugador en la liga y en el circuito, del más reciente al más antiguo, con el total de ganados y perdidos. No cuenta las series ganadas o perdidas por ausencia.",
      ...esquemasResultados,
    },
    async ({ jugador: texto }) => {
      const [jugadores, liga, circuito] = await Promise.all([
        fuente.jugadores(),
        fuente.liga(),
        fuente.circuito(),
      ]);
      const jugador = buscarJugador(jugadores, texto);
      const partidos = partidosDe(jugador.id, jugadores, liga, circuito);
      const ganados = partidos.filter((p) => p.gano).length;
      return {
        jugador: jugador.nombre,
        equipos: liga.categorias.flatMap((c) =>
          c.equipos
            .filter((e) => e.jugadores.includes(jugador.id))
            .map((e) => ({ equipo: e.nombre, categoria: c.nombre })),
        ),
        jugados: partidos.length,
        ganados,
        perdidos: partidos.length - ganados,
        partidos,
        ...(partidos.length === 0 && { aviso: "Todavía no tiene partidos cargados." }),
      };
    },
  );

  registrar(
    servidor,
    "ranking",
    {
      title: "Ranking del circuito",
      description:
        "Ranking anual de una categoría del circuito individual: suma los puntos de todos los torneos del año.",
      ...esquemasRanking,
    },
    async ({ categoria: texto, limite }) => {
      const [circuito, jugadores, club] = await Promise.all([
        fuente.circuito(),
        fuente.jugadores(),
        fuente.club(),
      ]);
      const categoria = buscarCategoria(circuito.categorias, texto, "el circuito");
      const ranking = calcularRanking(circuito, categoria.id, jugadores);
      return {
        circuito: circuito.nombre,
        anio: circuito.anio,
        categoria: categoria.nombre,
        actualizadoAl: club.actualizadoAl,
        totalJugadores: ranking.length,
        ranking: ranking.slice(0, limite),
        ...(ranking.length === 0 && { aviso: "Todavía no hay torneos con puntos." }),
      };
    },
  );
}
