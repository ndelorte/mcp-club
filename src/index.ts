import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { fuenteJson } from "./datos/fuente-json.ts";
import { crearServidor } from "./servidor.ts";

const fuente = fuenteJson(new URL("../datos/club-ejemplo.json", import.meta.url));
const club = await fuente.club();

serveStdio(() => crearServidor(fuente, club), {
  onerror: (error) => {
    console.error(error);
  },
});
// stdout es del protocolo: los mensajes para personas van por stderr.
console.error(`mcp-club escuchando por stdio (${club.nombre}, datos de ejemplo)`);
