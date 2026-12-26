import type { CategoriaLiga, Serie } from "../datos/esquema.ts";
import { leerMarcador } from "./marcador.ts";

const PUNTOS = { ganada: 2, perdida: 1, ausente: 0 };
/** Un walkover cuenta como tres partidos ganados 6-0 6-0. */
const WALKOVER = { partidos: 3, sets: 6, games: 36 };

export interface FilaTabla {
  posicion: number;
  equipo: string;
  jugadas: number;
  ganadas: number;
  perdidas: number;
  puntos: number;
  difPartidos: number;
  difSets: number;
  difGames: number;
}

/** Cómo salió una serie, contado desde el local. `null` si todavía no se jugó. */
export function resultadoSerie(serie: Serie) {
  if (serie.estado === "programada") return null;
  if (serie.estado === "walkover") {
    const ganaLocal = serie.ganador === "local";
    const signo = ganaLocal ? 1 : -1;
    return {
      ganaLocal,
      partidosLocal: ganaLocal ? WALKOVER.partidos : 0,
      partidosVisitante: ganaLocal ? 0 : WALKOVER.partidos,
      difSets: signo * WALKOVER.sets,
      difGames: signo * WALKOVER.games,
    };
  }
  const partidos = serie.partidos.map((p) => leerMarcador(p.marcador));
  const partidosLocal = partidos.filter((p) => p.ganaLocal).length;
  const partidosVisitante = partidos.length - partidosLocal;
  return {
    ganaLocal: partidosLocal > partidosVisitante,
    partidosLocal,
    partidosVisitante,
    difSets: partidos.reduce((s, p) => s + p.setsLocal - p.setsVisitante, 0),
    difGames: partidos.reduce((s, p) => s + p.gamesLocal - p.gamesVisitante, 0),
  };
}

/**
 * Tabla de posiciones. Orden: puntos y después diferencia de partidos, de sets y de games.
 * Si el empate sigue, el nombre solo fija un orden estable: no es un criterio deportivo.
 */
export function calcularTabla({ equipos, series }: CategoriaLiga): FilaTabla[] {
  const filas = new Map(
    equipos.map((e) => [
      e.id,
      {
        equipo: e.nombre,
        jugadas: 0,
        ganadas: 0,
        perdidas: 0,
        puntos: 0,
        difPartidos: 0,
        difSets: 0,
        difGames: 0,
      },
    ]),
  );

  for (const serie of series) {
    const r = resultadoSerie(serie);
    if (!r) continue;
    const puntosPerdedor = serie.estado === "walkover" ? PUNTOS.ausente : PUNTOS.perdida;
    const lados = [
      { id: serie.local, gana: r.ganaLocal, signo: 1 },
      { id: serie.visitante, gana: !r.ganaLocal, signo: -1 },
    ];
    for (const { id, gana, signo } of lados) {
      const fila = filas.get(id);
      if (!fila) throw new Error(`La serie ${serie.id} tiene un equipo desconocido: ${id}`);
      fila.jugadas++;
      if (gana) fila.ganadas++;
      else fila.perdidas++;
      fila.puntos += gana ? PUNTOS.ganada : puntosPerdedor;
      fila.difPartidos += signo * (r.partidosLocal - r.partidosVisitante);
      fila.difSets += signo * r.difSets;
      fila.difGames += signo * r.difGames;
    }
  }

  return [...filas.values()]
    .sort(
      (a, b) =>
        b.puntos - a.puntos ||
        b.difPartidos - a.difPartidos ||
        b.difSets - a.difSets ||
        b.difGames - a.difGames ||
        a.equipo.localeCompare(b.equipo, "es"),
    )
    .map((fila, i) => ({ posicion: i + 1, ...fila }));
}
