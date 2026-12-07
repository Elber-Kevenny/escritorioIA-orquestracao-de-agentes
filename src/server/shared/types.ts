export type AgentStatus =
  | "IDLE"
  | "EXECUTANDO"
  | "EM_PAUSA"
  | "AGUARDANDO_INPUT"
  | "ERRO";

export type RoomId =
  | "lounge"
  | "copa"
  | "workstation_suporte"
  | "workstation_mobile"
  | "recepcao"
  | "banheiro";

export interface AgentLog {
  id: string;
  timestamp: string;
  level: "info" | "error";
  message: string;
  toolName?: string;
}

export interface AgentState {
  id: string;
  name: string;
  role: string;
  model?: string;
  avatarIndex: number;
  status: AgentStatus;
  currentRoom: RoomId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  currentTool: string | null;
  systemPrompt: string;
  logs: AgentLog[];
}

export type AgentEvent =
  | { type: "AGENT_UPDATED"; agent: AgentState }
  | { type: "AGENT_LOG"; agentId: string; log: AgentLog };
