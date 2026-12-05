import { shuffleArray } from "@/lib/quizzes/shuffle";
import type { Section11Mission, Section11Stage } from "./schema";

export type CrewResult = {
  status: string;
  trace: string[];
  published: boolean;
  salary?: null;
  draft?: Section11Mission["fixtures"]["draft"];
  source?: string;
};

export type MemoryApi = {
  remember: (u: string, s: string, fact: string, approved?: boolean) => void;
  recall: (u: string, s: string) => string | null;
  relate: (u: string, entity: string, relation: string, target: string) => void;
  relation: (u: string, entity: string) => { relation: string; target: string } | null;
  clearSession: (u: string, s: string) => void;
  clearUser: (u: string) => void;
};

export type S11MissionState = {
  missionId: string;
  version: string;
  screen: number;
  design: string[];
  agents: Record<string, string>;
  task: Record<string, string>;
  crew: { process: string | null; tasks: string[]; kickoff: boolean };
  tools: { agent: string | null; tool: string | null; run: boolean };
  custom: { order: string[]; agent: string | null };
  output: {
    evaluation: string | null;
    description: string | null;
    format: string | null;
    publish: boolean;
  };
  memory: {
    sameSession: string | null;
    newSession: string | null;
    relationship: string | null;
    isolateUsers: boolean | null;
  };
  delivery: string[];
  validated: boolean[];
  opened: boolean;
};

export type S11Evaluation = {
  ok: boolean;
  messageKey: "success" | "incorrect" | "empty";
  wrongIds: string[];
};

function versionString(mission: Section11Mission): string {
  return String(mission.version);
}

export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  const keys = Object.keys(b as object);
  return (
    Object.keys(a as object).length === keys.length &&
    keys.every(
      (k) =>
        Object.hasOwn(a as object, k) &&
        equal((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    )
  );
}

export function validateStage(mission: Section11Mission, id: string, answer: unknown): boolean {
  const stage = mission.stages.find((x) => x.id === id);
  if (!stage) return false;
  return equal(answer, stage.config.expected);
}

export function validateEvaluation(e: unknown): boolean {
  if (!e || typeof e !== "object") return false;
  const value = e as Record<string, unknown>;
  return (
    typeof value.strengths === "string" &&
    value.strengths.trim().length > 0 &&
    ["weaknesses", "missing_tools"].every(
      (k) =>
        Array.isArray(value[k]) &&
        (value[k] as unknown[]).every((v) => typeof v === "string" && v.trim().length > 0),
    )
  );
}

export function runCrew(
  mission: Section11Mission,
  {
    evaluation = {
      strengths: "Python and SQL",
      weaknesses: ["Workflow automation", "Multi-agent development"],
      missing_tools: ["n8n", "CrewAI"],
    },
    searchAvailable = true,
    toolAgent = "researcher",
  }: {
    evaluation?: unknown;
    searchAvailable?: boolean;
    toolAgent?: string;
  } = {},
): CrewResult {
  const trace = ["evaluate"];
  if (!validateEvaluation(evaluation)) return { status: "invalid_schema", trace, published: false };
  trace.push("research");
  if (toolAgent !== "researcher") return { status: "tool_not_allowed", trace, published: false };
  if (!searchAvailable) return { status: "missing_evidence", trace, published: false };
  trace.push("write", "format", "human_review");
  return {
    status: "review_required",
    trace,
    published: false,
    salary: null,
    draft: mission.fixtures.draft,
    source: "market-1",
  };
}

export function createMemory(): MemoryApi {
  const sessions = new Map<string, string>();
  const durable = new Map<string, string>();
  const entities = new Map<string, { relation: string; target: string }>();
  const key = (u: string, s: string) => JSON.stringify([u, s]);
  return {
    remember(u, s, fact, approved = false) {
      sessions.set(key(u, s), fact);
      if (approved) durable.set(u, fact);
    },
    recall(u, s) {
      return sessions.get(key(u, s)) ?? durable.get(u) ?? null;
    },
    relate(u, entity, relation, target) {
      entities.set(key(u, entity), { relation, target });
    },
    relation(u, entity) {
      return entities.get(key(u, entity)) ?? null;
    },
    clearSession(u, s) {
      sessions.delete(key(u, s));
    },
    clearUser(u) {
      durable.delete(u);
      for (const map of [sessions, entities]) {
        for (const k of [...map.keys()]) {
          if (JSON.parse(k)[0] === u) map.delete(k);
        }
      }
    },
  };
}

export function runCase(mission: Section11Mission, id: string): boolean {
  switch (id) {
    case "happy": {
      const result = runCrew(mission);
      return result.status === "review_required" && !result.published;
    }
    case "invalid":
      return runCrew(mission, { evaluation: {} }).status === "invalid_schema";
    case "searchfail":
      return runCrew(mission, { searchAvailable: false }).status === "missing_evidence";
    case "badtool":
      return runCrew(mission, { toolAgent: "writer" }).status === "tool_not_allowed";
    case "memory": {
      const m = createMemory();
      m.remember("a", "1", "n8n", true);
      m.clearSession("a", "1");
      return m.recall("a", "2") === "n8n";
    }
    case "privacy": {
      const m = createMemory();
      m.remember("a", "1", "n8n", true);
      return m.recall("b", "1") === null;
    }
    default:
      return false;
  }
}

export function initialS11State(mission: Section11Mission): S11MissionState {
  const designStage = mission.stages.find((s) => s.id === "design");
  let design: string[] = [];
  if (designStage?.kind === "sequence") {
    design = shuffleArray(designStage.config.items.map((i) => i.id));
    if (design.every((id, i) => id === designStage.config.expected[i])) {
      design = [...design.slice(1), design[0]];
    }
  }

  const crewStage = mission.stages.find((s) => s.kind === "crew-builder");
  let crewTasks: string[] = [];
  if (crewStage?.kind === "crew-builder") {
    crewTasks = shuffleArray(crewStage.config.tasks.map((t) => t.id));
    if (crewTasks.every((id, i) => id === crewStage.config.expected.tasks[i])) {
      crewTasks = [...crewTasks.slice(1), crewTasks[0]];
    }
  }

  const customStage = mission.stages.find((s) => s.kind === "code-assembly");
  let customOrder: string[] = [];
  if (customStage?.kind === "code-assembly") {
    customOrder = shuffleArray(customStage.config.lines.map((l) => l.id));
    if (customOrder.every((id, i) => id === customStage.config.expected.order[i])) {
      customOrder = [...customOrder.slice(1), customOrder[0]];
    }
  }

  return {
    missionId: mission.id,
    version: versionString(mission),
    screen: -1,
    design,
    agents: {},
    task: {},
    crew: { process: null, tasks: crewTasks, kickoff: false },
    tools: { agent: null, tool: null, run: false },
    custom: { order: customOrder, agent: null },
    output: { evaluation: null, description: null, format: null, publish: false },
    memory: { sameSession: null, newSession: null, relationship: null, isolateUsers: null },
    delivery: [],
    validated: Array(mission.stages.length).fill(false),
    opened: true,
  };
}

function stageAnswer(stage: Section11Stage, state: S11MissionState): unknown {
  switch (stage.kind) {
    case "sequence":
      return state.design;
    case "field-builder":
      return state.agents;
    case "schema-builder":
      return state.task;
    case "crew-builder":
      return state.crew;
    case "tool-board":
      return state.tools;
    case "code-assembly":
      return { order: state.custom.order, agent: state.custom.agent };
    case "output-preview":
      return state.output;
    case "memory-lab":
      return state.memory;
    case "acceptance-console":
      return state.delivery;
    default:
      return null;
  }
}

function isEmpty(stage: Section11Stage, state: S11MissionState): boolean {
  switch (stage.kind) {
    case "sequence":
      return !state.design.length;
    case "field-builder":
      return Object.keys(state.agents).length < Object.keys(stage.config.expected).length;
    case "schema-builder":
      return Object.keys(state.task).length < Object.keys(stage.config.expected).length;
    case "crew-builder":
      return !state.crew.process || !state.crew.kickoff;
    case "tool-board":
      return !state.tools.agent || !state.tools.tool || !state.tools.run;
    case "code-assembly":
      return !state.custom.agent;
    case "output-preview":
      return !state.output.evaluation || !state.output.description || !state.output.format;
    case "memory-lab":
      return (
        !state.memory.sameSession ||
        !state.memory.newSession ||
        !state.memory.relationship ||
        state.memory.isolateUsers == null
      );
    case "acceptance-console":
      return state.delivery.length < stage.config.expected.length;
    default:
      return true;
  }
}

export function evaluateS11Stage(
  mission: Section11Mission,
  stage: Section11Stage,
  state: S11MissionState,
): S11Evaluation {
  if (isEmpty(stage, state)) return { ok: false, messageKey: "empty", wrongIds: [] };
  if (stage.kind === "acceptance-console") {
    const ok =
      stage.config.expected.every((id) => state.delivery.includes(id) && runCase(mission, id)) &&
      validateStage(mission, stage.id, state.delivery);
    return {
      ok,
      messageKey: ok ? "success" : "incorrect",
      wrongIds: stage.config.expected.filter((id) => !state.delivery.includes(id)),
    };
  }
  const answer = stageAnswer(stage, state);
  const ok = validateStage(mission, stage.id, answer);
  return { ok, messageKey: ok ? "success" : "incorrect", wrongIds: ok ? [] : [stage.id] };
}

export function isS11Complete(mission: Section11Mission, state: S11MissionState): boolean {
  return mission.stages.every(
    (stage, i) => state.validated[i] && evaluateS11Stage(mission, stage, state).ok,
  );
}

export function clearS11Validation(state: S11MissionState, index: number): S11MissionState {
  if (index < 0 || index >= state.validated.length) return state;
  const validated = [...state.validated];
  validated[index] = false;
  return { ...state, validated };
}

export function restoreS11State(mission: Section11Mission, value: unknown): S11MissionState {
  const base = initialS11State(mission);
  if (!value || typeof value !== "object") return base;
  const saved = value as Partial<S11MissionState>;
  if (saved.missionId !== mission.id || saved.version !== versionString(mission)) return base;

  const designStage = mission.stages.find((s) => s.kind === "sequence");
  if (designStage?.kind === "sequence" && Array.isArray(saved.design)) {
    const ids = designStage.config.items.map((i) => i.id);
    if (
      saved.design.length === ids.length &&
      new Set(saved.design).size === ids.length &&
      saved.design.every((id) => ids.includes(id))
    ) {
      base.design = [...saved.design];
    }
  }

  if (saved.agents && typeof saved.agents === "object") base.agents = { ...saved.agents };
  if (saved.task && typeof saved.task === "object") base.task = { ...saved.task };

  if (saved.crew && typeof saved.crew === "object") {
    base.crew = {
      process: typeof saved.crew.process === "string" ? saved.crew.process : null,
      tasks: Array.isArray(saved.crew.tasks) ? [...saved.crew.tasks] : base.crew.tasks,
      kickoff: saved.crew.kickoff === true,
    };
  }

  if (saved.tools && typeof saved.tools === "object") {
    base.tools = {
      agent: typeof saved.tools.agent === "string" ? saved.tools.agent : null,
      tool: typeof saved.tools.tool === "string" ? saved.tools.tool : null,
      run: saved.tools.run === true,
    };
  }

  if (saved.custom && typeof saved.custom === "object") {
    base.custom = {
      order: Array.isArray(saved.custom.order) ? [...saved.custom.order] : base.custom.order,
      agent: typeof saved.custom.agent === "string" ? saved.custom.agent : null,
    };
  }

  if (saved.output && typeof saved.output === "object") {
    base.output = {
      evaluation: typeof saved.output.evaluation === "string" ? saved.output.evaluation : null,
      description: typeof saved.output.description === "string" ? saved.output.description : null,
      format: typeof saved.output.format === "string" ? saved.output.format : null,
      publish: saved.output.publish === true,
    };
  }

  if (saved.memory && typeof saved.memory === "object") {
    base.memory = {
      sameSession: typeof saved.memory.sameSession === "string" ? saved.memory.sameSession : null,
      newSession: typeof saved.memory.newSession === "string" ? saved.memory.newSession : null,
      relationship: typeof saved.memory.relationship === "string" ? saved.memory.relationship : null,
      isolateUsers:
        typeof saved.memory.isolateUsers === "boolean" ? saved.memory.isolateUsers : null,
    };
  }

  if (Array.isArray(saved.delivery)) {
    const cases =
      mission.stages.find((s) => s.kind === "acceptance-console")?.kind === "acceptance-console"
        ? (
            mission.stages.find((s) => s.kind === "acceptance-console") as Extract<
              Section11Stage,
              { kind: "acceptance-console" }
            >
          ).config.expected
        : [];
    base.delivery = [
      ...new Set(saved.delivery.filter((id) => cases.includes(id) && runCase(mission, id))),
    ];
  }

  base.validated = mission.stages.map(
    (stage, i) => saved.validated?.[i] === true && evaluateS11Stage(mission, stage, base).ok,
  );
  const firstUnvalidated = base.validated.findIndex((ok) => !ok);
  const maxScreen = firstUnvalidated < 0 ? mission.stages.length : firstUnvalidated;
  if (Number.isInteger(saved.screen)) {
    base.screen = Math.max(-1, Math.min(maxScreen, saved.screen as number));
  }
  if (typeof saved.opened === "boolean") base.opened = saved.opened;
  return base;
}
