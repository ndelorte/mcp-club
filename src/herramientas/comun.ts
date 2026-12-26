import type { McpServer, ToolCallback } from "@modelcontextprotocol/server";
import * as z from "zod";
import { ErrorConsulta } from "../dominio/errores.ts";

/** Pistas para el cliente: ninguna herramienta escribe ni sale a internet. */
const SOLO_LECTURA = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

export const entradaFecha = z.iso
  .date({ error: "tiene que ser una fecha que exista, con formato AAAA-MM-DD" })
  .describe("Fecha con formato AAAA-MM-DD");

export const salidaAviso = z
  .string()
  .optional()
  .describe("Aclaración cuando la consulta es válida pero no hay nada para mostrar");

/**
 * Registra una consulta como herramienta MCP. Los errores esperables le llegan al modelo con su
 * mensaje; los demás se registran en stderr y salen con un texto genérico.
 */
export function registrar<E extends z.ZodObject, S extends z.ZodObject>(
  servidor: McpServer,
  nombre: string,
  config: { title: string; description: string; inputSchema: E; outputSchema: S },
  consultar: (entrada: z.output<E>) => Promise<z.input<S>>,
) {
  const ejecutar = async (entrada: z.output<E>) => {
    try {
      // Se valida acá, y no solo en el SDK, para que una falla de la fuente también quede registrada.
      return { structuredContent: config.outputSchema.parse(await consultar(entrada)) };
    } catch (error) {
      const esperable = error instanceof ErrorConsulta;
      if (!esperable) console.error(error);
      const texto = esperable ? error.message : "Error interno al consultar los datos del club.";
      return { isError: true as const, content: [{ type: "text" as const, text: texto }] };
    }
  };
  servidor.registerTool(
    nombre,
    { ...config, annotations: SOLO_LECTURA },
    ejecutar as ToolCallback<E, S>,
  );
}
