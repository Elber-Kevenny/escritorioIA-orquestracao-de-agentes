# Agência de Agentes IA

Esqueleto full-stack em React/TypeScript, Phaser 3 e Fastify. O backend publica
estados e logs em WebSocket; o harness limita rodadas de ferramentas e recebe
um `HermesGateway` injetável.

## Desenvolvimento

```sh
npm install
npm run dev
```

O frontend abre em `http://localhost:5173`. Configure a chave da NVIDIA no
arquivo `.env` (ignorado pelo Git):

```sh
NVIDIA_API_KEY=sua-chave
TAVILY_API_KEY=sua-chave-tavily
NVIDIA_ORCHESTRATOR_MODEL=nvidia/nemotron-3-ultra-550b-a55b
NVIDIA_WORKER_MODEL=minimaxai/minimax-m3.1-flash
```

Inicie o backend em outro terminal com `npm run dev:server`. Ele usa a API
compatível com OpenAI da NVIDIA (`https://integrate.api.nvidia.com/v1`). O
backend carrega `.env` automaticamente e inicia Marcos como orquestrador e
MiniMax como agente especialista. Marcos pode delegar tarefas com a ferramenta
`delegate_task`; também é possível abrir a conversa do MiniMax diretamente na
interface. `NVIDIA_ORCHESTRATOR_MODEL` e `NVIDIA_WORKER_MODEL` selecionam os
modelos de cada agente. `NVIDIA_MODEL` permanece disponível como modelo padrão
alternativo.

As tarefas, regras comerciais e limitações dos agentes estão em
[agents.md](./agents.md), carregado nos prompts pelo backend.
As ferramentas `web_search` e `open_public_page` usam Tavily para buscar
resultados e extrair conteúdo de URLs públicas. Configure `TAVILY_API_KEY` no
`.env`; o uso está sujeito aos limites e créditos da conta Tavily.

Todos os agentes também recebem `save_shared_memory`,
`search_shared_memory` e `manage_shared_tasks`. As notas e tarefas ficam em
`.data/agent-memory.json`, persistem após reiniciar o servidor e são
compartilhadas pelos agentes. Defina `AGENT_MEMORY_FILE` para escolher outro
caminho. Os agentes são instruídos a consultar esse contexto quando relevante
e a salvar decisões confirmadas; não use a memória para senhas, chaves ou
outros dados sensíveis. O adaptador Hermes deste projeto não executa comandos
arbitrários do sistema; ferramentas adicionais podem ser fornecidas pelo
módulo `HERMES_GATEWAY_MODULE`.

Para enviar uma tarefa ao agente:

```sh
curl -X POST http://localhost:3001/agents/nvidia-agent/run \
  -H 'Content-Type: application/json' \
  -d '{"input":"Olá! Apresente-se brevemente."}'
```

Também é possível definir `HERMES_GATEWAY_MODULE` para usar um adaptador
alternativo. Esse módulo deve exportar `gateway`, compatível com
`HermesGateway` de `src/server/agent-harness.ts`, e pode exportar
`tools: AgentTool[]`. O servidor usa a porta `3001` e o host `0.0.0.0` por
padrão; `PORT` e `HOST` podem sobrescrevê-los. Se a interface estiver em outra
origem, configure `WEB_ORIGIN` com a URL dela para permitir as requisições do
navegador.

Rotas iniciais:

- `GET /agents` — lista o estado atual dos agentes.
- `GET /agents/:agentId/conversation` — recupera o histórico da conversa.
- `POST /agents` — cria um agente com `id`, `name`, `role`, `systemPrompt` e, opcionalmente, `model`.
- `POST /agents/:agentId/run` — envia uma mensagem com `{ "input": "..." }` e retorna a resposta.
- `ws://localhost:3001/ws` — transmite `AGENT_UPDATED` e `AGENT_LOG`.

O escritório usa âncoras de sala compartilhadas entre o harness e o Phaser.
Clique em um personagem para conversar com o agente e consultar o prompt, a
ferramenta atual e os logs. O histórico fica em memória no backend e é perdido
quando o servidor reinicia. Cada agente recebe um índice de avatar próprio,
usado para gerar uma aparência distinta no escritório. Uma conversa em andamento
desabilita apenas o agente ocupado; os demais continuam disponíveis.

## Assets do escritório

`OfficeCanvas` renderiza cenário, móveis e personagens proceduralmente quando
nenhum asset é informado. Para substituir o personagem por uma spritesheet,
passe `assets.agentSpritesheet` com o URL público, dimensões dos frames e os
índices dos frames idle/walk/work. Para usar um mapa Tiled, passe
`assets.tilemap` com o JSON, a imagem do tileset, o nome do tileset do mapa e a
camada de chão. Coloque os arquivos em `public/` e use URLs a partir de `/`,
por exemplo `/assets/office/agents.png`. O mapa externo deve usar o mundo
960×560; sem os arquivos ou sem as texturas carregadas, a cena continua com o
fallback procedural.
