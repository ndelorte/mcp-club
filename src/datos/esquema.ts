import * as z from "zod";
import { leerMarcador } from "../dominio/marcador.ts";

/** Forma de los datos del club. Los turnos no tienen teléfono, precio ni pagos a propósito. */
const fecha = z.iso.date();
const hora = z.string().regex(/^([01]\d|2[0-3]):(00|30)$/);
const marcador = z
  .string()
  .regex(/^\d-\d \d-\d( \d-\d)?$/)
  .refine((m) => {
    try {
      leerMarcador(m);
      return true;
    } catch {
      return false;
    }
  }, "marcador sin un ganador al mejor de tres sets");
const categoria = { id: z.string(), nombre: z.string() };

export const TIPOS_TURNO = [
  "fijo",
  "del_dia",
  "clase_particular",
  "clase_grupal",
  "liga",
  "torneo",
  "fuera_de_servicio",
] as const;

const esquemaClub = z.object({
  nombre: z.string(),
  canchas: z.array(z.number().int()),
  /** `dia`: 0 = domingo … 6 = sábado. Un día que no figura está cerrado. */
  horarios: z.array(z.object({ dia: z.number().int().min(0).max(6), abre: hora, cierra: hora })),
  /** Período con turnos cargados. Afuera de estas fechas no se sabe si hay lugar. */
  turnosDesde: fecha,
  turnosHasta: fecha,
  /** Hasta qué día están cargados los resultados. */
  actualizadoAl: fecha,
});

const esquemaTurno = z.object({
  id: z.string(),
  fecha,
  cancha: z.number().int(),
  desde: hora,
  hasta: hora,
  tipo: z.enum(TIPOS_TURNO),
  /** Solo los confirmados ocupan la cancha. "liberado" es una fecha suelta de un turno fijo. */
  estado: z.enum(["confirmado", "liberado", "cancelado"]),
  titular: z.string(),
});

const esquemaJugador = z.object({ id: z.string(), nombre: z.string() });

const esquemaPartidoLiga = z.object({
  modalidad: z.enum(["single", "dobles"]),
  local: z.array(z.string()),
  visitante: z.array(z.string()),
  marcador,
});

const serieBase = {
  id: z.string(),
  numeroFecha: z.number().int(),
  fecha,
  hora,
  local: z.string(),
  visitante: z.string(),
};

const esquemaSerie = z.discriminatedUnion("estado", [
  z.object({ ...serieBase, estado: z.literal("programada") }),
  z.object({
    ...serieBase,
    estado: z.literal("jugada"),
    partidos: z.array(esquemaPartidoLiga).length(3),
  }),
  z.object({
    ...serieBase,
    estado: z.literal("walkover"),
    ganador: z.enum(["local", "visitante"]),
  }),
]);

const esquemaCategoriaLiga = z.object({
  ...categoria,
  equipos: z.array(z.object({ id: z.string(), nombre: z.string(), jugadores: z.array(z.string()) })),
  series: z.array(esquemaSerie),
});

const esquemaLiga = z.object({ nombre: z.string(), categorias: z.array(esquemaCategoriaLiga) });

const esquemaPartidoCircuito = z.object({
  torneo: z.string(),
  categoria: z.string(),
  ronda: z.enum(["cuartos", "semifinal", "final"]),
  fecha,
  local: z.string(),
  visitante: z.string(),
  marcador,
});

const esquemaCircuito = z.object({
  nombre: z.string(),
  anio: z.number().int(),
  categorias: z.array(z.object(categoria)),
  torneos: z.array(
    z.object({ id: z.string(), nombre: z.string(), tipo: z.enum(["grand_slam", "normal"]) }),
  ),
  partidos: z.array(esquemaPartidoCircuito),
});

export const esquemaDatos = z.object({
  club: esquemaClub,
  jugadores: z.array(esquemaJugador),
  liga: esquemaLiga,
  circuito: esquemaCircuito,
  turnos: z.array(esquemaTurno),
});

export type Datos = z.infer<typeof esquemaDatos>;
export type Club = z.infer<typeof esquemaClub>;
export type Turno = z.infer<typeof esquemaTurno>;
export type Jugador = z.infer<typeof esquemaJugador>;
export type Serie = z.infer<typeof esquemaSerie>;
export type PartidoLiga = z.infer<typeof esquemaPartidoLiga>;
export type CategoriaLiga = z.infer<typeof esquemaCategoriaLiga>;
export type Liga = z.infer<typeof esquemaLiga>;
export type PartidoCircuito = z.infer<typeof esquemaPartidoCircuito>;
export type Circuito = z.infer<typeof esquemaCircuito>;
