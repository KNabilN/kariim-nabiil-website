import { shuffleArray } from "@/lib/quizzes/shuffle";
import type { Section2Mission, Section2Stage } from "./schema";

export type S2MissionState = {
  missionId: string;
  version: string;
  /** -1 intro, 0..n-1 stages, n summary */
  screen: number;
  order: Record<string, string[]>;
  multi: Record<string, string[]>;
  match: Record<string, Record<string, string>>;
  validated: boolean[];
  opened: boolean;
};

export type S2Evaluation = {
  ok: boolean;
  messageKey: "success" | "incorrect" | "empty";
  wrongIds: string[];
};

function versionString(mission: Section2Mission): string {
  return String(mission.version);
}

function stableShuffleIds(ids: string[], salt: string): string[] {
  // Deterministic-ish shuffle for a given attempt salt using Fisher–Yates on a copy.
  // For first load we use random shuffle; restore keeps saved order.
  void salt;
  return shuffleArray(ids);
}

export function initialS2State(mission: Section2Mission): S2MissionState {
  const order: Record<string, string[]> = {};
  const multi: Record<string, string[]> = {};
  const match: Record<string, Record<string, string>> = {};

  for (const stage of mission.stages) {
    if (stage.type === "order") {
      let shuffled = stableShuffleIds(
        stage.items.map((i) => i.id),
        `${mission.id}:${stage.id}`,
      );
      // Ensure initial order is not already correct.
      if (shuffled.every((id, i) => id === stage.expected[i])) {
        shuffled = [...shuffled.slice(1), shuffled[0]];
      }
      order[stage.id] = shuffled;
    } else if (stage.type === "multi") {
      multi[stage.id] = [];
    } else if (stage.type === "match") {
      match[stage.id] = {};
    }
  }

  return {
    missionId: mission.id,
    version: versionString(mission),
    screen: -1,
    order,
    multi,
    match,
    validated: Array(mission.stages.length).fill(false),
    opened: true,
  };
}

export function evaluateS2Stage(
  stage: Section2Stage,
  state: S2MissionState,
): S2Evaluation {
  if (stage.type === "order") {
    const response = state.order[stage.id] ?? [];
    if (!response.length) return { ok: false, messageKey: "empty", wrongIds: [] };
    const wrongIds = response.filter((id, i) => id !== stage.expected[i]);
    const ok =
      response.length === stage.expected.length &&
      response.every((v, i) => v === stage.expected[i]);
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds };
  }

  if (stage.type === "multi") {
    const response = state.multi[stage.id] ?? [];
    if (!response.length) return { ok: false, messageKey: "empty", wrongIds: [] };
    const unique = new Set(response);
    const expected = new Set(stage.expected);
    const missing = stage.expected.filter((id) => !unique.has(id));
    const extra = response.filter((id) => !expected.has(id));
    const ok =
      unique.size === response.length &&
      response.length === stage.expected.length &&
      stage.expected.every((v) => unique.has(v));
    return {
      ok,
      messageKey: ok ? "success" : "incorrect",
      wrongIds: [...missing, ...extra],
    };
  }

  // match
  const response = state.match[stage.id] ?? {};
  const keys = Object.keys(stage.expected);
  if (!keys.length || keys.some((k) => !response[k])) {
    return { ok: false, messageKey: "empty", wrongIds: keys.filter((k) => !response[k]) };
  }
  const wrongIds = keys.filter((k) => response[k] !== stage.expected[k]);
  const ok =
    Object.keys(response).length === keys.length &&
    keys.every((k) => response[k] === stage.expected[k]);
  return { ok, messageKey: ok ? "success" : "incorrect", wrongIds };
}

export function isS2Complete(mission: Section2Mission, state: S2MissionState): boolean {
  return mission.stages.every((stage, i) => {
    if (!state.validated[i]) return false;
    return evaluateS2Stage(stage, state).ok;
  });
}

export function restoreS2State(mission: Section2Mission, value: unknown): S2MissionState {
  const base = initialS2State(mission);
  if (!value || typeof value !== "object") return base;
  const saved = value as Partial<S2MissionState>;
  if (saved.missionId !== mission.id || saved.version !== versionString(mission)) return base;

  for (const stage of mission.stages) {
    if (stage.type === "order") {
      const order = saved.order?.[stage.id];
      const ids = stage.items.map((i) => i.id);
      if (
        Array.isArray(order) &&
        order.length === ids.length &&
        new Set(order).size === ids.length &&
        order.every((id) => ids.includes(id))
      ) {
        base.order[stage.id] = [...order];
      }
    } else if (stage.type === "multi") {
      const multi = saved.multi?.[stage.id];
      const ids = new Set(stage.items.map((i) => i.id));
      if (Array.isArray(multi)) {
        base.multi[stage.id] = [...new Set(multi.filter((id) => ids.has(id)))];
      }
    } else if (stage.type === "match") {
      const match = saved.match?.[stage.id];
      const itemIds = new Set(stage.items.map((i) => i.id));
      const targetIds = new Set(stage.targets.map((t) => t.id));
      if (match && typeof match === "object" && !Array.isArray(match)) {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(match)) {
          if (itemIds.has(k) && typeof v === "string" && targetIds.has(v)) next[k] = v;
        }
        base.match[stage.id] = next;
      }
    }
  }

  base.validated = mission.stages.map(
    (stage, i) => saved.validated?.[i] === true && evaluateS2Stage(stage, base).ok,
  );

  const firstUnvalidated = base.validated.findIndex((ok) => !ok);
  const maxScreen = firstUnvalidated < 0 ? mission.stages.length : firstUnvalidated;
  if (Number.isInteger(saved.screen)) {
    base.screen = Math.max(-1, Math.min(maxScreen, saved.screen as number));
  }
  if (typeof saved.opened === "boolean") base.opened = saved.opened;
  return base;
}

export function clearS2Validation(state: S2MissionState, index: number): S2MissionState {
  if (index < 0 || index >= state.validated.length) return state;
  const validated = [...state.validated];
  validated[index] = false;
  return { ...state, validated };
}
