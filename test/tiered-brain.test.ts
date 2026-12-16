import test from "node:test";
import assert from "node:assert/strict";
import {
  createBrain,
  OpenAICompatibleBrain,
  selectTieredModel,
} from "../src/brain";
import type { PlayerMemory } from "../src/memory/store";

const emptyMemory: PlayerMemory = { preferences: [], events: [] };

test("selectTieredModel routes short chat to fast model and planning queries to smart model", () => {
  assert.equal(selectTieredModel("hello", "fast-m", "smart-m"), "fast-m");
  assert.equal(
    selectTieredModel("帮我规划一下下界路线和分工", "fast-m", "smart-m"),
    "smart-m",
  );
  assert.equal(
    selectTieredModel("a".repeat(85), "fast-m", "smart-m"),
    "smart-m",
  );
});

test("tiered brain enforces per-session budget cap and cooldown with MockBrain fallback", async () => {
  const requestedModels: string[] = [];
  let clock = 10000;
  const fakeFetch = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? "{}")) as { model: string };
    requestedModels.push(body.model);
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: `ok:${body.model}` } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;

  const brain = createBrain({
    env: {
      BRAIN_PROVIDER: "openai-compatible",
      LLM_API_KEY: "test-placeholder-only",
      LLM_MODEL: "default-m",
      LLM_FAST_MODEL: "fast-m",
      LLM_SMART_MODEL: "smart-m",
      LLM_MAX_CALLS_PER_SESSION: "2",
      LLM_COOLDOWN_MS: "1000",
    },
    fetchFn: fakeFetch,
    nowFn: () => clock,
  });

  // 1st call: fast model
  const r1 = await brain.reply({
    player: "Alex",
    text: "你好",
    memory: emptyMemory,
  });
  assert.equal(r1, "ok:fast-m");

  // Cooldown active (clock unchanged) -> falls back to MockBrain without calling fetch
  const rCooldown = await brain.reply({
    player: "Alex",
    text: "你好",
    memory: emptyMemory,
  });
  assert.ok(rCooldown.includes("Alex"));
  assert.equal(requestedModels.length, 1);

  // Advance clock past cooldown -> 2nd call uses smart model
  clock += 1500;
  const r2 = await brain.reply({
    player: "Alex",
    text: "请规划一下探索矿洞的策略",
    memory: emptyMemory,
  });
  assert.equal(r2, "ok:smart-m");
  assert.deepEqual(requestedModels, ["fast-m", "smart-m"]);

  // Budget exhausted (2/2 used) -> falls back cleanly to MockBrain
  clock += 5000;
  const rBudget = await brain.reply({
    player: "Alex",
    text: "你好",
    memory: emptyMemory,
  });
  assert.ok(rBudget.includes("Alex"));
  assert.equal(requestedModels.length, 2);
});

test("OpenAICompatibleBrain falls back cleanly on HTTP error", async () => {
  const brain = createBrain({
    env: {
      BRAIN_PROVIDER: "openai-compatible",
      LLM_API_KEY: "test-placeholder-only",
      LLM_COOLDOWN_MS: "0",
    },
    fetchFn: (async () =>
      new Response("upstream error", { status: 500 })) as typeof fetch,
  });
  const reply = await brain.reply({
    player: "Alex",
    text: "你好",
    memory: emptyMemory,
  });
  assert.ok(reply.includes("Alex"));
  assert.ok(OpenAICompatibleBrain);
});
