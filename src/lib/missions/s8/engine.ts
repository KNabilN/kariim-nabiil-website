import { shuffleArray } from "@/lib/quizzes/shuffle";
import type { Section8Mission, Section8Stage } from "./schema";

export type SearchHit = { id: string; I: number; D: number };

export type ParsedSection = {
  id: string;
  text: string;
  metadata: { section: string };
};

export type S8MissionState = {
  missionId: string;
  version: string;
  screen: number;
  prepare: string | null;
  index: string[];
  retrieveK: number;
  semantic: string | null;
  schemaSelected: string[];
  alignTextIds: string[];
  deliverPassed: string[];
  validated: boolean[];
  opened: boolean;
};

export type S8Evaluation = {
  ok: boolean;
  messageKey: "success" | "incorrect" | "empty";
  wrongIds: string[];
};

function versionString(mission: Section8Mission): string {
  return String(mission.version);
}

function equal(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function chunkWords(text: string, size: number, overlap = 0): string[] {
  if (
    !Number.isInteger(size) ||
    !Number.isInteger(overlap) ||
    size < 1 ||
    overlap < 0 ||
    overlap >= size
  ) {
    throw new Error("invalid chunk settings");
  }
  const words = text.trim().split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += size - overlap) {
    chunks.push(words.slice(i, i + size).join(" "));
    if (i + size >= words.length) break;
  }
  return chunks;
}

export function parseSections(raw: string): ParsedSection[] {
  const obj = JSON.parse(raw) as { sections?: unknown };
  if (!obj || !Array.isArray(obj.sections)) throw new Error("invalid sections");
  const ids = new Set<string>();
  const rows: ParsedSection[] = [];
  for (const s of obj.sections as Array<{ section?: unknown; content?: unknown }>) {
    if (!s || typeof s.section !== "string" || !s.section.trim() || !Object.hasOwn(s, "content")) {
      throw new Error("invalid section");
    }
    const c = s.content;
    if (
      c == null ||
      (typeof c === "string" && !c.trim()) ||
      (Array.isArray(c) && !c.length) ||
      (typeof c === "object" && !Array.isArray(c) && !Object.keys(c as object).length)
    ) {
      continue;
    }
    if (typeof c !== "string" && typeof c !== "object") throw new Error("invalid content");
    if (ids.has(s.section)) throw new Error("duplicate section");
    ids.add(s.section);
    rows.push({
      id: s.section,
      text: typeof c === "string" ? c : JSON.stringify(c),
      metadata: { section: s.section },
    });
  }
  return rows;
}

export function search(
  query: number[],
  k: number,
  rows: Array<{ id: string; vector: number[] }>,
): SearchHit[] {
  if (
    !Array.isArray(query) ||
    query.length !== 2 ||
    !query.every(Number.isFinite) ||
    !Number.isInteger(k) ||
    k < 1
  ) {
    throw new Error("invalid query");
  }
  return rows
    .map((r, i) => ({
      id: r.id,
      I: i,
      D: r.vector.reduce((s, v, j) => s + (v - query[j]) ** 2, 0),
    }))
    .sort((a, b) => a.D - b.D || a.I - b.I)
    .slice(0, k);
}

export function aligned(vectorIds: string[], textIds: string[], metadataIds: string[]): boolean {
  return (
    [textIds, metadataIds].every(
      (a) => a.length === vectorIds.length && a.every((id, i) => id === vectorIds[i]),
    ) && new Set(vectorIds).size === vectorIds.length
  );
}

export function answer(
  intent: string,
  hits: SearchHit[],
): { status: "supported" | "missing"; evidence: string | null } {
  const required = ({ graduation: "education", skills: "skills" } as Record<string, string>)[intent];
  return required && hits.some((x) => x.id === required)
    ? { status: "supported", evidence: required }
    : { status: "missing", evidence: null };
}

export function runCase(mission: Section8Mission, id: string): boolean {
  const rows = mission.records;
  switch (id) {
    case "graduation":
      return search([1, 0], 2, rows).some((x) => x.id === "education");
    case "skills":
      return search([0, 1], 1, rows)[0].id === "skills";
    case "unknown":
      return answer("salary", search([1, 0], 4, rows)).status === "missing";
    case "bad_json":
      try {
        parseSections("{");
        return false;
      } catch {
        return true;
      }
    case "empty":
      return parseSections('{"sections":[{"section":"empty","content":[]}]}').length === 0;
    case "mapping":
      return !aligned(["a", "b"], ["b", "a"], ["a", "b"]);
    default:
      return false;
  }
}

export function validateStage(mission: Section8Mission, id: string, value: unknown): boolean {
  if (id === "retrieve") {
    return (
      Number.isInteger(value) &&
      (value as number) >= 1 &&
      (value as number) <= 4 &&
      search([1, 0], value as number, mission.records).some((x) => x.id === "education")
    );
  }
  if (id === "deliver") {
    const cases = ["graduation", "skills", "unknown", "bad_json", "empty", "mapping"];
    return (
      Array.isArray(value) &&
      cases.every((c) => value.includes(c) && runCase(mission, c))
    );
  }
  const expected: Record<string, unknown> = {
    prepare: "markdown",
    index: ["read", "split", "embed", "add"],
    semantic: "semantic",
    schema: ["education", "skills"],
    align: ["volunteer", "education", "skills", "summary"],
  };
  return Object.hasOwn(expected, id) && equal(expected[id], value);
}

export function initialS8State(mission: Section8Mission): S8MissionState {
  const indexStage = mission.stages.find((s) => s.kind === "sequence");
  let indexOrder =
    indexStage && indexStage.kind === "sequence"
      ? shuffleArray(indexStage.config.items.map((i) => i.id))
      : [];
  if (
    indexStage?.kind === "sequence" &&
    indexOrder.every((id, i) => id === indexStage.config.expected[i])
  ) {
    indexOrder = [...indexOrder.slice(1), indexOrder[0]];
  }

  const alignExpected =
    mission.stages.find((s) => s.kind === "mapping-board")?.kind === "mapping-board"
      ? (
          mission.stages.find((s) => s.kind === "mapping-board") as Extract<
            Section8Stage,
            { kind: "mapping-board" }
          >
        ).config.expected
      : mission.records.map((r) => r.id);
  let alignTextIds = shuffleArray([...alignExpected]);
  if (alignTextIds.every((id, i) => id === alignExpected[i])) {
    alignTextIds = [...alignTextIds.slice(1), alignTextIds[0]];
  }

  return {
    missionId: mission.id,
    version: versionString(mission),
    screen: -1,
    prepare: null,
    index: indexOrder,
    retrieveK: 1,
    semantic: null,
    schemaSelected: [],
    alignTextIds,
    deliverPassed: [],
    validated: Array(mission.stages.length).fill(false),
    opened: true,
  };
}

function stageValue(stage: Section8Stage, state: S8MissionState): unknown {
  switch (stage.kind) {
    case "parser-compare":
      return state.prepare;
    case "sequence":
      return state.index;
    case "retrieval-lab":
      return state.retrieveK;
    case "chunk-compare":
      return state.semantic;
    case "json-inspector":
      return state.schemaSelected;
    case "mapping-board":
      return state.alignTextIds;
    case "acceptance-console":
      return state.deliverPassed;
    default:
      return null;
  }
}

export function evaluateS8Stage(
  mission: Section8Mission,
  stage: Section8Stage,
  state: S8MissionState,
): S8Evaluation {
  const value = stageValue(stage, state);
  if (stage.kind === "parser-compare" || stage.kind === "chunk-compare") {
    if (!value) return { ok: false, messageKey: "empty", wrongIds: [] };
  }
  if (stage.kind === "json-inspector") {
    if (!Array.isArray(value) || !value.length) return { ok: false, messageKey: "empty", wrongIds: [] };
  }
  if (stage.kind === "acceptance-console") {
    if (!Array.isArray(value) || value.length < stage.config.cases.length) {
      return {
        ok: false,
        messageKey: "empty",
        wrongIds: stage.config.cases.filter((c) => !(value as string[])?.includes(c)),
      };
    }
  }
  const ok = validateStage(mission, stage.id, value);
  return { ok, messageKey: ok ? "success" : "incorrect", wrongIds: ok ? [] : [stage.id] };
}

export function isS8Complete(mission: Section8Mission, state: S8MissionState): boolean {
  return mission.stages.every(
    (stage, i) => state.validated[i] && evaluateS8Stage(mission, stage, state).ok,
  );
}

export function clearS8Validation(state: S8MissionState, index: number): S8MissionState {
  if (index < 0 || index >= state.validated.length) return state;
  const validated = [...state.validated];
  validated[index] = false;
  return { ...state, validated };
}

export function restoreS8State(mission: Section8Mission, value: unknown): S8MissionState {
  const base = initialS8State(mission);
  if (!value || typeof value !== "object") return base;
  const saved = value as Partial<S8MissionState>;
  if (saved.missionId !== mission.id || saved.version !== versionString(mission)) return base;

  if (typeof saved.prepare === "string") base.prepare = saved.prepare;
  if (Array.isArray(saved.index)) {
    const ids = mission.stages.find((s) => s.kind === "sequence");
    if (ids && ids.kind === "sequence") {
      const allowed = ids.config.items.map((i) => i.id);
      if (
        saved.index.length === allowed.length &&
        new Set(saved.index).size === allowed.length &&
        saved.index.every((id) => allowed.includes(id))
      ) {
        base.index = [...saved.index];
      }
    }
  }
  if (Number.isInteger(saved.retrieveK)) {
    base.retrieveK = Math.min(4, Math.max(1, saved.retrieveK as number));
  }
  if (typeof saved.semantic === "string") base.semantic = saved.semantic;
  if (Array.isArray(saved.schemaSelected)) {
    base.schemaSelected = [...new Set(saved.schemaSelected.filter((id) => typeof id === "string"))];
  }
  if (Array.isArray(saved.alignTextIds)) {
    const expected = mission.records.map((r) => r.id);
    if (
      saved.alignTextIds.length === expected.length &&
      new Set(saved.alignTextIds).size === expected.length &&
      saved.alignTextIds.every((id) => expected.includes(id))
    ) {
      base.alignTextIds = [...saved.alignTextIds];
    }
  }
  if (Array.isArray(saved.deliverPassed)) {
    const cases =
      mission.stages.find((s) => s.kind === "acceptance-console")?.kind === "acceptance-console"
        ? (
            mission.stages.find((s) => s.kind === "acceptance-console") as Extract<
              Section8Stage,
              { kind: "acceptance-console" }
            >
          ).config.cases
        : [];
    base.deliverPassed = [
      ...new Set(saved.deliverPassed.filter((id) => cases.includes(id) && runCase(mission, id))),
    ];
  }

  base.validated = mission.stages.map(
    (stage, i) => saved.validated?.[i] === true && evaluateS8Stage(mission, stage, base).ok,
  );
  const firstUnvalidated = base.validated.findIndex((ok) => !ok);
  const maxScreen = firstUnvalidated < 0 ? mission.stages.length : firstUnvalidated;
  if (Number.isInteger(saved.screen)) {
    base.screen = Math.max(-1, Math.min(maxScreen, saved.screen as number));
  }
  if (typeof saved.opened === "boolean") base.opened = saved.opened;
  return base;
}
