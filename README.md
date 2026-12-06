# Agência de Agentes IA

Esqueleto full-stack em React/TypeScript, Phaser 3 e Fastify. O backend publica
estados e logs em WebSocket; o harness limita rodadas de ferramentas e recebe
um `HermesGateway` injetável.

## Desenvolvimento

```sh
npm install
npm run dev
```

O frontend abre em `http://localhost:5173`. Para iniciar o backend, aponte
`HERMES_GATEWAY_MODULE` para um módulo local que adapte o Hermes instalado:

```sh
HERMES_GATEWAY_MODULE=/caminho/para/hermes-adapter.ts npm run dev:server
```

O módulo deve exportar `gateway`, compatível com `HermesGateway` de
`server/src/agent-harness.ts`, e pode exportar `tools: AgentTool[]`. Essa
fronteira mantém o harness independente do protocolo/SDK Hermes específico,
que precisa ser confirmado no ambiente local. O servidor usa a porta `3001` e o host `0.0.0.0` por padrão; `PORT` e `HOST`
podem sobrescrevê-los.

Rotas iniciais:

- `GET /agents` — lista o estado atual dos agentes.
- `POST /agents` — cria um agente com `id`, `name`, `role` e `systemPrompt`.
- `POST /agents/:agentId/run` — executa uma tarefa com `{ "input": "..." }`.
- `ws://localhost:3001/ws` — transmite `AGENT_UPDATED` e `AGENT_LOG`.

O escritório usa âncoras de sala compartilhadas entre o harness e o Phaser.
O clique em um personagem abre o painel de prompt, ferramenta atual e logs.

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
