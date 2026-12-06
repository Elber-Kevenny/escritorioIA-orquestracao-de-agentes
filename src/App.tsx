import { useCallback, useState } from "react";
import { useAgentsSocket } from "./hooks/useAgentsSocket";
import { OfficeCanvas } from "./office/OfficeCanvas";

const socketUrl =
  import.meta.env.VITE_AGENT_SOCKET_URL ?? "ws://localhost:3001/ws";

export function App() {
  const { agents, socketStatus } = useAgentsSocket(socketUrl);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const selectAgent = useCallback((agentId: string) => {
    setSelectedAgentId(agentId);
  }, []);
  const selected = agents.find((agent) => agent.id === selectedAgentId);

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
            <div className="agent-panel__status">
              <span className={`status-dot status-dot--${selected.status.toLowerCase()}`} />
              {selected.status.replace("_", " ")}
            </div>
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
