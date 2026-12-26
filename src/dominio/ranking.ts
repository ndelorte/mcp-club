import type { Circuito, Jugador } from "../datos/esquema.ts";
import { leerMarcador } from "./marcador.ts";

const PUNTOS = {
  grand_slam: { campeon: 2000, final: 1300, semifinal: 800, cuartos: 400 },
  normal: { campeon: 1000, final: 650, semifinal: 400, cuartos: 200 },
};

export interface FilaRanking {
  posicion: number;
  jugador: string;
  puntos: number;
  torneosJugados: number;
  torneosGanados: number;
}

/**
 * Ranking anual de una categoría: suma los puntos de todos los torneos. Cada jugador suma por la
 * ronda en la que perdió, o como campeón si ganó la final; quien sigue en juego todavía no suma.
 * Desempate: menos torneos jugados y, después, más torneos ganados.
 */
export function calcularRanking(
  { torneos, partidos }: Circuito,
  categoriaId: string,
  jugadores: Jugador[],
): FilaRanking[] {
  const nombres = new Map(jugadores.map((j) => [j.id, j.nombre]));
  const tipos = new Map(torneos.map((t) => [t.id, t.tipo]));
  const filas = new Map<string, Omit<FilaRanking, "posicion">>();

  const sumar = (id: string, puntos: number, gano: boolean) => {
    const jugador = nombres.get(id);
    if (!jugador) throw new Error(`Jugador desconocido en el circuito: ${id}`);
    const fila = filas.get(id) ?? { jugador, puntos: 0, torneosJugados: 0, torneosGanados: 0 };
    fila.puntos += puntos;
    fila.torneosJugados++;
    if (gano) fila.torneosGanados++;
    filas.set(id, fila);
  };

  for (const p of partidos) {
    if (p.categoria !== categoriaId) continue;
    const tipo = tipos.get(p.torneo);
    if (!tipo) throw new Error(`Torneo desconocido en el circuito: ${p.torneo}`);
    const { ganaLocal } = leerMarcador(p.marcador);
    sumar(ganaLocal ? p.visitante : p.local, PUNTOS[tipo][p.ronda], false);
    if (p.ronda === "final") sumar(ganaLocal ? p.local : p.visitante, PUNTOS[tipo].campeon, true);
  }

  return [...filas.values()]
    .sort(
      (a, b) =>
        b.puntos - a.puntos ||
        a.torneosJugados - b.torneosJugados ||
        b.torneosGanados - a.torneosGanados ||
        a.jugador.localeCompare(b.jugador, "es"),
    )
    .map((fila, i) => ({ posicion: i + 1, ...fila }));
}
