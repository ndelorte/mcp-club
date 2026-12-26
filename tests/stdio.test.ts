import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { describe, expect, it } from "vitest";

const servidor = fileURLToPath(new URL("../src/index.ts", import.meta.url));

describe("servidor como proceso aparte, por stdio", () => {
  it.each([
    ["auto", "2026-07-28"],
    ["legacy", "2025-11-25"],
  ] as const)("atiende a un cliente en modo %s (protocolo %s)", async (mode, version) => {
    const cliente = new Client(
      { name: "tests", version: "1.0.0" },
      { versionNegotiation: { mode } },
    );
    await cliente.connect(
      new StdioClientTransport({ command: process.execPath, args: [servidor], stderr: "ignore" }),
    );
    try {
      expect(cliente.getNegotiatedProtocolVersion()).toBe(version);
      const r = await cliente.callTool({
        name: "ranking",
        arguments: { categoria: "Caballeros Primera", limite: 1 },
      });
      expect(r.structuredContent).toMatchObject({ ranking: [{ posicion: 1 }] });
    } finally {
      await cliente.close();
    }
  });

  it("no escribe nada propio en stdout y termina cuando se cierra la entrada", async () => {
    const proceso = spawn(process.execPath, [servidor]);
    let salida = "";
    proceso.stdout.on("data", (parte: Buffer) => (salida += parte.toString()));
    proceso.stdin.end();
    const [codigo] = (await once(proceso, "exit")) as [number | null];
    expect(codigo).toBe(0);
    expect(salida).toBe("");
  });
});
