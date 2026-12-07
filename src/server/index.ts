import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import type { AgentEvent } from "./shared/types.ts";
import { AgentHarness, type AgentHarnessOptions } from "./agent-harness.ts";

export interface AgentServerOptions extends Omit<AgentHarnessOptions, "emit"> {
  host?: string;
  port?: number;
  webOrigin?: string;
}

export interface AgentServer {
  app: FastifyInstance;
  harness: AgentHarness;
  start(): Promise<string>;
  close(): Promise<void>;
}

export async function createAgentServer(
  options: AgentServerOptions,
): Promise<AgentServer> {
  const app = Fastify({ logger: true });
  const allowedOrigins = new Set([
    options.webOrigin ?? "http://localhost:5173",
    "http://127.0.0.1:5173",
  ]);
  const clients = new Set<{
    send(payload: string): void;
    readyState: number;
  }>();
  const harness = new AgentHarness({
    ...options,
    emit(event: AgentEvent) {
      const payload = JSON.stringify(event);
      for (const client of clients) {
        if (client.readyState === 1) client.send(payload);
      }
    },
  });

  await app.register(cors, {
    origin: (origin, callback) => {
      callback(null, !origin || allowedOrigins.has(origin));
    },
  });
  await app.register(websocket);
  app.get("/ws", { websocket: true }, (socket) => {
    clients.add(socket);
    for (const agent of harness.listAgents()) {
      socket.send(
        JSON.stringify({ type: "AGENT_UPDATED", agent } satisfies AgentEvent),
      );
    }
    socket.on("close", () => clients.delete(socket));
  });

  app.get("/agents", async () => harness.listAgents());

  app.get<{
    Params: { agentId: string };
  }>("/agents/:agentId/conversation", async (request, reply) => {
    try {
      return harness.getConversation(request.params.agentId);
    } catch (error) {
      return reply.code(404).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.post<{
    Body: {
      id: string;
      name: string;
      role: string;
      systemPrompt: string;
      model?: string;
      x?: number;
      y?: number;
    };
  }>("/agents", async (request, reply) => {
    try {
      return reply.code(201).send(harness.createAgent(request.body));
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });

  app.post<{
    Params: { agentId: string };
    Body: { input: string };
  }>("/agents/:agentId/run", async (request, reply) => {
    try {
      return await harness.run(request.params.agentId, request.body.input);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const status = message.startsWith("Agente não encontrado") ? 404 : 500;
      return reply.code(status).send({ error: message });
    }
  });

  return {
    app,
    harness,
    start: () =>
      app.listen({
        host: options.host ?? "0.0.0.0",
        port: options.port ?? 3001,
      }),
    close: () => app.close(),
  };
}
