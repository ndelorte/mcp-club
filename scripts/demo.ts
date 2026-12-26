/**
 * Cliente MCP de verdad: levanta el servidor como proceso aparte, le habla por stdio y muestra
 * qué contesta. Sirve para ver las herramientas sin configurar Claude.
 */
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const CONSULTAS: [pregunta: string, herramienta: string, argumentos: Record<string, unknown>][] = [
  [
    "¿Qué canchas hay libres el miércoles 24 de marzo de 18 a 22, para jugar hora y media?",
    "canchas_libres",
    { fecha: "2027-03-24", desde: "18:00", hasta: "22:00", duracionMinutos: 90 },
  ],
  ["¿Qué turnos hay ese día en la cancha 1?", "turnos_del_dia", { fecha: "2027-03-24", cancha: 1 }],
  ["¿Qué le falta jugar a Damas A?", "fixture", { categoria: "damas a", estado: "pendientes" }],
  ["¿Cómo va la tabla de Caballeros A?", "tabla_posiciones", { categoria: "Caballeros A" }],
  ["¿Cómo le fue a Bruno Ceibo?", "resultados_jugador", { jugador: "bruno" }],
  [
    "¿Quiénes son las tres primeras de Damas Primera?",
    "ranking",
    { categoria: "Damas Primera", limite: 3 },
  ],
  ["Error: una fecha que no existe", "canchas_libres", { fecha: "2027-02-30" }],
  ["Error: una categoría que no existe", "ranking", { categoria: "Veteranos" }],
];

const cliente = new Client(
  { name: "demo", version: "1.0.0" },
  { versionNegotiation: { mode: "auto" } },
);
await cliente.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL("../src/index.ts", import.meta.url))],
  }),
);

const { tools } = await cliente.listTools();
console.log(`Protocolo ${cliente.getNegotiatedProtocolVersion() ?? "?"}`);
console.log(`Herramientas: ${tools.map((t) => t.name).join(", ")}`);

for (const [pregunta, name, argumentos] of CONSULTAS) {
  const r = await cliente.callTool({ name, arguments: argumentos });
  console.log(`\n# ${pregunta}\n> ${name} ${JSON.stringify(argumentos)}`);
  if (r.isError) console.log(r.content.map((c) => (c.type === "text" ? c.text : "")).join("\n"));
  else console.dir(r.structuredContent, { depth: null, compact: 3, breakLength: 100 });
}

await cliente.close();
