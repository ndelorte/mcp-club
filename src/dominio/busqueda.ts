import { ErrorConsulta } from "./errores.ts";

/** Sin mayúsculas, acentos ni signos, para que "damas a" encuentre "Damas A". */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function coincidencias<T extends { nombre: string }>(opciones: T[], texto: string): T[] {
  const buscado = normalizar(texto);
  const exacta = opciones.filter((o) => normalizar(o.nombre) === buscado);
  if (exacta.length > 0) return exacta;
  const palabras = buscado.split(" ").filter((p) => p !== "");
  if (palabras.length === 0) return [];
  return opciones.filter((o) => {
    const delNombre = normalizar(o.nombre).split(" ");
    return palabras.every((p) => delNombre.some((n) => n.startsWith(p)));
  });
}

const listar = (opciones: { nombre: string }[]) => opciones.map((o) => o.nombre).join(", ");

/** Las categorías son pocas: si no hay una única coincidencia, el error las lista todas. */
export function buscarCategoria<T extends { nombre: string }>(
  categorias: T[],
  texto: string,
  competencia: string,
): T {
  const [primera, ...otras] = coincidencias(categorias, texto);
  if (primera && otras.length === 0) return primera;
  const problema = primera ? "es ambigua" : "no existe";
  throw new ErrorConsulta(
    `La categoría "${texto}" ${problema} en ${competencia}. Categorías disponibles: ${listar(categorias)}.`,
  );
}

export function buscarJugador<T extends { nombre: string }>(jugadores: T[], texto: string): T {
  const encontrados = coincidencias(jugadores, texto);
  const [primero, ...otros] = encontrados;
  if (!primero) {
    throw new ErrorConsulta(
      `No hay ningún jugador que coincida con "${texto}". Probá solo con el nombre o solo con el apellido.`,
    );
  }
  if (otros.length > 0) {
    throw new ErrorConsulta(
      `Hay ${encontrados.length} jugadores que coinciden con "${texto}": ${listar(encontrados)}. Repetí la consulta con el nombre completo.`,
    );
  }
  return primero;
}
