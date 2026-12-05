import { shuffleArray } from "@/lib/quizzes/shuffle";
import type { Section3Mission, Section3Stage } from "./schema";

export type DispatchOutcome = {
  result?: number;
  error?: string;
  root?: string;
  steps: string[];
};

export type LegacyTraceEntry = DispatchOutcome & {
  request: string | number;
  x: number;
  y: number;
};

export type S3LegacyAnswer = {
  runs: string[];
  cause: string | null;
  traces: Record<string, LegacyTraceEntry>;
};

export type S3AcceptanceAnswer = {
  predictions: Record<string, string>;
  drafts: Record<string, string>;
  runs: string[];
  results: Record<string, DispatchOutcome>;
};

export type S3MissionState = {
  missionId: string;
  version: string;
  /** -1 intro, 0..n-1 stages, n summary */
  screen: number;
  order: Record<string, string[]>;
  match: Record<string, Record<string, string>>;
  fields: Record<string, Record<string, string>>;
  legacy: Record<string, S3LegacyAnswer>;
  acceptance: Record<string, S3AcceptanceAnswer>;
  validated: boolean[];
  opened: boolean;
};

export type S3Evaluation = {
  ok: boolean;
  messageKey: "success" | "incorrect" | "empty";
  wrongIds: string[];
};

function versionString(mission: Section3Mission): string {
  return String(mission.version);
}

function emptyLegacy(): S3LegacyAnswer {
  return { runs: [], cause: null, traces: {} };
}

function emptyAcceptance(): S3AcceptanceAnswer {
  return { predictions: {}, drafts: {}, runs: [], results: {} };
}

/** Canonicalize numeric predictions; leave error codes unchanged. */
export function normalizePrediction(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return String(n);
  }
  return trimmed;
}

export function dispatch(text: string): DispatchOutcome {
  const steps: string[] = [];
  let data: unknown;
  try {
    data = JSON.parse(text);
    steps.push("parse");
  } catch {
    return { error: "invalid_json", steps: ["parse"] };
  }

  const operations = new Map<string, (x: number, y: number) => number>([
    ["add", (x, y) => x + y],
    ["subtraction", (x, y) => x - y],
    ["multiplication", (x, y) => x * y],
    ["divide", (x, y) => x / y],
  ]);

  if (!data || typeof data !== "object" || Array.isArray(data) || !("root" in data)) {
    steps.push("validate");
    return { error: "invalid_route", steps };
  }

  const root = (data as { root?: unknown }).root;
  if (typeof root !== "string" || !operations.has(root)) {
    steps.push("validate");
    return { error: "invalid_route", steps };
  }

  const x = (data as { x?: unknown }).x;
  const y = (data as { y?: unknown }).y;
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) {
    steps.push("validate");
    return { error: "invalid_operands", steps };
  }

  if (root === "divide" && y === 0) {
    steps.push("validate");
    return { error: "division_by_zero", steps };
  }

  steps.push("validate", "dispatch");
  const result = operations.get(root)!(x, y);
  if (!Number.isFinite(result)) {
    return { error: "invalid_result", root, steps };
  }
  steps.push("result");
  return { result, root, steps };
}

export function legacy(request: string | number, x: number, y: number): LegacyTraceEntry {
  if (typeof request !== "string") {
    return {
      request,
      x,
      y,
      error: "invalid_input",
      steps: ["type check"],
    };
  }
  const root = request.includes("*")
    ? "multiplication"
    : request.includes("+")
      ? "add"
      : request.includes("-")
        ? "subtraction"
        : "divide";
  const outcome = dispatch(JSON.stringify({ root, x, y }));
  return {
    ...outcome,
    request,
    x,
    y,
    root,
    steps: ["literal symbol check", root, ...outcome.steps],
  };
}

export function outcomeLabel(outcome: DispatchOutcome): string {
  if (outcome.error) return outcome.error;
  if (typeof outcome.result === "number") return String(outcome.result);
  return "";
}

function recordsEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = Object.keys(b);
  return (
    Object.keys(a).length === keys.length && keys.every((k) => Object.hasOwn(a, k) && a[k] === b[k])
  );
}

export function initialS3State(mission: Section3Mission): S3MissionState {
  const order: Record<string, string[]> = {};
  const match: Record<string, Record<string, string>> = {};
  const fields: Record<string, Record<string, string>> = {};
  const legacyState: Record<string, S3LegacyAnswer> = {};
  const acceptance: Record<string, S3AcceptanceAnswer> = {};

  for (const stage of mission.stages) {
    if (stage.type === "order") {
      let shuffled = shuffleArray(stage.items.map((i) => i.id));
      if (shuffled.every((id, i) => id === stage.expected[i])) {
        shuffled = [...shuffled.slice(1), shuffled[0]];
      }
      order[stage.id] = shuffled;
    } else if (stage.type === "match") {
      match[stage.id] = {};
    } else if (stage.type === "fields") {
      fields[stage.id] = {};
    } else if (stage.type === "legacyTrace") {
      legacyState[stage.id] = emptyLegacy();
    } else if (stage.type === "acceptance") {
      acceptance[stage.id] = emptyAcceptance();
    }
  }

  return {
    missionId: mission.id,
    version: versionString(mission),
    screen: -1,
    order,
    match,
    fields,
    legacy: legacyState,
    acceptance,
    validated: Array(mission.stages.length).fill(false),
    opened: true,
  };
}

export function evaluateS3Stage(stage: Section3Stage, state: S3MissionState): S3Evaluation {
  if (stage.type === "order") {
    const response = state.order[stage.id] ?? [];
    if (!response.length) return { ok: false, messageKey: "empty", wrongIds: [] };
    const wrongIds = response.filter((id, i) => id !== stage.expected[i]);
    const ok =
      response.length === stage.expected.length &&
      response.every((v, i) => v === stage.expected[i]);
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds };
  }

  if (stage.type === "match") {
    const response = state.match[stage.id] ?? {};
    const keys = Object.keys(stage.expected);
    if (!keys.length || keys.some((k) => !response[k])) {
      return { ok: false, messageKey: "empty", wrongIds: keys.filter((k) => !response[k]) };
    }
    const wrongIds = keys.filter((k) => response[k] !== stage.expected[k]);
    const ok = recordsEqual(response, stage.expected);
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds };
  }

  if (stage.type === "fields") {
    const response = state.fields[stage.id] ?? {};
    const keys = Object.keys(stage.expected);
    if (!keys.length || keys.some((k) => !response[k])) {
      return { ok: false, messageKey: "empty", wrongIds: keys.filter((k) => !response[k]) };
    }
    const wrongIds = keys.filter((k) => response[k] !== stage.expected[k]);
    const ok = recordsEqual(response, stage.expected);
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds };
  }

  if (stage.type === "legacyTrace") {
    const answer = state.legacy[stage.id] ?? emptyLegacy();
    const missingRuns = stage.cases.filter((c) => !answer.runs.includes(c.id)).map((c) => c.id);
    if (missingRuns.length || !answer.cause) {
      return { ok: false, messageKey: "empty", wrongIds: missingRuns };
    }
    const ok = answer.cause === stage.expected && missingRuns.length === 0;
    return {
      ok,
      messageKey: ok ? "success" : "incorrect",
      wrongIds: ok ? [] : ["cause"],
    };
  }

  // acceptance
  const answer = state.acceptance[stage.id] ?? emptyAcceptance();
  const wrongIds: string[] = [];
  let empty = false;
  for (const c of stage.cases) {
    if (!answer.runs.includes(c.id) || answer.predictions[c.id] == null) {
      empty = true;
      wrongIds.push(c.id);
      continue;
    }
    if (normalizePrediction(answer.predictions[c.id]) !== c.expected) {
      wrongIds.push(c.id);
    }
  }
  if (empty) return { ok: false, messageKey: "empty", wrongIds };
  const ok = wrongIds.length === 0;
  return { ok, messageKey: ok ? "success" : "incorrect", wrongIds };
}

export function isS3Complete(mission: Section3Mission, state: S3MissionState): boolean {
  return mission.stages.every((stage, i) => {
    if (!state.validated[i]) return false;
    return evaluateS3Stage(stage, state).ok;
  });
}

export function restoreS3State(mission: Section3Mission, value: unknown): S3MissionState {
  const base = initialS3State(mission);
  if (!value || typeof value !== "object") return base;
  const saved = value as Partial<S3MissionState>;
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
    } else if (stage.type === "fields") {
      const fields = saved.fields?.[stage.id];
      const fieldIds = new Set(stage.fields.map((f) => f.id));
      if (fields && typeof fields === "object" && !Array.isArray(fields)) {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(fields)) {
          if (!fieldIds.has(k) || typeof v !== "string") continue;
          const field = stage.fields.find((f) => f.id === k);
          if (field?.options.some((o) => o.id === v)) next[k] = v;
        }
        base.fields[stage.id] = next;
      }
    } else if (stage.type === "legacyTrace") {
      const savedLegacy = saved.legacy?.[stage.id];
      const caseIds = new Set(stage.cases.map((c) => c.id));
      const optionIds = new Set(stage.options.map((o) => o.id));
      if (savedLegacy && typeof savedLegacy === "object") {
        const runs = Array.isArray(savedLegacy.runs)
          ? [...new Set(savedLegacy.runs.filter((id) => caseIds.has(id)))]
          : [];
        const cause =
          typeof savedLegacy.cause === "string" && optionIds.has(savedLegacy.cause)
            ? savedLegacy.cause
            : null;
        const traces: Record<string, LegacyTraceEntry> = {};
        for (const c of stage.cases) {
          if (!runs.includes(c.id)) continue;
          traces[c.id] = legacy(c.request, c.x, c.y);
        }
        base.legacy[stage.id] = { runs, cause, traces };
      }
    } else if (stage.type === "acceptance") {
      const acceptance = saved.acceptance?.[stage.id];
      const caseIds = new Set(stage.cases.map((c) => c.id));
      if (acceptance && typeof acceptance === "object") {
        const predictions: Record<string, string> = {};
        const drafts: Record<string, string> = {};
        const results: Record<string, DispatchOutcome> = {};
        if (acceptance.predictions && typeof acceptance.predictions === "object") {
          for (const [k, v] of Object.entries(acceptance.predictions)) {
            if (caseIds.has(k) && typeof v === "string") predictions[k] = normalizePrediction(v);
          }
        }
        if (acceptance.drafts && typeof acceptance.drafts === "object") {
          for (const [k, v] of Object.entries(acceptance.drafts)) {
            if (caseIds.has(k) && typeof v === "string") drafts[k] = v;
          }
        }
        const runs = Array.isArray(acceptance.runs)
          ? [...new Set(acceptance.runs.filter((id) => caseIds.has(id)))]
          : [];
        for (const c of stage.cases) {
          if (!runs.includes(c.id)) continue;
          results[c.id] = dispatch(c.response);
          // Keep only successful prediction history for completion checks.
          if (predictions[c.id] !== c.expected) {
            delete predictions[c.id];
            // still keep run result visible
          }
        }
        base.acceptance[stage.id] = { predictions, drafts, runs, results };
      }
    }
  }

  base.validated = mission.stages.map(
    (stage, i) => saved.validated?.[i] === true && evaluateS3Stage(stage, base).ok,
  );

  const firstUnvalidated = base.validated.findIndex((ok) => !ok);
  const maxScreen = firstUnvalidated < 0 ? mission.stages.length : firstUnvalidated;
  if (Number.isInteger(saved.screen)) {
    base.screen = Math.max(-1, Math.min(maxScreen, saved.screen as number));
  }
  if (typeof saved.opened === "boolean") base.opened = saved.opened;
  return base;
}

export function clearS3Validation(state: S3MissionState, index: number): S3MissionState {
  if (index < 0 || index >= state.validated.length) return state;
  const validated = [...state.validated];
  validated[index] = false;
  return { ...state, validated };
}

export function runLegacyCase(
  stage: Extract<Section3Stage, { type: "legacyTrace" }>,
  state: S3MissionState,
  caseId: string,
): S3MissionState {
  const c = stage.cases.find((item) => item.id === caseId);
  if (!c) return state;
  const current = state.legacy[stage.id] ?? emptyLegacy();
  const trace = legacy(c.request, c.x, c.y);
  const runs = current.runs.includes(caseId) ? current.runs : [...current.runs, caseId];
  return {
    ...state,
    legacy: {
      ...state.legacy,
      [stage.id]: {
        ...current,
        runs,
        traces: { ...current.traces, [caseId]: trace },
      },
    },
  };
}

export function runAcceptanceCase(
  stage: Extract<Section3Stage, { type: "acceptance" }>,
  state: S3MissionState,
  caseId: string,
): { state: S3MissionState; ok: boolean } {
  const c = stage.cases.find((item) => item.id === caseId);
  if (!c) return { state, ok: false };
  const current = state.acceptance[stage.id] ?? emptyAcceptance();
  const draft = current.drafts[caseId] ?? current.predictions[caseId] ?? "";
  const prediction = normalizePrediction(draft);
  if (!prediction) return { state, ok: false };

  const outcome = dispatch(c.response);
  const runs = current.runs.includes(caseId) ? current.runs : [...current.runs, caseId];
  const predictions = { ...current.predictions };
  const ok = prediction === c.expected;
  if (ok) predictions[caseId] = prediction;
  else delete predictions[caseId];

  return {
    ok,
    state: {
      ...state,
      acceptance: {
        ...state.acceptance,
        [stage.id]: {
          ...current,
          drafts: { ...current.drafts, [caseId]: draft },
          predictions,
          runs,
          results: { ...current.results, [caseId]: outcome },
        },
      },
    },
  };
}
