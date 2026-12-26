import type { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod";
import { type Club, TIPOS_TURNO } from "../datos/esquema.ts";
import type { FuenteDatos } from "../datos/fuente.ts";
import { huecosLibres } from "../dominio/disponibilidad.ts";
import { ErrorConsulta } from "../dominio/errores.ts";
import { aHora, aMinutos, diaSemana, nombreDia } from "../dominio/tiempo.ts";
import { entradaFecha, registrar, salidaAviso } from "./comun.ts";

const entradaHora = z.string().regex(/^([01]\d|2[0-3]):(00|30)$/, {
  error: "tiene que ser una hora en punto o y media, con formato HH:MM (por ejemplo 18:30)",
});

const esquemasLibres = {
  inputSchema: z.strictObject({
    fecha: entradaFecha,
    desde: entradaHora.optional().describe("Inicio de la franja. Si falta, desde que abre el club"),
    hasta: entradaHora.optional().describe("Fin de la franja. Si falta, hasta que cierra el club"),
    duracionMinutos: z
      .number()
      .int()
      .min(60)
      .max(240)
      .multipleOf(30)
      .default(60)
      .describe("Duración del turno buscado: de 60 a 240 minutos, de a 30"),
  }),
  outputSchema: z.strictObject({
    fecha: z.string(),
    dia: z.string(),
    franja: z
      .strictObject({ desde: z.string(), hasta: z.string() })
      .nullable()
      .describe("Franja revisada, recortada al horario del club. null si el club está cerrado"),
    duracionMinutos: z.number(),
    canchas: z.array(
      z.strictObject({
        cancha: z.number(),
        huecos: z.array(
          z.strictObject({
            desde: z.string(),
            hasta: z.string(),
            inicios: z
              .array(z.string())
              .describe("Todas las horas a las que puede empezar un turno de la duración pedida"),
          }),
        ),
      }),
    ),
    aviso: salidaAviso,
  }),
};

const esquemasTurnos = {
  inputSchema: z.strictObject({
    fecha: entradaFecha,
    cancha: z.number().int().optional().describe("Número de cancha, para ver una sola"),
    tipo: z.enum(TIPOS_TURNO).optional().describe("Para ver un solo tipo de turno"),
  }),
  outputSchema: z.strictObject({
    fecha: z.string(),
    dia: z.string(),
    // Objeto estricto: si se colara otro campo (un teléfono, un pago), la respuesta fallaría.
    turnos: z.array(
      z.strictObject({
        id: z.string(),
        cancha: z.number(),
        desde: z.string(),
        hasta: z.string(),
        tipo: z.enum(TIPOS_TURNO),
        titular: z.string(),
      }),
    ),
    aviso: salidaAviso,
  }),
};

/** Sin turnos cargados, un día parecería vacío: es mejor avisar que no hay datos. */
function exigirDiaCargado(club: Club, fecha: string) {
  if (fecha < club.turnosDesde || fecha > club.turnosHasta) {
    throw new ErrorConsulta(
      `No hay turnos cargados para el ${fecha}. Los datos van del ${club.turnosDesde} al ${club.turnosHasta}.`,
    );
  }
}

export function registrarTurnos(servidor: McpServer, fuente: FuenteDatos) {
  registrar(
    servidor,
    "canchas_libres",
    {
      title: "Canchas libres",
      description:
        "Tramos libres de cada cancha en una fecha y, si se indica, dentro de una franja horaria. Solo muestra los tramos donde entra un turno de la duración pedida.",
      ...esquemasLibres,
    },
    async ({ fecha, desde, hasta, duracionMinutos }) => {
      if (desde !== undefined && hasta !== undefined && desde >= hasta) {
        throw new ErrorConsulta(
          `La franja está al revés: "desde" (${desde}) tiene que ser anterior a "hasta" (${hasta}).`,
        );
      }
      const club = await fuente.club();
      exigirDiaCargado(club, fecha);

      const base = { fecha, dia: nombreDia(fecha), duracionMinutos };
      const horario = club.horarios.find((h) => h.dia === diaSemana(fecha));
      if (!horario) {
        return { ...base, franja: null, canchas: [], aviso: "El club está cerrado ese día." };
      }
      const franja = {
        desde: Math.max(aMinutos(horario.abre), aMinutos(desde ?? horario.abre)),
        hasta: Math.min(aMinutos(horario.cierra), aMinutos(hasta ?? horario.cierra)),
      };
      if (franja.desde >= franja.hasta) {
        throw new ErrorConsulta(
          `La franja pedida queda fuera del horario del club: el ${base.dia} abre de ${horario.abre} a ${horario.cierra}.`,
        );
      }

      const turnos = (await fuente.turnosDel(fecha)).filter((t) => t.estado === "confirmado");
      const canchas = club.canchas.map((cancha) => {
        const ocupados = turnos
          .filter((t) => t.cancha === cancha)
          .map((t) => ({ desde: aMinutos(t.desde), hasta: aMinutos(t.hasta) }));
        const huecos = huecosLibres(ocupados, franja, duracionMinutos);
        return {
          cancha,
          huecos: huecos.map((h) => ({
            desde: aHora(h.desde),
            hasta: aHora(h.hasta),
            inicios: Array.from(
              { length: Math.floor((h.hasta - duracionMinutos - h.desde) / 30) + 1 },
              (_, i) => aHora(h.desde + i * 30),
            ),
          })),
        };
      });
      const hayLugar = canchas.some((c) => c.huecos.length > 0);
      return {
        ...base,
        franja: { desde: aHora(franja.desde), hasta: aHora(franja.hasta) },
        canchas,
        ...(!hayLugar && {
          aviso: `No hay ninguna cancha con ${duracionMinutos} minutos seguidos libres en esa franja.`,
        }),
      };
    },
  );

  registrar(
    servidor,
    "turnos_del_dia",
    {
      title: "Turnos del día",
      description:
        "Turnos confirmados de una fecha, ordenados por hora y cancha, con su titular. No incluye teléfonos, precios ni pagos.",
      ...esquemasTurnos,
    },
    async ({ fecha, cancha, tipo }) => {
      const club = await fuente.club();
      exigirDiaCargado(club, fecha);
      if (cancha !== undefined && !club.canchas.includes(cancha)) {
        throw new ErrorConsulta(
          `No existe la cancha ${cancha}. Canchas del club: ${club.canchas.join(", ")}.`,
        );
      }
      const turnos = (await fuente.turnosDel(fecha))
        .filter((t) => t.estado === "confirmado")
        .filter((t) => cancha === undefined || t.cancha === cancha)
        .filter((t) => tipo === undefined || t.tipo === tipo)
        .sort((a, b) => a.desde.localeCompare(b.desde) || a.cancha - b.cancha)
        .map((t) => ({
          id: t.id,
          cancha: t.cancha,
          desde: t.desde,
          hasta: t.hasta,
          tipo: t.tipo,
          titular: t.titular,
        }));
      return {
        fecha,
        dia: nombreDia(fecha),
        turnos,
        ...(turnos.length === 0 && { aviso: "No hay turnos confirmados con esos filtros." }),
      };
    },
  );
}
