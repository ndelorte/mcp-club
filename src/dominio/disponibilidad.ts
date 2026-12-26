/** Intervalo en minutos desde medianoche. Incluye el inicio y excluye el fin. */
export interface Intervalo {
  desde: number;
  hasta: number;
}

/** Los turnos contiguos (10 a 11 y 11 a 12) no se solapan. */
export function seSolapan(a: Intervalo, b: Intervalo): boolean {
  return a.desde < b.hasta && b.desde < a.hasta;
}

/** Huecos de una cancha dentro de la franja en los que entra un turno de `duracion` minutos. */
export function huecosLibres(
  ocupados: Intervalo[],
  franja: Intervalo,
  duracion: number,
): Intervalo[] {
  const huecos: Intervalo[] = [];
  let cursor = franja.desde;
  for (const o of ocupados.toSorted((a, b) => a.desde - b.desde)) {
    huecos.push({ desde: cursor, hasta: Math.min(o.desde, franja.hasta) });
    cursor = Math.max(cursor, o.hasta);
  }
  huecos.push({ desde: cursor, hasta: franja.hasta });
  return huecos.filter((h) => h.hasta - h.desde >= duracion);
}
