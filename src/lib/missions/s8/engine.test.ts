import { describe, expect, it } from "vitest";
import {
  aligned,
  answer,
  evaluateS8Stage,
  initialS8State,
  isS8Complete,
  parseSections,
  restoreS8State,
  runCase,
  search,
  validateStage,
} from "./engine";
import { getSection8Mission, getSection8MissionValidationError } from "./registry";

const mission = getSection8Mission();

describe("section-8 mission pack", () => {
  it("validates bilingual pack with 7 stages", () => {
    expect(getSection8MissionValidationError()).toBeNull();
    expect(mission).toBeTruthy();
    expect(mission!.stages).toHaveLength(7);
    expect(mission!.placement.afterLesson).toBe("RAG Coding - Part 4");
  });
});

describe("section-8 reference helpers", () => {
  it("matches pack validate/search/parse cases", () => {
    expect(validateStage(mission!, "prepare", "markdown")).toBe(true);
    expect(validateStage(mission!, "index", ["read", "split", "embed", "add"])).toBe(true);
    expect(validateStage(mission!, "retrieve", 2)).toBe(true);
    expect(validateStage(mission!, "retrieve", 1)).toBe(false);
    expect(validateStage(mission!, "semantic", "semantic")).toBe(true);
    expect(validateStage(mission!, "schema", ["education", "skills"])).toBe(true);
    expect(
      validateStage(mission!, "align", ["volunteer", "education", "skills", "summary"]),
    ).toBe(true);
    expect(search([1, 0], 2, mission!.records).some((x) => x.id === "education")).toBe(true);
    expect(answer("salary", search([1, 0], 4, mission!.records)).status).toBe("missing");
    expect(parseSections('{"sections":[{"section":"empty","content":[]}]}')).toEqual([]);
    expect(aligned(["a", "b"], ["b", "a"], ["a", "b"])).toBe(false);
    const passed = ["graduation", "skills", "unknown", "bad_json", "empty", "mapping"];
    expect(passed.every((c) => runCase(mission!, c))).toBe(true);
    expect(validateStage(mission!, "deliver", passed)).toBe(true);
  });
});

describe("section-8 evaluators", () => {
  it("restores a completed mission by version", () => {
    let state = initialS8State(mission!);
    for (const [index, stage] of mission!.stages.entries()) {
      if (stage.kind === "parser-compare") state = { ...state, prepare: "markdown" };
      if (stage.kind === "sequence") {
        state = { ...state, index: [...stage.config.expected] };
      }
      if (stage.kind === "retrieval-lab") state = { ...state, retrieveK: 2 };
      if (stage.kind === "chunk-compare") state = { ...state, semantic: "semantic" };
      if (stage.kind === "json-inspector") {
        state = { ...state, schemaSelected: [...stage.config.expectedIds] };
      }
      if (stage.kind === "mapping-board") {
        state = { ...state, alignTextIds: [...stage.config.expected] };
      }
      if (stage.kind === "acceptance-console") {
        state = { ...state, deliverPassed: [...stage.config.cases] };
      }
      const validated = [...state.validated];
      validated[index] = true;
      state = { ...state, validated, screen: index + 1 };
      expect(evaluateS8Stage(mission!, stage, state).ok).toBe(true);
    }
    const restored = restoreS8State(mission!, { ...state, screen: mission!.stages.length });
    expect(isS8Complete(mission!, restored)).toBe(true);
    expect(restoreS8State(mission!, { ...state, version: "999" }).screen).toBe(-1);
  });
});
