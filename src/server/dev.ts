import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  createAgentServer,
  type AgentServerOptions,
} from "./index.ts";
import type { AgentTool, HermesGateway } from "./agent-harness.ts";

function isHermesGateway(value: unknown): value is HermesGateway {
  return (
    typeof value === "object" &&
    value !== null &&
    "nextAction" in value &&
    typeof value.nextAction === "function"
  );
}

function isAgentToolArray(value: unknown): value is AgentTool[] {
  return (
    Array.isArray(value) &&
    value.every(
      (tool) =>
        typeof tool === "object" &&
        tool !== null &&
        "name" in tool &&
        typeof tool.name === "string" &&
        "description" in tool &&
        typeof tool.description === "string" &&
        "execute" in tool &&
        typeof tool.execute === "function",
    )
  );
}

const adapterPath = process.env.HERMES_GATEWAY_MODULE;
if (!adapterPath) {
  throw new Error(
    "Defina HERMES_GATEWAY_MODULE apontando para um módulo local que exporte gateway e, opcionalmente, tools.",
  );
}

const adapter: unknown = await import(pathToFileURL(resolve(adapterPath)).href);
if (typeof adapter !== "object" || adapter === null || !("gateway" in adapter)) {
  throw new Error("O módulo Hermes precisa exportar um objeto gateway.");
}

const gateway = adapter.gateway;
if (!isHermesGateway(gateway)) {
  throw new Error("gateway precisa implementar HermesGateway.nextAction().");
}

const tools = "tools" in adapter ? adapter.tools : undefined;
if (tools !== undefined && !isAgentToolArray(tools)) {
  throw new Error("A exportação tools precisa ser um array de AgentTool válido.");
}

const port = Number(process.env.PORT ?? 3001);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error("PORT precisa ser um inteiro entre 0 e 65535.");
}

const options: AgentServerOptions = {
  gateway,
  ...(tools ? { tools } : {}),
  host: process.env.HOST ?? "0.0.0.0",
  port,
};
const server = await createAgentServer(options);
const address = await server.start();
console.info(`Servidor de agentes disponível em ${address}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void server.close().then(() => process.exit(0));
  });
}
