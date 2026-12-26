/**
 * Fechas como "AAAA-MM-DD" y horas como "HH:MM", siempre en hora local del club.
 * Para calcular, las horas se pasan a minutos desde medianoche.
 */
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] as const;

export function aMinutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  if (h === undefined || m === undefined) throw new Error(`Hora mal formada: ${hora}`);
  return h * 60 + m;
}

export function aHora(minutos: number): string {
  const h = Math.floor(minutos / 60);
  return `${String(h).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
}

/** 0 = domingo … 6 = sábado. Se usa UTC para que no dependa de la zona de la máquina. */
export function diaSemana(fecha: string): number {
  return new Date(`${fecha}T00:00:00Z`).getUTCDay();
}

export function nombreDia(fecha: string): string {
  return DIAS[diaSemana(fecha)] ?? "";
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
