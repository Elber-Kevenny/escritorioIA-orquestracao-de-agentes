import { useEffect, useState } from "react";
import type { AgentEvent, AgentState } from "../server/shared/types";

export type SocketStatus = "connecting" | "connected" | "disconnected";

export function useAgentsSocket(url: string): {
  agents: AgentState[];
  socketStatus: SocketStatus;
} {
  const [agents, setAgents] = useState<AgentState[]>([]);
  const [socketStatus, setSocketStatus] = useState<SocketStatus>("connecting");

  useEffect(() => {
    let reconnectTimer: number | undefined;
    let disposed = false;
    let socket: WebSocket;

    const connect = () => {
      socket = new WebSocket(url);
      socket.onopen = () => setSocketStatus("connected");
      socket.onmessage = (message) => {
        let event: AgentEvent;
        try {
          event = JSON.parse(String(message.data)) as AgentEvent;
        } catch (error) {
          console.error("Evento WebSocket de agente inválido.", error);
          return;
        }

        if (event.type === "AGENT_UPDATED") {
          setAgents((current) => {
            const existing = current.some(
              (agent) => agent.id === event.agent.id,
            );
            return existing
              ? current.map((agent) =>
                  agent.id === event.agent.id ? event.agent : agent,
                )
              : [...current, event.agent];
          });
        } else if (event.type === "AGENT_LOG") {
          setAgents((current) =>
            current.map((agent) =>
              agent.id === event.agentId
                ? { ...agent, logs: [...agent.logs, event.log] }
                : agent,
            ),
          );
        }
      };
      socket.onerror = (error) => {
        console.error("Falha na conexão WebSocket dos agentes.", error);
      };
      socket.onclose = () => {
        if (disposed) return;
        setSocketStatus("disconnected");
        reconnectTimer = window.setTimeout(connect, 2000);
      };
    };

    connect();
    return () => {
      disposed = true;
      window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [url]);

  return { agents, socketStatus };
}
