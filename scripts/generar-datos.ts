/** Vuelve a crear datos/club-ejemplo.json. */
import { writeFileSync } from "node:fs";
import { generar, serializar } from "./generador.ts";

const datos = generar();
writeFileSync(new URL("../datos/club-ejemplo.json", import.meta.url), serializar(datos));
console.log(`${datos.turnos.length} turnos y ${datos.jugadores.length} jugadores generados.`);
