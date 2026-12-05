import { shuffleArray } from "@/lib/quizzes/shuffle";
import type { Section4Mission, Section4Stage } from "./schema";

export type ScheduleBar = { id: string; start: number; end: number };
export type ScheduleResult = { bars: ScheduleBar[]; seconds: number };

export type ReviewResult = {
  status: "approved" | "needs_review" | "not_approved";
  revisions: number;
};

export type FixtureResult = {
  status: "approved" | "rejected" | "incomplete" | "needs_review";
  workers: number;
};

export type S4ParallelAnswer = {
  mode: string | null;
  ran: boolean;
  bars: ScheduleBar[];
  seconds: number;
};

export type S4OrchestrateAnswer = {
  assignments: Record<string, string>;
  completed: string[];
  synthesized: boolean;
};

export type S4ReviewAnswer = {
  actions: string[];
  status: ReviewResult["status"];
  revisions: number;
};

export type S4DeliveryCase = {
  observed: string | null;
  workers: number | null;
  verified: boolean;
};

export type S4MissionState = {
  missionId: string;
  version: string;
  screen: number;
  scope: Record<string, string[]>;
  routing: Record<string, Record<string, string>>;
  chain: Record<string, string[]>;
  parallel: Record<string, S4ParallelAnswer>;
  orchestrate: Record<string, S4OrchestrateAnswer>;
  review: Record<string, S4ReviewAnswer>;
  iface: Record<string, Record<string, string>>;
  delivery: Record<string, Record<string, S4DeliveryCase>>;
  validated: boolean[];
  opened: boolean;
};

export type S4Evaluation = {
  ok: boolean;
  messageKey: "success" | "incorrect" | "empty";
  wrongIds: string[];
};

function versionString(mission: Section4Mission): string {
  return String(mission.version);
}

function sameOrder(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function sameSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].sort();
  const right = [...b].sort();
  return left.every((v, i) => v === right[i]);
}

export function schedule(
  tasks: Array<{ id: string; seconds: number }>,
  mode: string,
): ScheduleResult {
  let cursor = 0;
  const bars = tasks.map((t) => {
    const start = mode === "concurrent" ? 0 : cursor;
    cursor += t.seconds;
    return { id: t.id, start, end: start + t.seconds };
  });
  return { bars, seconds: Math.max(0, ...bars.map((t) => t.end)) };
}

export function review(actions: string[]): ReviewResult {
  let revisions = 0;
  for (const action of actions) {
    if (revisions >= 2) return { status: "needs_review", revisions };
    if (action === "repair") return { status: "approved", revisions: revisions + 1 };
    if (action === "amplify") revisions += 1;
  }
  return { status: revisions >= 2 ? "needs_review" : "not_approved", revisions };
}

export function runFixture(id: string): FixtureResult {
  switch (id) {
    case "normal":
      return { status: "approved", workers: 3 };
    case "unrelated":
      return { status: "rejected", workers: 0 };
    case "missing":
      return { status: "incomplete", workers: 2 };
    case "limit":
      return { status: "needs_review", workers: 3 };
    default:
      throw new Error(`unknown fixture: ${id}`);
  }
}

export function initialS4State(mission: Section4Mission): S4MissionState {
  const scope: Record<string, string[]> = {};
  const routing: Record<string, Record<string, string>> = {};
  const chain: Record<string, string[]> = {};
  const parallel: Record<string, S4ParallelAnswer> = {};
  const orchestrate: Record<string, S4OrchestrateAnswer> = {};
  const reviewState: Record<string, S4ReviewAnswer> = {};
  const iface: Record<string, Record<string, string>> = {};
  const delivery: Record<string, Record<string, S4DeliveryCase>> = {};

  for (const stage of mission.stages) {
    if (stage.interaction === "scope-builder") {
      scope[stage.id] = [];
    } else if (stage.interaction === "route-matching") {
      routing[stage.id] = {};
    } else if (stage.interaction === "sequence-builder") {
      let shuffled = shuffleArray(stage.cards.map((c) => c.id));
      if (shuffled.every((id, i) => id === stage.expected[i])) {
        shuffled = [...shuffled.slice(1), shuffled[0]];
      }
      chain[stage.id] = shuffled;
    } else if (stage.interaction === "timeline-simulator") {
      parallel[stage.id] = { mode: null, ran: false, bars: [], seconds: 0 };
    } else if (stage.interaction === "worker-assignment") {
      orchestrate[stage.id] = { assignments: {}, completed: [], synthesized: false };
    } else if (stage.interaction === "review-loop") {
      reviewState[stage.id] = { actions: [], status: "not_approved", revisions: 0 };
    } else if (stage.interaction === "interface-builder") {
      iface[stage.id] = {};
    } else if (stage.interaction === "acceptance-lab") {
      delivery[stage.id] = Object.fromEntries(
        stage.cases.map((c) => [c.id, { observed: null, workers: null, verified: false }]),
      );
    }
  }

  return {
    missionId: mission.id,
    version: versionString(mission),
    screen: -1,
    scope,
    routing,
    chain,
    parallel,
    orchestrate,
    review: reviewState,
    iface,
    delivery,
    validated: Array(mission.stages.length).fill(false),
    opened: true,
  };
}

export function evaluateS4Stage(stage: Section4Stage, state: S4MissionState): S4Evaluation {
  if (stage.interaction === "scope-builder") {
    const selected = state.scope[stage.id] ?? [];
    if (!selected.length) return { ok: false, messageKey: "empty", wrongIds: [] };
    const ok = sameSet(selected, stage.expected);
    const wrongIds = selected.filter((id) => !stage.expected.includes(id));
    const missing = stage.expected.filter((id) => !selected.includes(id));
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds: [...wrongIds, ...missing] };
  }

  if (stage.interaction === "route-matching") {
    const answer = state.routing[stage.id] ?? {};
    const missing = stage.cases.filter((c) => !answer[c.id]).map((c) => c.id);
    if (missing.length) return { ok: false, messageKey: "empty", wrongIds: missing };
    const wrongIds = stage.cases.filter((c) => answer[c.id] !== c.expected).map((c) => c.id);
    return {
      ok: wrongIds.length === 0,
      messageKey: wrongIds.length === 0 ? "success" : "incorrect",
      wrongIds,
    };
  }

  if (stage.interaction === "sequence-builder") {
    const order = state.chain[stage.id] ?? [];
    if (!order.length) return { ok: false, messageKey: "empty", wrongIds: [] };
    const wrongIds = order.filter((id, i) => id !== stage.expected[i]);
    const ok = sameOrder(order, stage.expected);
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds };
  }

  if (stage.interaction === "timeline-simulator") {
    const answer = state.parallel[stage.id];
    if (!answer?.mode || !answer.ran) return { ok: false, messageKey: "empty", wrongIds: [] };
    const ok = answer.mode === stage.expected && answer.ran;
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds: ok ? [] : ["mode"] };
  }

  if (stage.interaction === "worker-assignment") {
    const answer = state.orchestrate[stage.id];
    if (!answer) return { ok: false, messageKey: "empty", wrongIds: [] };
    const missingAssign = stage.cases.filter((c) => !answer.assignments[c.id]).map((c) => c.id);
    if (missingAssign.length || !answer.synthesized) {
      return {
        ok: false,
        messageKey: "empty",
        wrongIds: [...missingAssign, ...(answer.synthesized ? [] : ["synthesize"])],
      };
    }
    const wrongAssign = stage.cases
      .filter((c) => answer.assignments[c.id] !== c.expected)
      .map((c) => c.id);
    const missingDone = stage.cases.filter((c) => !answer.completed.includes(c.id)).map((c) => c.id);
    const ok = wrongAssign.length === 0 && missingDone.length === 0 && answer.synthesized;
    return {
      ok,
      messageKey: ok ? "success" : "incorrect",
      wrongIds: [...wrongAssign, ...missingDone],
    };
  }

  if (stage.interaction === "review-loop") {
    const answer = state.review[stage.id];
    if (!answer?.actions.length) return { ok: false, messageKey: "empty", wrongIds: [] };
    const ok = answer.status === "approved";
    return {
      ok,
      messageKey: ok ? "success" : "incorrect",
      wrongIds: ok ? [] : ["review"],
    };
  }

  if (stage.interaction === "interface-builder") {
    const answer = state.iface[stage.id] ?? {};
    const missing = stage.cases.filter((c) => !answer[c.id]).map((c) => c.id);
    if (missing.length) return { ok: false, messageKey: "empty", wrongIds: missing };
    const wrongIds = stage.cases.filter((c) => answer[c.id] !== c.expected).map((c) => c.id);
    return {
      ok: wrongIds.length === 0,
      messageKey: wrongIds.length === 0 ? "success" : "incorrect",
      wrongIds,
    };
  }

  // acceptance-lab
  const answer = state.delivery[stage.id] ?? {};
  const missing = stage.cases
    .filter((c) => !answer[c.id]?.observed || !answer[c.id]?.verified)
    .map((c) => c.id);
  if (missing.length) return { ok: false, messageKey: "empty", wrongIds: missing };
  const wrongIds = stage.cases
    .filter((c) => answer[c.id]?.observed !== c.expected || !answer[c.id]?.verified)
    .map((c) => c.id);
  return {
    ok: wrongIds.length === 0,
    messageKey: wrongIds.length === 0 ? "success" : "incorrect",
    wrongIds,
  };
}

export function isS4Complete(mission: Section4Mission, state: S4MissionState): boolean {
  return mission.stages.every((stage, i) => state.validated[i] && evaluateS4Stage(stage, state).ok);
}

export function clearS4Validation(state: S4MissionState, index: number): S4MissionState {
  if (index < 0 || index >= state.validated.length) return state;
  const validated = [...state.validated];
  validated[index] = false;
  return { ...state, validated };
}

export function applyReviewAction(
  stage: Extract<Section4Stage, { interaction: "review-loop" }>,
  state: S4MissionState,
  action: string,
): S4MissionState {
  const current = state.review[stage.id] ?? {
    actions: [],
    status: "not_approved" as const,
    revisions: 0,
  };
  if (current.status === "approved" || current.status === "needs_review") return state;
  const actions = [...current.actions, action];
  const result = review(actions);
  return {
    ...state,
    review: {
      ...state.review,
      [stage.id]: { actions, status: result.status, revisions: result.revisions },
    },
  };
}

export function runParallelSimulation(
  stage: Extract<Section4Stage, { interaction: "timeline-simulator" }>,
  state: S4MissionState,
): S4MissionState {
  const current = state.parallel[stage.id];
  if (!current?.mode) return state;
  const result = schedule(stage.tasks, current.mode === "blocking" ? "sequential" : current.mode);
  return {
    ...state,
    parallel: {
      ...state.parallel,
      [stage.id]: { ...current, ran: true, bars: result.bars, seconds: result.seconds },
    },
  };
}

export function runDeliveryFixture(
  stage: Extract<Section4Stage, { interaction: "acceptance-lab" }>,
  state: S4MissionState,
  caseId: string,
): S4MissionState {
  if (!stage.cases.some((c) => c.id === caseId)) return state;
  const outcome = runFixture(caseId);
  const current = state.delivery[stage.id] ?? {};
  return {
    ...state,
    delivery: {
      ...state.delivery,
      [stage.id]: {
        ...current,
        [caseId]: {
          observed: outcome.status,
          workers: outcome.workers,
          verified: false,
        },
      },
    },
  };
}

export function restoreS4State(mission: Section4Mission, value: unknown): S4MissionState {
  const base = initialS4State(mission);
  if (!value || typeof value !== "object") return base;
  const saved = value as Partial<S4MissionState>;
  if (saved.missionId !== mission.id || saved.version !== versionString(mission)) return base;

  for (const stage of mission.stages) {
    if (stage.interaction === "scope-builder") {
      const selected = saved.scope?.[stage.id];
      const ids = new Set(stage.options.map((o) => o.id));
      if (Array.isArray(selected)) {
        base.scope[stage.id] = [...new Set(selected.filter((id) => ids.has(id)))];
      }
    } else if (stage.interaction === "route-matching") {
      const map = saved.routing?.[stage.id];
      const caseIds = new Set(stage.cases.map((c) => c.id));
      const routeIds = new Set(stage.routes.map((r) => r.id));
      if (map && typeof map === "object") {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(map)) {
          if (caseIds.has(k) && typeof v === "string" && routeIds.has(v)) next[k] = v;
        }
        base.routing[stage.id] = next;
      }
    } else if (stage.interaction === "sequence-builder") {
      const order = saved.chain?.[stage.id];
      const ids = stage.cards.map((c) => c.id);
      if (
        Array.isArray(order) &&
        order.length === ids.length &&
        new Set(order).size === ids.length &&
        order.every((id) => ids.includes(id))
      ) {
        base.chain[stage.id] = [...order];
      }
    } else if (stage.interaction === "timeline-simulator") {
      const answer = saved.parallel?.[stage.id];
      const modeIds = new Set(stage.options.map((o) => o.id));
      if (answer && typeof answer === "object") {
        const mode = typeof answer.mode === "string" && modeIds.has(answer.mode) ? answer.mode : null;
        if (mode && answer.ran) {
          const result = schedule(stage.tasks, mode === "blocking" ? "sequential" : mode);
          base.parallel[stage.id] = {
            mode,
            ran: true,
            bars: result.bars,
            seconds: result.seconds,
          };
        } else {
          base.parallel[stage.id] = { mode, ran: false, bars: [], seconds: 0 };
        }
      }
    } else if (stage.interaction === "worker-assignment") {
      const answer = saved.orchestrate?.[stage.id];
      const caseIds = new Set(stage.cases.map((c) => c.id));
      const workerIds = new Set(stage.workers.map((w) => w.id));
      if (answer && typeof answer === "object") {
        const assignments: Record<string, string> = {};
        if (answer.assignments && typeof answer.assignments === "object") {
          for (const [k, v] of Object.entries(answer.assignments)) {
            if (caseIds.has(k) && typeof v === "string" && workerIds.has(v)) assignments[k] = v;
          }
        }
        const completed = Array.isArray(answer.completed)
          ? [...new Set(answer.completed.filter((id) => caseIds.has(id) && assignments[id]))]
          : [];
        const synthesized =
          answer.synthesized === true &&
          stage.cases.every((c) => completed.includes(c.id)) &&
          stage.cases.every((c) => assignments[c.id] === c.expected);
        base.orchestrate[stage.id] = { assignments, completed, synthesized };
      }
    } else if (stage.interaction === "review-loop") {
      const answer = saved.review?.[stage.id];
      const optionIds = new Set(stage.options.map((o) => o.id));
      if (answer && typeof answer === "object" && Array.isArray(answer.actions)) {
        const actions = answer.actions.filter((a) => typeof a === "string" && optionIds.has(a));
        const result = review(actions);
        base.review[stage.id] = {
          actions,
          status: result.status,
          revisions: result.revisions,
        };
      }
    } else if (stage.interaction === "interface-builder") {
      const map = saved.iface?.[stage.id];
      const caseIds = new Set(stage.cases.map((c) => c.id));
      const choiceIds = new Set(stage.choices.map((c) => c.id));
      if (map && typeof map === "object") {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(map)) {
          if (caseIds.has(k) && typeof v === "string" && choiceIds.has(v)) next[k] = v;
        }
        base.iface[stage.id] = next;
      }
    } else if (stage.interaction === "acceptance-lab") {
      const map = saved.delivery?.[stage.id];
      const caseIds = new Set(stage.cases.map((c) => c.id));
      if (map && typeof map === "object") {
        const next: Record<string, S4DeliveryCase> = { ...base.delivery[stage.id] };
        for (const c of stage.cases) {
          const entry = map[c.id];
          if (!entry || typeof entry !== "object") continue;
          if (typeof entry.observed === "string") {
            const expected = runFixture(c.id);
            next[c.id] = {
              observed: entry.observed === expected.status ? expected.status : entry.observed,
              workers: entry.observed === expected.status ? expected.workers : null,
              verified: entry.verified === true && entry.observed === c.expected,
            };
          }
        }
        base.delivery[stage.id] = next;
        void caseIds;
      }
    }
  }

  base.validated = mission.stages.map(
    (stage, i) => saved.validated?.[i] === true && evaluateS4Stage(stage, base).ok,
  );
  const firstUnvalidated = base.validated.findIndex((ok) => !ok);
  const maxScreen = firstUnvalidated < 0 ? mission.stages.length : firstUnvalidated;
  if (Number.isInteger(saved.screen)) {
    base.screen = Math.max(-1, Math.min(maxScreen, saved.screen as number));
  }
  if (typeof saved.opened === "boolean") base.opened = saved.opened;
  return base;
}
