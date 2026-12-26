import type { Circuito, Jugador, Liga } from "../datos/esquema.ts";
import { invertirMarcador, leerMarcador } from "./marcador.ts";

export interface PartidoJugador {
  fecha: string;
  competencia: string;
  categoria: string;
  instancia: string;
  modalidad: "single" | "dobles";
  companero: string | null;
  rivales: string[];
  /** Desde el lado del jugador consultado. */
  marcador: string;
  gano: boolean;
}

/** Partidos de un jugador en la liga y en el circuito, del más reciente al más antiguo. */
export function partidosDe(
  jugadorId: string,
  jugadores: Jugador[],
  liga: Liga,
  circuito: Circuito,
): PartidoJugador[] {
  const nombres = new Map(jugadores.map((j) => [j.id, j.nombre]));
  const nombre = (id: string) => nombres.get(id) ?? id;
  const resultado: PartidoJugador[] = [];

  const agregar = (
    p: { local: string[]; visitante: string[]; marcador: string },
    datos: Pick<PartidoJugador, "fecha" | "competencia" | "categoria" | "instancia" | "modalidad">,
  ) => {
    const esLocal = p.local.includes(jugadorId);
    if (!esLocal && !p.visitante.includes(jugadorId)) return;
    const [propios, rivales] = esLocal ? [p.local, p.visitante] : [p.visitante, p.local];
    const companero = propios.find((id) => id !== jugadorId);
    resultado.push({
      ...datos,
      companero: companero === undefined ? null : nombre(companero),
      rivales: rivales.map(nombre),
      marcador: esLocal ? p.marcador : invertirMarcador(p.marcador),
      gano: leerMarcador(p.marcador).ganaLocal === esLocal,
    });
  };

  for (const categoria of liga.categorias) {
    for (const serie of categoria.series) {
      if (serie.estado !== "jugada") continue;
      for (const p of serie.partidos) {
        agregar(p, {
          fecha: serie.fecha,
          competencia: liga.nombre,
          categoria: categoria.nombre,
          instancia: `Fecha ${serie.numeroFecha}`,
          modalidad: p.modalidad,
        });
      }
    }
  }

  const torneos = new Map(circuito.torneos.map((t) => [t.id, t.nombre]));
  const categorias = new Map(circuito.categorias.map((c) => [c.id, c.nombre]));
  for (const p of circuito.partidos) {
    agregar(
      { local: [p.local], visitante: [p.visitante], marcador: p.marcador },
      {
        fecha: p.fecha,
        competencia: torneos.get(p.torneo) ?? p.torneo,
        categoria: categorias.get(p.categoria) ?? p.categoria,
        instancia: p.ronda,
        modalidad: "single",
      },
    );
  }

  return resultado.sort((a, b) => b.fecha.localeCompare(a.fecha));
}
