import type { MissionPack } from "./schema";

export type MissionState = {
  missionId: string;
  version: string;
  /** -1 = intro, 0..n-1 = steps, n = summary */
  screen: number;
  routes: Record<string, string>;
  m: number;
  k: number;
  order: string[];
  promptCards: string[];
  modelId: string;
  temperature: number;
  samples: number;
  lastToken: string;
  validated: boolean[];
  /** UI-only: whether the collapsible card is expanded */
  opened?: boolean;
};

export type StepEvaluation = {
  ok: boolean;
  code: "passed" | "needs_revision" | "unknown_step";
  messages: string[];
};

function msg(template: string, vars: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? `{${key}}`));
}

function stepById<T extends MissionPack["steps"][number]["id"]>(
  mission: MissionPack,
  id: T,
): Extract<MissionPack["steps"][number], { id: T }> {
  const found = mission.steps.find((s) => s.id === id);
  if (!found || found.id !== id) {
    throw new Error(`Mission step "${id}" missing`);
  }
  return found as Extract<MissionPack["steps"][number], { id: T }>;
}

export function initialState(mission: MissionPack): MissionState {
  const fit = stepById(mission, "fit");
  const generation = stepById(mission, "generation");
  return {
    missionId: mission.id,
    version: mission.version,
    screen: -1,
    routes: {},
    m: fit.parameterM.initial,
    k: fit.parameterK.initial,
    order: [...generation.initialOrder],
    promptCards: [],
    modelId: "",
    temperature: generation.samplingDemo.temperature.initial,
    samples: 0,
    lastToken: "",
    validated: Array(mission.steps.length).fill(false),
    opened: false,
  };
}

export function fitMetrics(mission: MissionPack, state: Pick<MissionState, "m" | "k">) {
  const cfg = stepById(mission, "fit");
  if (
    !Number.isFinite(state.m) ||
    !Number.isFinite(state.k) ||
    state.m < cfg.parameterM.min ||
    state.m > cfg.parameterM.max ||
    state.k < cfg.parameterK.min ||
    state.k > cfg.parameterK.max
  ) {
    return null;
  }
  const rows = cfg.dataset.map((p) => {
    const predicted = state.m + state.k * p.area;
    return { ...p, predicted, error: Math.abs(predicted - p.price) };
  });
  return {
    rows,
    mae: rows.reduce((sum, r) => sum + r.error, 0) / rows.length,
    newPrediction: state.m + state.k * cfg.newArea,
  };
}

export function modelMetrics(mission: MissionPack, modelId: string) {
  const cfg = stepById(mission, "model");
  const model = cfg.models.find((m) => m.id === modelId);
  if (!model) return null;
  const req = cfg.requirements;
  const requiredContext = req.inputTokens + req.outputTokens;
  const cost =
    (req.inputTokens * model.inputUsdPerMillion + req.outputTokens * model.outputUsdPerMillion) / 1e6;
  return {
    model,
    requiredContext,
    cost,
    imagesOk: !req.needsImages || model.supportsImages,
    contextOk: model.contextTokens >= requiredContext,
    budgetOk: cost <= req.budgetUsdPerRequest + 1e-10,
  };
}

export function promptText(mission: MissionPack, state: Pick<MissionState, "promptCards">) {
  const cfg = stepById(mission, "prompt");
  return cfg.cards
    .filter((c) => state.promptCards.includes(c.id))
    .map((c) => c.text)
    .join("\n");
}

export function tokenProbabilities(mission: MissionPack, temperature: number) {
  const cfg = stepById(mission, "generation").samplingDemo;
  const t = Number.isFinite(temperature)
    ? Math.min(cfg.temperature.max, Math.max(cfg.temperature.min, temperature))
    : cfg.temperature.initial;
  const max = Math.max(...cfg.logits);
  const values = cfg.logits.map((l) => Math.exp((l - max) / t));
  const total = values.reduce((a, b) => a + b, 0);
  return values.map((v) => v / total);
}

export function sampleToken(mission: MissionPack, state: Pick<MissionState, "temperature" | "samples">) {
  const cfg = stepById(mission, "generation").samplingDemo;
  const probabilities = tokenProbabilities(mission, state.temperature);
  const sampleNumber = Number.isSafeInteger(state.samples) && state.samples >= 0 ? state.samples : 0;
  let draw = cfg.draws[sampleNumber % cfg.draws.length];
  let index = probabilities.length - 1;
  for (let i = 0; i < probabilities.length; i++) {
    draw -= probabilities[i];
    if (draw < 0) {
      index = i;
      break;
    }
  }
  return { token: cfg.tokens[index], probabilities, nextSamples: sampleNumber + 1 };
}

export function evaluateStep(mission: MissionPack, state: MissionState, index: number): StepEvaluation {
  const cfg = mission.steps[index];
  const messages: string[] = [];
  if (!cfg) {
    return { ok: false, code: "unknown_step", messages: [mission.messages.unknownStep] };
  }

  if (cfg.id === "route") {
    for (const task of cfg.tasks) {
      if (!state.routes[task.id]) {
        messages.push(msg(mission.messages.missingRoute, { task: task.text }));
      } else if (state.routes[task.id] !== task.correct) {
        messages.push(task.feedback);
      }
    }
  } else if (cfg.id === "fit") {
    const values = fitMetrics(mission, state);
    if (!values) {
      messages.push(mission.messages.maeOutOfRange);
    } else if (values.mae > cfg.successThresholdMae + 1e-9) {
      messages.push(msg(mission.messages.maeTooHigh, { mae: values.mae.toFixed(1) }));
    }
  } else if (cfg.id === "generation") {
    if (
      state.order.length !== cfg.correctOrder.length ||
      cfg.correctOrder.some((id, i) => state.order[i] !== id)
    ) {
      messages.push(mission.messages.orderWrong);
    } else if (state.samples < 1) {
      messages.push(mission.messages.needSample);
    }
  } else if (cfg.id === "prompt") {
    const selected = new Set(state.promptCards);
    if (selected.has("invent")) messages.push(mission.messages.inventCard);
    if (selected.has("poem")) messages.push(mission.messages.poemCard);
    const missing = cfg.requiredCardIds.filter((id) => !selected.has(id));
    if (missing.length) {
      const labels = missing
        .map((id) => cfg.cards.find((c) => c.id === id)?.label)
        .filter(Boolean)
        .join(", ");
      messages.push(msg(mission.messages.missingCards, { labels }));
    }
    if ([...selected].some((id) => !cfg.cards.some((c) => c.id === id))) {
      messages.push(mission.messages.unknownCard);
    }
  } else if (cfg.id === "model") {
    const values = modelMetrics(mission, state.modelId);
    if (!values) {
      messages.push(mission.messages.pickModel);
    } else {
      if (!values.imagesOk) messages.push(mission.messages.noImages);
      if (!values.contextOk) messages.push(mission.messages.contextShort);
      if (!values.budgetOk) messages.push(mission.messages.overBudget);
    }
  }

  return {
    ok: messages.length === 0,
    code: messages.length ? "needs_revision" : "passed",
    messages: messages.length ? messages : [cfg.success],
  };
}

export function isComplete(mission: MissionPack, state: MissionState): boolean {
  return mission.steps.every((_, i) => state.validated[i] === true && evaluateStep(mission, state, i).ok);
}

/** Convenience restore only — never evidence for a grade/certificate. */
export function restoreState(mission: MissionPack, value: unknown): MissionState {
  const base = initialState(mission);
  if (!value || typeof value !== "object") return base;
  const saved = value as Partial<MissionState>;
  if (saved.missionId !== mission.id || saved.version !== mission.version) return base;

  const route = stepById(mission, "route");
  for (const task of route.tasks) {
    if (route.choices.some((c) => c.id === saved.routes?.[task.id])) {
      base.routes[task.id] = saved.routes![task.id];
    }
  }

  if (fitMetrics(mission, { m: Number(saved.m), k: Number(saved.k) })) {
    base.m = Number(saved.m);
    base.k = Number(saved.k);
  }

  const generation = stepById(mission, "generation");
  if (
    Array.isArray(saved.order) &&
    saved.order.length === generation.cards.length &&
    new Set(saved.order).size === generation.cards.length &&
    saved.order.every((id) => generation.cards.some((c) => c.id === id))
  ) {
    base.order = [...saved.order];
  }

  const prompt = stepById(mission, "prompt");
  if (Array.isArray(saved.promptCards)) {
    base.promptCards = [
      ...new Set(saved.promptCards.filter((id) => prompt.cards.some((c) => c.id === id))),
    ];
  }

  const model = stepById(mission, "model");
  if (typeof saved.modelId === "string" && model.models.some((m) => m.id === saved.modelId)) {
    base.modelId = saved.modelId;
  }

  const t = generation.samplingDemo.temperature;
  if (Number.isFinite(saved.temperature)) {
    base.temperature = Math.min(t.max, Math.max(t.min, Number(saved.temperature)));
  }
  if (Number.isSafeInteger(saved.samples) && (saved.samples as number) >= 0 && (saved.samples as number) < 1e7) {
    base.samples = saved.samples as number;
  }
  if (typeof saved.lastToken === "string" && generation.samplingDemo.tokens.includes(saved.lastToken)) {
    base.lastToken = saved.lastToken;
  }

  base.validated = mission.steps.map(
    (_, i) => saved.validated?.[i] === true && evaluateStep(mission, base, i).ok,
  );

  const firstUnvalidated = base.validated.findIndex((ok) => !ok);
  const maxScreen = firstUnvalidated < 0 ? mission.steps.length : firstUnvalidated;
  if (Number.isInteger(saved.screen)) {
    base.screen = Math.max(-1, Math.min(maxScreen, saved.screen as number));
  }
  if (typeof saved.opened === "boolean") base.opened = saved.opened;

  return base;
}

export function clearStepValidation(state: MissionState, index: number): MissionState {
  if (index < 0 || index >= state.validated.length) return state;
  const validated = [...state.validated];
  validated[index] = false;
  return { ...state, validated };
}
