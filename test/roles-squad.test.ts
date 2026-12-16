import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, ConfigurationError } from "../src/config";
import { addressed, route } from "../src/planner/router";
import { Controller } from "../src/planner/controller";
import { MockBrain } from "../src/brain";
import { MemoryStore } from "../src/memory/store";
import { bindChatSession } from "../src/minecraft/chat-session";
import type { Skills } from "../src/skills";

test("config validates BOT_ROLE and SQUAD_PREFIX with safe defaults", () => {
  const def = loadConfig({});
  assert.equal(def.role, "generalist");
  assert.equal(def.squadPrefix, "!squad");
  assert.equal(def.llmMaxCallsPerSession, 50);
  assert.equal(def.llmCooldownMs, 2000);

  const custom = loadConfig({
    BOT_ROLE: "guardian",
    SQUAD_PREFIX: "!team",
    LLM_MAX_CALLS_PER_SESSION: "25",
    LLM_COOLDOWN_MS: "500",
  });
  assert.equal(custom.role, "guardian");
  assert.equal(custom.squadPrefix, "!team");
  assert.equal(custom.llmMaxCallsPerSession, 25);
  assert.equal(custom.llmCooldownMs, 500);

  assert.throws(
    () => loadConfig({ BOT_ROLE: "wizard" }),
    (err: unknown) =>
      err instanceof ConfigurationError && err.setting === "BOT_ROLE",
  );
  assert.throws(
    () => loadConfig({ SQUAD_PREFIX: "  " }),
    (err: unknown) =>
      err instanceof ConfigurationError && err.setting === "SQUAD_PREFIX",
  );
});

test("router handles role queries, role switching, and squad rally commands", () => {
  assert.deepEqual(route("角色"), { kind: "role" });
  assert.deepEqual(route("切换角色 护卫"), { kind: "role", role: "guardian" });
  assert.deepEqual(route("set role gatherer"), {
    kind: "role",
    role: "gatherer",
  });
  assert.deepEqual(route("各就各位"), { kind: "squad_rally" });
  assert.deepEqual(route("rally"), { kind: "squad_rally" });
  assert.equal(route("切换角色 魔法师").kind, "invalid");

  assert.equal(
    addressed("!squad 各就各位", "!bot", "OpenSquad", "!squad"),
    "各就各位",
  );
  assert.equal(addressed("!squad 停下", "!bot", "OpenSquad", "!squad"), "停下");
});

test("role specialization gates melee combat and customizes squad rally behavior", async () => {
  const dir = mkdtempSync(join(tmpdir(), "opensquad-roles-"));
  try {
    const calls: string[] = [];
    const said: string[] = [];
    const skills: Skills = {
      follow: async (p) => {
        calls.push(`follow:${p}`);
        return `Following ${p}.`;
      },
      come: async (p) => {
        calls.push(`come:${p}`);
        return `I'm here, ${p}.`;
      },
      protect: async (p) => {
        calls.push(`protect:${p}`);
        return `Protecting ${p} from nearby hostile mobs. Say stop to finish.`;
      },
      attack: async () => {
        calls.push("attack");
        return "Attacking nearby hostile mobs. Say stop to finish.";
      },
      collect: async () => "ok",
      give: async () => "ok",
      stop: async () => {
        calls.push("stop");
      },
    };
    const memory = new MemoryStore(join(dir, "memory.json"));
    const ctrl = new Controller(
      skills,
      new MockBrain(),
      memory,
      (msg) => said.push(msg),
      5000,
      "gatherer",
    );

    await ctrl.handle("Alex", "攻击");
    assert.equal(calls.includes("attack"), false);
    assert.ok(said.at(-1)?.includes("采集手"));

    await ctrl.handle("Alex", "切换角色 护卫");
    assert.ok(said.at(-1)?.includes("护卫"));

    await ctrl.handle("Alex", "攻击");
    assert.equal(calls.includes("attack"), true);

    await ctrl.handle("Alex", "各就各位");
    assert.equal(calls.at(-1), "protect:Alex");

    await ctrl.handle("Alex", "set role scout");
    await ctrl.handle("Alex", "rally");
    assert.equal(calls.at(-1), "come:Alex");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("chat session routes !squad broadcast messages when ready", async () => {
  const bot = new EventEmitter() as EventEmitter & { username: string };
  bot.username = "ScoutBot";
  const handled: Array<{ player: string; text: string }> = [];
  bindChatSession(
    bot,
    {
      handle: async (player, text) => {
        handled.push({ player, text });
      },
      invalidate: () => {},
    },
    { prefix: "!bot", squadPrefix: "!squad", allowedPlayers: [] },
  );
  bot.emit("spawn");
  bot.emit("chat", "Alex", "!squad 集合");
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(handled, [{ player: "Alex", text: "集合" }]);
});
