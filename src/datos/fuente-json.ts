import { readFileSync } from "node:fs";
import { type Datos, esquemaDatos } from "./esquema.ts";
import type { FuenteDatos } from "./fuente.ts";

export function fuenteEnMemoria(datos: Datos): FuenteDatos {
  return {
    club: () => Promise.resolve(datos.club),
    jugadores: () => Promise.resolve(datos.jugadores),
    turnosDel: (fecha) => Promise.resolve(datos.turnos.filter((t) => t.fecha === fecha)),
    liga: () => Promise.resolve(datos.liga),
    circuito: () => Promise.resolve(datos.circuito),
  };
}

/** Lee y valida el archivo una sola vez, al arrancar: si está mal, el servidor no levanta. */
export function fuenteJson(archivo: URL): FuenteDatos {
  return fuenteEnMemoria(esquemaDatos.parse(JSON.parse(readFileSync(archivo, "utf8"))));
}
