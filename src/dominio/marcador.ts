export interface Resultado {
  setsLocal: number;
  setsVisitante: number;
  gamesLocal: number;
  gamesVisitante: number;
  ganaLocal: boolean;
}

/** Lee un marcador como "6-4 3-6 7-6", escrito desde el lado del local. */
export function leerMarcador(marcador: string): Resultado {
  const r = { setsLocal: 0, setsVisitante: 0, gamesLocal: 0, gamesVisitante: 0 };
  for (const set of marcador.split(" ")) {
    if (Math.max(r.setsLocal, r.setsVisitante) === 2) {
      throw new Error(`Marcador con un set de más: ${marcador}`);
    }
    const [local, visitante] = set.split("-").map(Number);
    if (local === undefined || visitante === undefined || local === visitante) {
      throw new Error(`Marcador inválido: ${marcador}`);
    }
    r.gamesLocal += local;
    r.gamesVisitante += visitante;
    if (local > visitante) r.setsLocal++;
    else r.setsVisitante++;
  }
  if (Math.max(r.setsLocal, r.setsVisitante) !== 2) {
    throw new Error(`Marcador sin ganador al mejor de tres sets: ${marcador}`);
  }
  return { ...r, ganaLocal: r.setsLocal > r.setsVisitante };
}

/** El mismo marcador visto desde el otro lado: "6-4 3-6 7-6" pasa a "4-6 6-3 6-7". */
export function invertirMarcador(marcador: string): string {
  return marcador
    .split(" ")
    .map((set) => set.split("-").reverse().join("-"))
    .join(" ");
}
