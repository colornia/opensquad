export type BotRole = "generalist" | "gatherer" | "guardian" | "scout";

export interface RoleMeta {
  id: BotRole;
  zh: string;
  en: string;
  summaryZh: string;
  summaryEn: string;
  rallyAction: "follow" | "protect" | "come";
}

export const ROLES: Record<BotRole, RoleMeta> = {
  generalist: {
    id: "generalist",
    zh: "全能",
    en: "generalist",
    summaryZh: "跟随、采集与护卫都可胜任",
    summaryEn: "handles following, gathering, and guarding",
    rallyAction: "follow",
  },
  gatherer: {
    id: "gatherer",
    zh: "采集手",
    en: "gatherer",
    summaryZh: "专注资源采集与物资交付，不主动近战",
    summaryEn: "focuses on gathering and delivery; avoids melee combat",
    rallyAction: "follow",
  },
  guardian: {
    id: "guardian",
    zh: "护卫",
    en: "guardian",
    summaryZh: "负责近身保护与清理附近敌对生物",
    summaryEn: "focuses on protecting players and clearing hostile mobs",
    rallyAction: "protect",
  },
  scout: {
    id: "scout",
    zh: "侦察手",
    en: "scout",
    summaryZh: "负责快速集结、探路与回报状态，不主动近战",
    summaryEn:
      "focuses on fast rally, scouting, and status; avoids melee combat",
    rallyAction: "come",
  },
};

const ROLE_ALIASES: Record<string, BotRole> = {
  generalist: "generalist",
  all: "generalist",
  default: "generalist",
  全能: "generalist",
  通用: "generalist",
  gatherer: "gatherer",
  miner: "gatherer",
  collector: "gatherer",
  采集: "gatherer",
  采集手: "gatherer",
  矿工: "gatherer",
  guardian: "guardian",
  guard: "guardian",
  fighter: "guardian",
  护卫: "guardian",
  保镖: "guardian",
  守卫: "guardian",
  scout: "scout",
  explorer: "scout",
  侦察: "scout",
  侦察手: "scout",
  探路: "scout",
};

export function parseRole(raw: string): BotRole | null {
  const key = raw.trim().toLowerCase();
  return Object.hasOwn(ROLE_ALIASES, key) ? ROLE_ALIASES[key] : null;
}

export function roleLabel(role: BotRole, zh: boolean): string {
  return zh ? ROLES[role].zh : ROLES[role].en;
}

export function canEngageMelee(role: BotRole): boolean {
  return role === "generalist" || role === "guardian";
}
