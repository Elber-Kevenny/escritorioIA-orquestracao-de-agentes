import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { AgentState } from "./shared/types.ts";
import { createSharedContextTools } from "./shared-context.ts";

const agent: AgentState = {
  id: "agent-a",
  name: "Agente A",
  role: "Especialista",
  avatarIndex: 0,
  status: "IDLE",
  currentRoom: "lounge",
  x: 0,
  y: 0,
  targetX: 0,
  targetY: 0,
  currentTool: null,
  systemPrompt: "",
  logs: [],
};

function getTool(
  tools: ReturnType<typeof createSharedContextTools>,
  name: string,
) {
  const tool = tools.find((candidate) => candidate.name === name);
  assert.ok(tool, `Ferramenta ${name} deve estar registrada`);
  return tool;
}

test("memória compartilhada persiste e atualiza notas pelo título", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "shared-context-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, "memory.json");
  const firstTools = createSharedContextTools(filePath);

  await getTool(firstTools, "save_shared_memory").execute(
    { title: "Preferência", content: "Usar respostas curtas." },
    { agent },
  );
  const updated = await getTool(firstTools, "save_shared_memory").execute(
    { title: "preferência", content: "Responder em português do Brasil." },
    { agent },
  );
  assert.deepEqual(updated, {
    saved: true,
    updated: true,
    title: "Preferência",
    updatedBy: "Agente A",
  });

  const result = (await getTool(
    createSharedContextTools(filePath),
    "search_shared_memory",
  ).execute({ query: "português" }, { agent })) as {
    query: string;
    totalMatches: number;
    results: Array<{ title: string; content: string; updatedBy: string }>;
  };
  assert.equal(result.query, "português");
  assert.equal(result.totalMatches, 1);
  assert.equal(result.results[0]?.title, "Preferência");
  assert.equal(result.results[0]?.content, "Responder em português do Brasil.");
  assert.equal(result.results[0]?.updatedBy, "Agente A");
});

test("tarefas podem ser criadas, atualizadas e consultadas por todos os agentes", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "shared-context-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, "memory.json");
  const tools = createSharedContextTools(filePath);

  const created = (await getTool(tools, "manage_shared_tasks").execute(
    {
      action: "create",
      title: "Documentar ferramentas",
      description: "Atualizar o README com as ferramentas do gateway.",
    },
    { agent },
  )) as { task: { id: string; status: string } };
  assert.equal(created.task.status, "pending");

  await getTool(
    createSharedContextTools(filePath),
    "manage_shared_tasks",
  ).execute(
    { action: "update", id: created.task.id, status: "done" },
    { agent },
  );

  const listed = (await getTool(
    createSharedContextTools(filePath),
    "manage_shared_tasks",
  ).execute({ action: "list", status: "done" }, { agent })) as {
    totalMatches: number;
    tasks: Array<{ id: string; status: string }>;
  };
  assert.equal(listed.totalMatches, 1);
  assert.equal(listed.tasks[0]?.id, created.task.id);
  assert.equal(listed.tasks[0]?.status, "done");
});
