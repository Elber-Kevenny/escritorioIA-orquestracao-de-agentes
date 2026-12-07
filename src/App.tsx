import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAgentsSocket } from "./hooks/useAgentsSocket";
import { OfficeCanvas } from "./office/OfficeCanvas";

const socketUrl =
  import.meta.env.VITE_AGENT_SOCKET_URL ?? "ws://localhost:3001/ws";
const apiUrl = import.meta.env.VITE_AGENT_API_URL ?? "http://localhost:3001";

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

function isChatTurnList(value: unknown): value is ChatTurn[] {
  return (
    Array.isArray(value) &&
    value.every(
      (turn) =>
        typeof turn === "object" &&
        turn !== null &&
        (turn.role === "user" || turn.role === "assistant") &&
        typeof turn.content === "string",
    )
  );
}

function apiErrorMessage(value: unknown, fallback: string): string {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
  ) {
    return value.error;
  }
  return fallback;
}

function isRunResponse(value: unknown): value is { reply: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "reply" in value &&
    typeof value.reply === "string"
  );
}

export function App() {
  const { agents, socketStatus } = useAgentsSocket(socketUrl);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<
    Record<string, ChatTurn[]>
  >({});
  const [chatInputs, setChatInputs] = useState<Record<string, string>>({});
  const [chatErrors, setChatErrors] = useState<Record<string, string>>({});
  const [loadingConversationIds, setLoadingConversationIds] = useState<
    Set<string>
  >(new Set());
  const [sendingAgentIds, setSendingAgentIds] = useState<Set<string>>(
    new Set(),
  );
  const selectAgent = useCallback((agentId: string) => {
    setSelectedAgentId(agentId);
  }, []);
  const selected = agents.find((agent) => agent.id === selectedAgentId);
  const conversation = selectedAgentId
    ? conversations[selectedAgentId] ?? []
    : [];
  const chatInput = selectedAgentId ? chatInputs[selectedAgentId] ?? "" : "";
  const chatError = selectedAgentId
    ? chatErrors[selectedAgentId] ?? null
    : null;
  const conversationLoading = selectedAgentId
    ? loadingConversationIds.has(selectedAgentId)
    : false;
  const isSending = selectedAgentId
    ? sendingAgentIds.has(selectedAgentId)
    : false;

  useEffect(() => {
    if (!selectedAgentId) return;

    const agentId = selectedAgentId;
    const controller = new AbortController();
    setChatErrors((current) => {
      const next = { ...current };
      delete next[agentId];
      return next;
    });
    setLoadingConversationIds((current) => new Set(current).add(agentId));

    void (async () => {
      try {
        const response = await fetch(
          `${apiUrl}/agents/${encodeURIComponent(agentId)}/conversation`,
          { signal: controller.signal },
        );
        const payload: unknown = await response.json();
        if (!response.ok) {
          throw new Error(
            apiErrorMessage(payload, "Não foi possível carregar a conversa."),
          );
        }
        if (!isChatTurnList(payload)) {
          throw new Error("O servidor retornou uma conversa inválida.");
        }
        setConversations((current) => ({
          ...current,
          [agentId]: payload,
        }));
      } catch (error) {
        if (controller.signal.aborted) return;
        setChatErrors((current) => ({
          ...current,
          [agentId]:
            error instanceof Error
              ? error.message
              : "Não foi possível carregar a conversa.",
        }));
      } finally {
        if (!controller.signal.aborted) {
          setLoadingConversationIds((current) => {
            const next = new Set(current);
            next.delete(agentId);
            return next;
          });
        }
      }
    })();

    return () => {
      controller.abort();
      setLoadingConversationIds((current) => {
        const next = new Set(current);
        next.delete(agentId);
        return next;
      });
    };
  }, [selectedAgentId]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const agentId = selectedAgentId;
    const input = chatInput.trim();
    if (
      !agentId ||
      !input ||
      sendingAgentIds.has(agentId) ||
      loadingConversationIds.has(agentId) ||
      selected?.status === "EXECUTANDO"
    ) {
      return;
    }

    setChatInputs((current) => ({ ...current, [agentId]: "" }));
    setChatErrors((current) => {
      const next = { ...current };
      delete next[agentId];
      return next;
    });
    setSendingAgentIds((current) => new Set(current).add(agentId));
    setConversations((current) => ({
      ...current,
      [agentId]: [
        ...(current[agentId] ?? []),
        { role: "user", content: input },
      ],
    }));

    try {
      const response = await fetch(
        `${apiUrl}/agents/${encodeURIComponent(agentId)}/run`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input }),
        },
      );
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(apiErrorMessage(payload, "O agente não conseguiu responder."));
      }
      if (!isRunResponse(payload)) {
        throw new Error("O servidor retornou uma resposta inválida.");
      }
      setConversations((current) => ({
        ...current,
        [agentId]: [
          ...(current[agentId] ?? []),
          { role: "assistant", content: payload.reply },
        ],
      }));
    } catch (error) {
      setChatErrors((current) => ({
        ...current,
        [agentId]:
          error instanceof Error ? error.message : "Falha ao enviar mensagem.",
      }));
    } finally {
      setSendingAgentIds((current) => {
        const next = new Set(current);
        next.delete(agentId);
        return next;
      });
    }
  }

  return (
    <main className="agency">
      <header className="agency__header">
        <div>
          <p className="agency__eyebrow">SIMULACAO DE ESCRITORIO</p>
          <h1>Agência de Agentes IA</h1>
        </div>
        <div className={`connection connection--${socketStatus}`}>
          <span className="connection__dot" />
          {socketStatus === "connected" ? "Ao vivo" : socketStatus === "connecting" ? "Conectando" : "Desconectado"}
        </div>
      </header>

      <section className="agency__workspace">
        <div className="office-card">
          <div className="office-card__heading">
            <div>
              <span className="agency__eyebrow">PISO 01</span>
              <h2>Escritório</h2>
            </div>
            <span className="office-card__count">{agents.length} agentes</span>
          </div>
          <OfficeCanvas agents={agents} onSelectAgent={selectAgent} />
          <p className="office-card__hint">Clique em um agente para ver o perfil e os logs.</p>
        </div>

        {selected ? (
          <aside className="agent-panel">
            <button
              className="agent-panel__close"
              onClick={() => setSelectedAgentId(null)}
              aria-label="Fechar painel"
            >
              ×
            </button>
            <span className="agency__eyebrow">PERFIL DO AGENTE</span>
            <h2>{selected.name}</h2>
            <p className="agent-panel__role">{selected.role}</p>
            {selected.model && (
              <p className="agent-panel__model">{selected.model}</p>
            )}
            <div className="agent-panel__status">
              <span className={`status-dot status-dot--${selected.status.toLowerCase()}`} />
              {selected.status.replace("_", " ")}
            </div>
            <section className="agent-chat">
              <h3>Conversa</h3>
              <div className="agent-chat__messages" role="log" aria-live="polite">
                {conversationLoading ? (
                  <p className="muted">Carregando conversa...</p>
                ) : conversation.length === 0 ? (
                  <p className="muted">Envie uma mensagem para começar.</p>
                ) : (
                  conversation.map((turn, index) => (
                    <article
                      className={`chat-message chat-message--${turn.role}`}
                      key={`${index}-${turn.role}`}
                    >
                      <span>{turn.role === "user" ? "Você" : selected.name}</span>
                      <p>{turn.content}</p>
                    </article>
                  ))
                )}
                {isSending && (
                  <p className="chat__thinking" aria-label="Agente respondendo">
                    {selected.name} está respondendo...
                  </p>
                )}
              </div>
              {chatError && (
                <p className="chat__error" role="alert">
                  {chatError}
                </p>
              )}
              <form className="agent-chat__form" onSubmit={sendMessage}>
                <label className="sr-only" htmlFor="agent-message">
                  Mensagem para {selected.name}
                </label>
                <textarea
                  id="agent-message"
                  value={chatInput}
                  onChange={(event) => {
                    setChatInputs((current) => ({
                      ...current,
                      [selected.id]: event.target.value,
                    }));
                  }}
                  placeholder="Escreva sua mensagem..."
                  disabled={
                    conversationLoading ||
                    isSending ||
                    selected.status === "EXECUTANDO"
                  }
                />
                <button
                  type="submit"
                  disabled={
                    !chatInput.trim() ||
                    conversationLoading ||
                    isSending ||
                    selected.status === "EXECUTANDO"
                  }
                >
                  {isSending ? "Enviando..." : "Enviar"}
                </button>
              </form>
            </section>
            <section>
              <h3>Prompt do sistema</h3>
              <pre>{selected.systemPrompt || "Nenhum prompt configurado."}</pre>
            </section>
            <section>
              <h3>Ferramenta atual</h3>
              <p>{selected.currentTool ?? "Nenhuma"}</p>
            </section>
            <section className="agent-panel__logs">
              <h3>Logs do harness</h3>
              {selected.logs.length === 0 ? (
                <p className="muted">Ainda não há logs.</p>
              ) : (
                <ol>
                  {[...selected.logs].reverse().map((log) => (
                    <li className={`log log--${log.level}`} key={log.id}>
                      <time>{new Date(log.timestamp).toLocaleTimeString()}</time>
                      <p>{log.message}</p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </aside>
        ) : (
          <aside className="empty-panel">
            <div className="empty-panel__icon">✦</div>
            <h2>Seu time, em tempo real</h2>
            <p>Selecione um agente no escritório para inspecionar seu contexto e atividade.</p>
          </aside>
        )}
      </section>
    </main>
  );
}
