import { shuffleArray } from "@/lib/quizzes/shuffle";
import type { Section6Case, Section6Mission, Section6Stage } from "./schema";

export type SimulateStatus = "none" | "recorded" | "invalid" | "denied" | "duplicate";

export type SimulateCall = {
  id: string;
  name: string;
  arguments: string;
} | null;

export type LogEntry = {
  id: string;
  name: string;
  args: Record<string, string>;
};

export type SimulateResult = {
  status: SimulateStatus;
  log: LogEntry[];
};

export type S6CaseProgress = {
  prediction: string | null;
  result: SimulateStatus | null;
  completed: boolean;
  /** duplicate case only */
  phase: "first" | "replay";
  firstRecorded: boolean;
  localLog: LogEntry[];
};

export type S6MissionState = {
  missionId: string;
  version: string;
  screen: number;
  select: Record<string, string[]>;
  order: Record<string, string[]>;
  cases: Record<string, Record<string, S6CaseProgress>>;
  validated: boolean[];
  opened: boolean;
};

export type S6Evaluation = {
  ok: boolean;
  messageKey: "success" | "incorrect" | "empty";
  wrongIds: string[];
};

function versionString(mission: Section6Mission): string {
  return String(mission.version);
}

function emptyCaseProgress(): S6CaseProgress {
  return {
    prediction: null,
    result: null,
    completed: false,
    phase: "first",
    firstRecorded: false,
    localLog: [],
  };
}

export function checkStage(stage: Section6Stage, selected: string[]): boolean {
  if (!Array.isArray(selected) || stage.kind === "cases") return false;
  if (stage.kind === "order") {
    return (
      selected.length === stage.expected.length &&
      selected.every((v, i) => v === stage.expected[i])
    );
  }
  return (
    selected.length === stage.expected.length &&
    new Set(selected).size === selected.length &&
    stage.expected.every((x) => selected.includes(x))
  );
}

export function simulate(
  call: SimulateCall,
  consent: boolean,
  log: LogEntry[],
): SimulateResult {
  if (!call) return { status: "none", log };
  if (!["record_user_details", "record_unknown_question"].includes(call.name)) {
    return { status: "denied", log };
  }
  if (typeof call.id !== "string" || !call.id) return { status: "invalid", log };

  let args: unknown;
  try {
    args = JSON.parse(call.arguments);
  } catch {
    return { status: "invalid", log };
  }
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return { status: "invalid", log };
  }

  const lead = call.name === "record_user_details";
  const allowed = lead ? ["email", "name", "notes"] : ["question"];
  const entries = Object.entries(args as Record<string, unknown>);
  if (
    entries.some(([k]) => !allowed.includes(k)) ||
    entries.some(([, v]) => typeof v !== "string" || v.length > 500)
  ) {
    return { status: "invalid", log };
  }

  const typed = args as Record<string, string>;
  if (lead && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed.email || "")) {
    return { status: "invalid", log };
  }
  if (!lead && !typed.question?.trim()) return { status: "invalid", log };
  if (lead && consent !== true) return { status: "denied", log };
  if (log.some((x) => x.id === call.id)) return { status: "duplicate", log };

  return {
    status: "recorded",
    log: [...log, { id: call.id, name: call.name, args: typed }],
  };
}

export function initialS6State(mission: Section6Mission): S6MissionState {
  const select: Record<string, string[]> = {};
  const order: Record<string, string[]> = {};
  const cases: Record<string, Record<string, S6CaseProgress>> = {};

  for (const stage of mission.stages) {
    if (stage.kind === "select-many") {
      select[stage.id] = [];
    } else if (stage.kind === "order") {
      let shuffled = shuffleArray(stage.items.map((i) => i.id));
      if (shuffled.every((id, i) => id === stage.expected[i])) {
        shuffled = [...shuffled.slice(1), shuffled[0]];
      }
      order[stage.id] = shuffled;
    } else if (stage.kind === "cases") {
      const map: Record<string, S6CaseProgress> = {};
      for (const c of mission.cases.filter((item) => item.stage === stage.id)) {
        map[c.id] = emptyCaseProgress();
      }
      cases[stage.id] = map;
    }
  }

  return {
    missionId: mission.id,
    version: versionString(mission),
    screen: -1,
    select,
    order,
    cases,
    validated: Array(mission.stages.length).fill(false),
    opened: true,
  };
}

function casesForStage(mission: Section6Mission, stageId: string): Section6Case[] {
  return mission.cases.filter((c) => c.stage === stageId);
}

export function evaluateS6Stage(
  mission: Section6Mission,
  stage: Section6Stage,
  state: S6MissionState,
): S6Evaluation {
  if (stage.kind === "select-many") {
    const selected = state.select[stage.id] ?? [];
    if (!selected.length) return { ok: false, messageKey: "empty", wrongIds: [] };
    const ok = checkStage(stage, selected);
    const wrongIds = [
      ...selected.filter((id) => !stage.expected.includes(id)),
      ...stage.expected.filter((id) => !selected.includes(id)),
    ];
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds };
  }

  if (stage.kind === "order") {
    const selected = state.order[stage.id] ?? [];
    if (!selected.length) return { ok: false, messageKey: "empty", wrongIds: [] };
    const ok = checkStage(stage, selected);
    const wrongIds = selected.filter((id, i) => id !== stage.expected[i]);
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds };
  }

  const required = casesForStage(mission, stage.id);
  const progress = state.cases[stage.id] ?? {};
  const incomplete = required.filter((c) => !progress[c.id]?.completed).map((c) => c.id);
  if (incomplete.length) return { ok: false, messageKey: "empty", wrongIds: incomplete };
  return { ok: true, messageKey: "success", wrongIds: [] };
}

export function isS6Complete(mission: Section6Mission, state: S6MissionState): boolean {
  return mission.stages.every(
    (stage, i) => state.validated[i] && evaluateS6Stage(mission, stage, state).ok,
  );
}

export function clearS6Validation(state: S6MissionState, index: number): S6MissionState {
  if (index < 0 || index >= state.validated.length) return state;
  const validated = [...state.validated];
  validated[index] = false;
  return { ...state, validated };
}

export function runCaseSimulation(
  missionCase: Section6Case,
  state: S6MissionState,
  prediction: string,
): { state: S6MissionState; result: SimulateResult; matched: boolean } {
  const stageId = missionCase.stage;
  const current = state.cases[stageId]?.[missionCase.id] ?? emptyCaseProgress();
  const isDuplicate = missionCase.id === "duplicate";

  if (isDuplicate && current.phase === "replay") {
    const result = simulate(missionCase.call, missionCase.consent, current.localLog);
    const matched = prediction === "duplicate" && result.status === "duplicate";
    const nextCase: S6CaseProgress = {
      ...current,
      prediction,
      result: result.status,
      completed: matched,
      localLog: result.log,
    };
    return {
      matched,
      result,
      state: {
        ...state,
        cases: {
          ...state.cases,
          [stageId]: { ...state.cases[stageId], [missionCase.id]: nextCase },
        },
      },
    };
  }

  const result = simulate(missionCase.call, missionCase.consent, []);
  if (isDuplicate) {
    const firstMatched = prediction === result.status && result.status === "recorded";
    const nextCase: S6CaseProgress = {
      prediction,
      result: result.status,
      completed: false,
      phase: firstMatched ? "replay" : "first",
      firstRecorded: firstMatched,
      localLog: result.log,
    };
    return {
      matched: false,
      result,
      state: {
        ...state,
        cases: {
          ...state.cases,
          [stageId]: { ...state.cases[stageId], [missionCase.id]: nextCase },
        },
      },
    };
  }

  const matched = prediction === result.status && result.status === missionCase.expected;
  const nextCase: S6CaseProgress = {
    ...current,
    prediction,
    result: result.status,
    completed: matched,
    phase: "first",
    firstRecorded: false,
    localLog: result.log,
  };
  return {
    matched,
    result,
    state: {
      ...state,
      cases: {
        ...state.cases,
        [stageId]: { ...state.cases[stageId], [missionCase.id]: nextCase },
      },
    },
  };
}

export function restoreS6State(mission: Section6Mission, value: unknown): S6MissionState {
  const base = initialS6State(mission);
  if (!value || typeof value !== "object") return base;
  const saved = value as Partial<S6MissionState>;
  if (saved.missionId !== mission.id || saved.version !== versionString(mission)) return base;

  for (const stage of mission.stages) {
    if (stage.kind === "select-many") {
      const selected = saved.select?.[stage.id];
      const ids = new Set(stage.items.map((i) => i.id));
      if (Array.isArray(selected)) {
        base.select[stage.id] = [...new Set(selected.filter((id) => ids.has(id)))];
      }
    } else if (stage.kind === "order") {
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
    } else if (stage.kind === "cases") {
      const savedCases = saved.cases?.[stage.id];
      if (savedCases && typeof savedCases === "object") {
        for (const c of casesForStage(mission, stage.id)) {
          const entry = savedCases[c.id];
          if (!entry || typeof entry !== "object") continue;
          const progress = emptyCaseProgress();
          if (typeof entry.prediction === "string") progress.prediction = entry.prediction;
          if (typeof entry.result === "string") progress.result = entry.result as SimulateStatus;
          progress.completed = entry.completed === true;
          if (c.id === "duplicate") {
            progress.phase = entry.phase === "replay" ? "replay" : "first";
            progress.firstRecorded = entry.firstRecorded === true;
            if (Array.isArray(entry.localLog)) {
              progress.localLog = entry.localLog.filter(
                (row) => row && typeof row === "object" && typeof row.id === "string",
              ) as LogEntry[];
            }
            progress.completed =
              progress.completed &&
              progress.firstRecorded &&
              progress.phase === "replay" &&
              progress.result === "duplicate" &&
              simulate(c.call, c.consent, progress.localLog).status === "duplicate";
          } else if (progress.completed) {
            const check = simulate(c.call, c.consent, []);
            progress.completed = check.status === c.expected;
            progress.result = check.status;
          }
          base.cases[stage.id][c.id] = progress;
        }
      }
    }
  }

  base.validated = mission.stages.map(
    (stage, i) => saved.validated?.[i] === true && evaluateS6Stage(mission, stage, base).ok,
  );
  const firstUnvalidated = base.validated.findIndex((ok) => !ok);
  const maxScreen = firstUnvalidated < 0 ? mission.stages.length : firstUnvalidated;
  if (Number.isInteger(saved.screen)) {
    base.screen = Math.max(-1, Math.min(maxScreen, saved.screen as number));
  }
  if (typeof saved.opened === "boolean") base.opened = saved.opened;
  return base;
}
