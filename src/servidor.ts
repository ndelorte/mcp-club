import { McpServer } from "@modelcontextprotocol/server";
import type { Club } from "./datos/esquema.ts";
import type { FuenteDatos } from "./datos/fuente.ts";
import { registrarCompetencias } from "./herramientas/competencias.ts";
import { registrarTurnos } from "./herramientas/turnos.ts";

const instrucciones = (club: Club) =>
  [
    `Consultas de solo lectura sobre ${club.nombre}, un club de tenis ficticio con datos de ejemplo.`,
    `Hay turnos cargados del ${club.turnosDesde} al ${club.turnosHasta} y resultados hasta el ${club.actualizadoAl}.`,
    "La liga es por equipos (fixture y tabla_posiciones) y el circuito es individual (ranking): tienen categorías distintas.",
    "No se puede reservar, cancelar ni modificar nada.",
  ].join(" ");

export function crearServidor(fuente: FuenteDatos, club: Club): McpServer {
  const servidor = new McpServer(
    { name: "mcp-club", version: "1.0.0" },
    { instructions: instrucciones(club) },
  );
  registrarTurnos(servidor, fuente);
  registrarCompetencias(servidor, fuente);
  return servidor;
}
