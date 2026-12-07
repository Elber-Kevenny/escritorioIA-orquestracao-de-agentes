import type {
  AgentEvent,
  AgentLog,
  AgentState,
  AgentStatus,
  RoomId,
} from "./shared/types.ts";
import { roomPosition } from "./shared/room-anchors.ts";

export interface AgentMessage {
  role: "user" | "assistant" | "tool";
  content: string;
  toolCallId?: string;
}

export interface AgentChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AgentRunResult {
  agent: AgentState;
  reply: string;
}

export interface AgentToolParameters {
  [key: string]: unknown;
  type: "object";
  properties: Record<
    string,
    { type: "string"; description: string; [key: string]: unknown }
  >;
  required?: string[];
  additionalProperties?: boolean;
}

export interface AgentToolDefinition {
  name: string;
  description: string;
  parameters?: AgentToolParameters;
}

export interface HermesToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export type HermesAction =
  | { type: "message"; content: string }
  | { type: "awaiting_input"; content: string }
  | { type: "tool_calls"; toolCalls: HermesToolCall[] };

export interface HermesGateway {
  nextAction(input: {
    agent: AgentState;
    messages: AgentMessage[];
    tools: AgentToolDefinition[];
  }): Promise<HermesAction>;
}

export interface AgentTool extends AgentToolDefinition {
  execute(
    args: Record<string, unknown>,
    context: { agent: AgentState },
  ): Promise<unknown>;
}

export interface AgentHarnessOptions {
  gateway: HermesGateway;
  tools?: AgentTool[];
  maxSteps?: number;
  emit: (event: AgentEvent) => void;
}

const roomByStatus: Record<AgentStatus, RoomId> = {
  IDLE: "lounge",
  EXECUTANDO: "workstation_suporte",
  EM_PAUSA: "copa",
  AGUARDANDO_INPUT: "recepcao",
  ERRO: "banheiro",
};

function roomForAgent(status: AgentStatus, role: string): RoomId {
  if (status === "EXECUTANDO" && /mobile|android|ios/i.test(role)) {
    return "workstation_mobile";
  }
  return roomByStatus[status];
}

export class AgentHarness {
  private readonly agents = new Map<string, AgentState>();
  private readonly histories = new Map<string, AgentMessage[]>();
  private readonly conversations = new Map<string, AgentChatTurn[]>();
  private readonly tools: Map<string, AgentTool>;
  private readonly activeRuns = new Set<string>();
  private readonly maxSteps: number;
  private nextAvatarIndex = 0;

  constructor(private readonly options: AgentHarnessOptions) {
    this.tools = new Map(
      (options.tools ?? []).map((tool) => [tool.name, tool]),
    );
    this.maxSteps = options.maxSteps ?? 8;
    if (!Number.isInteger(this.maxSteps) || this.maxSteps < 1) {
      throw new Error("maxSteps deve ser um inteiro maior que zero.");
    }
  }

  listAgents(): AgentState[] {
    return [...this.agents.values()];
  }

  getAgent(agentId: string): AgentState | undefined {
    return this.agents.get(agentId);
  }

  getConversation(agentId: string): AgentChatTurn[] {
    this.requireAgent(agentId);
    return [...(this.conversations.get(agentId) ?? [])];
  }

  createAgent(input: {
    id: string;
    name: string;
    role: string;
    systemPrompt: string;
    model?: string;
    x?: number;
    y?: number;
  }): AgentState {
    if (this.agents.has(input.id)) {
      throw new Error(`Já existe um agente com id "${input.id}".`);
    }

    const position = this.nextAvailablePosition("lounge");
    const agent: AgentState = {
      id: input.id,
      name: input.name,
      role: input.role,
      ...(input.model ? { model: input.model } : {}),
      avatarIndex: this.nextAvatarIndex++,
      status: "IDLE",
      currentRoom: "lounge",
      x: input.x ?? position.x,
      y: input.y ?? position.y,
      targetX: position.x,
      targetY: position.y,
      currentTool: null,
      systemPrompt: input.systemPrompt,
      logs: [],
    };
    this.agents.set(agent.id, agent);
    this.emitUpdated(agent);
    return agent;
  }

  async run(agentId: string, input: string): Promise<AgentRunResult> {
    this.requireAgent(agentId);
    if (this.activeRuns.has(agentId)) {
      throw new Error(`O agente "${agentId}" já está executando uma tarefa.`);
    }

    this.activeRuns.add(agentId);
    const messages: AgentMessage[] = [
      ...(this.histories.get(agentId) ?? []),
      { role: "user", content: input },
    ];
    const conversation: AgentChatTurn[] = [
      ...(this.conversations.get(agentId) ?? []),
      { role: "user", content: input },
    ];
    this.updateAgent(agentId, { status: "EXECUTANDO", currentTool: null });
    this.addLog(agentId, "info", `Tarefa iniciada: ${input}`);

    try {
      for (let step = 0; step < this.maxSteps; step += 1) {
        const agent = this.requireAgent(agentId);
        const action = await this.options.gateway.nextAction({
          agent,
          messages,
          tools: [...this.tools.values()].map(
            ({ name, description, parameters }) => ({
              name,
              description,
              ...(parameters ? { parameters } : {}),
            }),
          ),
        });

        if (action.type === "message" || action.type === "awaiting_input") {
          messages.push({ role: "assistant", content: action.content });
          conversation.push({ role: "assistant", content: action.content });
          this.addLog(agentId, "info", action.content);
          const updated = this.updateAgent(agentId, {
            status:
              action.type === "awaiting_input" ? "AGUARDANDO_INPUT" : "IDLE",
            currentTool: null,
          });
          this.histories.set(agentId, messages);
          this.conversations.set(agentId, conversation);
          return { agent: updated, reply: action.content };
        }

        if (action.toolCalls.length === 0) {
          throw new Error("O Hermes retornou uma rodada de ferramentas vazia.");
        }

        messages.push({
          role: "assistant",
          content: JSON.stringify(action.toolCalls),
        });

        for (const call of action.toolCalls) {
          const tool = this.tools.get(call.name);
          if (!tool) {
            throw new Error(`Ferramenta não registrada: "${call.name}".`);
          }

          this.updateAgent(agentId, {
            status: "EXECUTANDO",
            currentTool: call.name,
          });
          this.addLog(
            agentId,
            "info",
            `Executando ferramenta: ${call.name}`,
            call.name,
          );

          const result = await tool.execute(call.arguments, {
            agent: this.requireAgent(agentId),
          });
          messages.push({
            role: "tool",
            content: JSON.stringify(result),
            toolCallId: call.id,
          });
          this.addLog(
            agentId,
            "info",
            `Ferramenta concluída: ${call.name}`,
            call.name,
          );
        }
      }

      throw new Error(
        `Limite de ${this.maxSteps} etapas de execução atingido.`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.addLog(agentId, "error", message);
      this.updateAgent(agentId, {
        status: "ERRO",
        currentTool: null,
      });
      throw error;
    } finally {
      this.activeRuns.delete(agentId);
    }
  }

  setStatus(agentId: string, status: AgentStatus): AgentState {
    return this.updateAgent(agentId, {
      status,
      currentTool:
        status === "EXECUTANDO" ? this.requireAgent(agentId).currentTool : null,
    });
  }

  private requireAgent(agentId: string): AgentState {
    const agent = this.agents.get(agentId);
    if (!agent) {
      throw new Error(`Agente não encontrado: "${agentId}".`);
    }
    return agent;
  }

  private updateAgent(
    agentId: string,
    patch: Partial<Pick<AgentState, "status" | "currentTool">>,
  ): AgentState {
    const current = this.requireAgent(agentId);
    const status = patch.status ?? current.status;
    const currentRoom = roomForAgent(status, current.role);
    const destination =
      currentRoom === current.currentRoom
        ? { x: current.targetX, y: current.targetY }
        : this.nextAvailablePosition(currentRoom, agentId);
    const updated: AgentState = {
      ...current,
      ...patch,
      status,
      currentRoom,
      targetX: destination.x,
      targetY: destination.y,
    };
    this.agents.set(agentId, updated);
    this.emitUpdated(updated);
    return updated;
  }

  private nextAvailablePosition(
    room: RoomId,
    excludeAgentId?: string,
  ): { x: number; y: number } {
    const occupied = new Set(
      [...this.agents.values()]
        .filter(
          (agent) => agent.id !== excludeAgentId && agent.currentRoom === room,
        )
        .map((agent) => `${agent.targetX}:${agent.targetY}`),
    );
    for (let slot = 0; slot < 9; slot += 1) {
      const position = roomPosition(room, slot);
      if (!occupied.has(`${position.x}:${position.y}`)) return position;
    }
    return roomPosition(room, 0);
  }

  private addLog(
    agentId: string,
    level: AgentLog["level"],
    message: string,
    toolName?: string,
  ): void {
    const agent = this.requireAgent(agentId);
    const log: AgentLog = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      level,
      message,
      ...(toolName ? { toolName } : {}),
    };
    const updated = { ...agent, logs: [...agent.logs, log] };
    this.agents.set(agentId, updated);
    this.options.emit({ type: "AGENT_LOG", agentId, log });
    this.emitUpdated(updated);
  }

  private emitUpdated(agent: AgentState): void {
    this.options.emit({ type: "AGENT_UPDATED", agent });
  }
}
