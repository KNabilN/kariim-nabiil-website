import { shuffleArray } from "@/lib/quizzes/shuffle";
import type { Section7Mission, Section7Stage } from "./schema";

export type SearchMode = "keyword" | "semantic" | "hybrid";

export type S7MissionState = {
  missionId: string;
  version: string;
  screen: number;
  order: Record<string, string[]>;
  filter: Record<string, { region: string; date: string; source: string | null }>;
  chunk: Record<string, { size: number; overlap: number }>;
  group: Record<string, Record<string, string>>;
  search: Record<string, { mode: SearchMode; weight: number; compared: string[] }>;
  vector: Record<string, string[]>;
  rerank: Record<string, { k: number; selected: string | null }>;
  delivery: Record<string, Record<string, string | null>>;
  validated: boolean[];
  opened: boolean;
};

export type S7Evaluation = {
  ok: boolean;
  messageKey: "success" | "incorrect" | "empty";
  wrongIds: string[];
};

function versionString(mission: Section7Mission): string {
  return String(mission.version);
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function chunks(text: string, size: number, overlap: number): string[] {
  if (!Number.isInteger(size) || !Number.isInteger(overlap) || size < 1 || overlap < 0 || overlap >= size) {
    throw new Error("invalid_window");
  }
  const words = text.split(" ");
  const out: string[] = [];
  for (let i = 0; i < words.length; i += size - overlap) {
    out.push(words.slice(i, i + size).join(" "));
    if (i + size >= words.length) break;
  }
  return out;
}

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length || !a.length) throw new Error("dimension");
  const n = Math.hypot(...a) * Math.hypot(...b);
  if (!n) throw new Error("zero_vector");
  return a.reduce((sum, x, i) => sum + x * b[i], 0) / n;
}

export function vectorRank(mission: Section7Mission): string[] {
  const { documents, queryVector } = mission.fixtures;
  return [...documents]
    .sort((a, b) => cosine(b.vector, queryVector) - cosine(a.vector, queryVector))
    .map((d) => d.id);
}

export function search(mission: Section7Mission, mode: SearchMode, weight = 0.5): string[] {
  if (!["keyword", "semantic", "hybrid"].includes(mode) || !Number.isFinite(weight) || weight < 0 || weight > 1) {
    throw new Error("search");
  }
  const score = (v: { keyword: number; semantic: number }) =>
    mode === "hybrid" ? v.keyword * (1 - weight) + v.semantic * weight : v[mode];
  return Object.entries(mission.fixtures.searchScores)
    .sort((a, b) => score(b[1]) - score(a[1]))
    .map(([id]) => id);
}

export function applicable(
  mission: Section7Mission,
  region: string,
  date: string,
  topic: string,
) {
  return mission.fixtures.documents.filter(
    (d) =>
      d.region === region &&
      d.effective <= date &&
      (!d.superseded || date < d.superseded) &&
      (topic === "refund" ? d.id.startsWith("p") : topic === "shipping" ? d.id === "s4" : false),
  );
}

export function answer(
  mission: Section7Mission,
  region: string,
  date: string,
  topic: string,
): { source: string | null; text: Section7Mission["ui"]["noEvidence"] | Section7Mission["fixtures"]["documents"][number]["text"] } {
  const docs = applicable(mission, region, date, topic);
  return docs.length === 1
    ? { source: docs[0].id, text: docs[0].text }
    : { source: null, text: mission.ui.noEvidence };
}

export function rerank(mission: Section7Mission, k: number): string | null {
  if (!Number.isInteger(k) || k < 1 || k > mission.fixtures.initialRank.length) {
    throw new Error("invalid_k");
  }
  const pool = mission.fixtures.initialRank.slice(0, k);
  const ok = applicable(mission, "EG", "2026-06-01", "refund");
  return pool.find((id) => ok.some((d) => d.id === id)) ?? null;
}

export function validateStage(
  mission: Section7Mission,
  id: string,
  input: unknown,
): boolean {
  switch (id) {
    case "goal":
      return same(input, ["retrieve", "augment", "generate"]);
    case "metadata": {
      const value = input as { region?: string; date?: string; source?: string | null };
      return (
        value?.region === "EG" &&
        value?.date === "2026-06-01" &&
        value?.source === answer(mission, value.region, value.date, "refund").source
      );
    }
    case "fixed": {
      try {
        const value = input as { size: number; overlap: number };
        return chunks(mission.fixtures.chunkText, value.size, value.overlap).some((c) =>
          c.includes(mission.fixtures.chunkPhrase),
        );
      } catch {
        return false;
      }
    }
    case "semantic": {
      const value = input as Record<string, string>;
      return (
        ["s1", "s2"].every((k) => value?.[k] === "refund") &&
        ["s3", "s4"].every((k) => value?.[k] === "shipping")
      );
    }
    case "search": {
      try {
        const value = input as { compared: string[]; mode: SearchMode; weight: number };
        return (
          ["keyword", "semantic", "hybrid"].every((k) => value.compared.includes(k)) &&
          search(mission, value.mode, value.weight)[0] === "p2"
        );
      } catch {
        return false;
      }
    }
    case "vector":
      return same(input, vectorRank(mission).slice(0, 2));
    case "rerank": {
      try {
        const value = input as { k: number; selected: string | null };
        return rerank(mission, value.k) === "p2" && value.selected === "p2";
      } catch {
        return false;
      }
    }
    case "delivery": {
      const value = input as Record<string, string | null>;
      return mission.fixtures.tests.every(
        (t) =>
          (value?.[t.id] ?? null) === t.expected &&
          answer(mission, t.region, t.date, t.topic).source === t.expected,
      );
    }
    default:
      return false;
  }
}

export function initialS7State(mission: Section7Mission): S7MissionState {
  const order: Record<string, string[]> = {};
  const filter: Record<string, { region: string; date: string; source: string | null }> = {};
  const chunk: Record<string, { size: number; overlap: number }> = {};
  const group: Record<string, Record<string, string>> = {};
  const searchState: Record<string, { mode: SearchMode; weight: number; compared: string[] }> = {};
  const vector: Record<string, string[]> = {};
  const rerankState: Record<string, { k: number; selected: string | null }> = {};
  const delivery: Record<string, Record<string, string | null>> = {};

  for (const stage of mission.stages) {
    if (stage.interaction === "order") {
      let shuffled = shuffleArray(stage.options.map((o) => o.id));
      if (shuffled.every((id, i) => id === stage.expected[i])) {
        shuffled = [...shuffled.slice(1), shuffled[0]];
      }
      order[stage.id] = shuffled;
    } else if (stage.interaction === "filter") {
      filter[stage.id] = { region: "EG", date: "2026-06-01", source: null };
    } else if (stage.interaction === "chunk") {
      chunk[stage.id] = { size: 4, overlap: 0 };
    } else if (stage.interaction === "group") {
      group[stage.id] = {};
    } else if (stage.interaction === "search") {
      searchState[stage.id] = { mode: "keyword", weight: 0.5, compared: [] };
    } else if (stage.interaction === "vector") {
      vector[stage.id] = [];
    } else if (stage.interaction === "rerank") {
      rerankState[stage.id] = { k: 1, selected: null };
    } else if (stage.interaction === "test") {
      delivery[stage.id] = Object.fromEntries(mission.fixtures.tests.map((t) => [t.id, null]));
    }
  }

  return {
    missionId: mission.id,
    version: versionString(mission),
    screen: -1,
    order,
    filter,
    chunk,
    group,
    search: searchState,
    vector,
    rerank: rerankState,
    delivery,
    validated: Array(mission.stages.length).fill(false),
    opened: true,
  };
}

function stageInput(mission: Section7Mission, stage: Section7Stage, state: S7MissionState): unknown {
  switch (stage.interaction) {
    case "order":
      return state.order[stage.id] ?? [];
    case "filter":
      return state.filter[stage.id];
    case "chunk":
      return state.chunk[stage.id];
    case "group":
      return state.group[stage.id];
    case "search":
      return state.search[stage.id];
    case "vector":
      return state.vector[stage.id];
    case "rerank":
      return state.rerank[stage.id];
    case "test":
      return state.delivery[stage.id];
    default:
      return null;
  }
}

export function evaluateS7Stage(
  mission: Section7Mission,
  stage: Section7Stage,
  state: S7MissionState,
): S7Evaluation {
  if (stage.interaction === "order") {
    const selected = state.order[stage.id] ?? [];
    if (!selected.length) return { ok: false, messageKey: "empty", wrongIds: [] };
    const ok = validateStage(mission, stage.id, selected);
    return {
      ok,
      messageKey: ok ? "success" : "incorrect",
      wrongIds: selected.filter((id, i) => id !== stage.expected[i]),
    };
  }
  if (stage.interaction === "filter") {
    const value = state.filter[stage.id];
    if (!value?.source) return { ok: false, messageKey: "empty", wrongIds: [] };
    const ok = validateStage(mission, stage.id, value);
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds: ok ? [] : ["source"] };
  }
  if (stage.interaction === "chunk") {
    const value = state.chunk[stage.id];
    if (!value) return { ok: false, messageKey: "empty", wrongIds: [] };
    const ok = validateStage(mission, stage.id, value);
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds: ok ? [] : ["window"] };
  }
  if (stage.interaction === "group") {
    const value = state.group[stage.id] ?? {};
    const keys = Object.keys(stage.expected);
    if (keys.some((k) => !value[k])) return { ok: false, messageKey: "empty", wrongIds: keys.filter((k) => !value[k]) };
    const ok = validateStage(mission, stage.id, value);
    return {
      ok,
      messageKey: ok ? "success" : "incorrect",
      wrongIds: keys.filter((k) => value[k] !== stage.expected[k]),
    };
  }
  if (stage.interaction === "search") {
    const value = state.search[stage.id];
    if (!value || value.compared.length < 3) {
      return { ok: false, messageKey: "empty", wrongIds: ["compared"] };
    }
    const ok = validateStage(mission, stage.id, value);
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds: ok ? [] : ["mode"] };
  }
  if (stage.interaction === "vector") {
    const value = state.vector[stage.id] ?? [];
    if (value.length < 2) return { ok: false, messageKey: "empty", wrongIds: [] };
    const ok = validateStage(mission, stage.id, value);
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds: ok ? [] : value };
  }
  if (stage.interaction === "rerank") {
    const value = state.rerank[stage.id];
    if (!value?.selected) return { ok: false, messageKey: "empty", wrongIds: [] };
    const ok = validateStage(mission, stage.id, value);
    return { ok, messageKey: ok ? "success" : "incorrect", wrongIds: ok ? [] : ["selected"] };
  }
  // test / delivery
  const value = state.delivery[stage.id] ?? {};
  const missing = mission.fixtures.tests.filter((t) => !(t.id in value) || value[t.id] === undefined);
  // null is a valid selection (abstention); treat unset as empty only if never chosen.
  // We store null explicitly when student picks no evidence.
  const unanswered = mission.fixtures.tests.filter((t) => value[t.id] === undefined);
  if (unanswered.length || Object.keys(value).length < mission.fixtures.tests.length) {
    // Allow null values; require every test id present
    const absent = mission.fixtures.tests.filter((t) => !Object.prototype.hasOwnProperty.call(value, t.id));
    if (absent.length) return { ok: false, messageKey: "empty", wrongIds: absent.map((t) => t.id) };
  }
  void missing;
  const ok = validateStage(mission, stage.id, value);
  const wrongIds = mission.fixtures.tests
    .filter((t) => (value[t.id] ?? null) !== t.expected)
    .map((t) => t.id);
  return { ok, messageKey: ok ? "success" : "incorrect", wrongIds };
}

export function isS7Complete(mission: Section7Mission, state: S7MissionState): boolean {
  return mission.stages.every(
    (stage, i) => state.validated[i] && evaluateS7Stage(mission, stage, state).ok,
  );
}

export function clearS7Validation(state: S7MissionState, index: number): S7MissionState {
  if (index < 0 || index >= state.validated.length) return state;
  const validated = [...state.validated];
  validated[index] = false;
  return { ...state, validated };
}

export function restoreS7State(mission: Section7Mission, value: unknown): S7MissionState {
  const base = initialS7State(mission);
  if (!value || typeof value !== "object") return base;
  const saved = value as Partial<S7MissionState>;
  if (saved.missionId !== mission.id || saved.version !== versionString(mission)) return base;

  for (const stage of mission.stages) {
    if (stage.interaction === "order") {
      const order = saved.order?.[stage.id];
      const ids = stage.options.map((o) => o.id);
      if (
        Array.isArray(order) &&
        order.length === ids.length &&
        new Set(order).size === ids.length &&
        order.every((id) => ids.includes(id))
      ) {
        base.order[stage.id] = [...order];
      }
    } else if (stage.interaction === "filter") {
      const filter = saved.filter?.[stage.id];
      if (filter && typeof filter === "object") {
        base.filter[stage.id] = {
          region: typeof filter.region === "string" ? filter.region : "EG",
          date: typeof filter.date === "string" ? filter.date : "2026-06-01",
          source: typeof filter.source === "string" ? filter.source : null,
        };
      }
    } else if (stage.interaction === "chunk") {
      const chunk = saved.chunk?.[stage.id];
      if (chunk && typeof chunk.size === "number" && typeof chunk.overlap === "number") {
        base.chunk[stage.id] = {
          size: Math.min(12, Math.max(2, Math.round(chunk.size))),
          overlap: Math.max(0, Math.round(chunk.overlap)),
        };
        if (base.chunk[stage.id].overlap >= base.chunk[stage.id].size) {
          base.chunk[stage.id].overlap = base.chunk[stage.id].size - 1;
        }
      }
    } else if (stage.interaction === "group") {
      const group = saved.group?.[stage.id];
      const sentenceIds = new Set(mission.fixtures.semanticSentences.map((s) => s.id));
      const topics = new Set(stage.options.map((o) => o.id));
      if (group && typeof group === "object") {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(group)) {
          if (sentenceIds.has(k) && typeof v === "string" && topics.has(v)) next[k] = v;
        }
        base.group[stage.id] = next;
      }
    } else if (stage.interaction === "search") {
      const searchSaved = saved.search?.[stage.id];
      if (searchSaved && typeof searchSaved === "object") {
        const mode = ["keyword", "semantic", "hybrid"].includes(searchSaved.mode)
          ? (searchSaved.mode as SearchMode)
          : "keyword";
        const weight =
          typeof searchSaved.weight === "number"
            ? Math.min(1, Math.max(0, searchSaved.weight))
            : 0.5;
        const compared = Array.isArray(searchSaved.compared)
          ? [...new Set(searchSaved.compared.filter((m) => ["keyword", "semantic", "hybrid"].includes(m)))]
          : [];
        base.search[stage.id] = { mode, weight, compared };
      }
    } else if (stage.interaction === "vector") {
      const selected = saved.vector?.[stage.id];
      const ids = new Set(mission.fixtures.documents.map((d) => d.id));
      if (Array.isArray(selected)) {
        base.vector[stage.id] = [...new Set(selected.filter((id) => ids.has(id)))].slice(0, 2);
      }
    } else if (stage.interaction === "rerank") {
      const rerankSaved = saved.rerank?.[stage.id];
      if (rerankSaved && typeof rerankSaved === "object") {
        const k =
          typeof rerankSaved.k === "number"
            ? Math.min(mission.fixtures.initialRank.length, Math.max(1, Math.round(rerankSaved.k)))
            : 1;
        const selected =
          typeof rerankSaved.selected === "string" && mission.fixtures.initialRank.includes(rerankSaved.selected)
            ? rerankSaved.selected
            : null;
        base.rerank[stage.id] = { k, selected };
      }
    } else if (stage.interaction === "test") {
      const delivery = saved.delivery?.[stage.id];
      const testIds = new Set(mission.fixtures.tests.map((t) => t.id));
      const docIds = new Set(mission.fixtures.documents.map((d) => d.id));
      if (delivery && typeof delivery === "object") {
        const next: Record<string, string | null> = {};
        for (const [k, v] of Object.entries(delivery)) {
          if (!testIds.has(k)) continue;
          if (v === null) next[k] = null;
          else if (typeof v === "string" && docIds.has(v)) next[k] = v;
        }
        base.delivery[stage.id] = { ...base.delivery[stage.id], ...next };
      }
    }
  }

  base.validated = mission.stages.map(
    (stage, i) => saved.validated?.[i] === true && evaluateS7Stage(mission, stage, base).ok,
  );
  const firstUnvalidated = base.validated.findIndex((ok) => !ok);
  const maxScreen = firstUnvalidated < 0 ? mission.stages.length : firstUnvalidated;
  if (Number.isInteger(saved.screen)) {
    base.screen = Math.max(-1, Math.min(maxScreen, saved.screen as number));
  }
  if (typeof saved.opened === "boolean") base.opened = saved.opened;
  return base;
}

export function getStageInput(mission: Section7Mission, stage: Section7Stage, state: S7MissionState) {
  return stageInput(mission, stage, state);
}
