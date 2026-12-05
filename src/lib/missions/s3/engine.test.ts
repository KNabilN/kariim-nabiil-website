import { describe, expect, it } from "vitest";
import {
  dispatch,
  evaluateS3Stage,
  initialS3State,
  isS3Complete,
  legacy,
  normalizePrediction,
  restoreS3State,
  runAcceptanceCase,
  runLegacyCase,
} from "./engine";
import { getSection3Mission, getSection3MissionValidationError } from "./registry";
import { websiteLessonTitleFromMissionLabel } from "./schema";

const mission = getSection3Mission();

describe("section-3 mission pack", () => {
  it("validates bilingual pack with 7 stages", () => {
    expect(getSection3MissionValidationError()).toBeNull();
    expect(mission).toBeTruthy();
    expect(mission!.stages).toHaveLength(7);
    expect(mission!.stages.map((s) => s.type)).toEqual([
      "legacyTrace",
      "order",
      "match",
      "fields",
      "order",
      "match",
      "acceptance",
    ]);
  });

  it("maps mission lesson labels to website titles", () => {
    expect(websiteLessonTitleFromMissionLabel("3.4 LLM Flow Control - Part 3")).toBe(
      "LLM Flow Control - Part 3",
    );
  });
});

describe("section-3 dispatch and legacy", () => {
  it("matches reference legacy traces", () => {
    expect(legacy("+", 5, 2).result).toBe(7);
    expect(legacy("add", 5, 2).result).toBe(2.5);
    expect(legacy(10, 5, 2).error).toBe("invalid_input");
  });

  it("rejects unsafe routes and bad operands", () => {
    for (const root of ["constructor", "__proto__", "eval"]) {
      expect(dispatch(JSON.stringify({ root, x: 1, y: 2 })).error).toBe("invalid_route");
    }
    expect(dispatch('{"root":"add","x":"2","y":3}').error).toBe("invalid_operands");
    expect(dispatch('{"root":"multiplication","x":1e308,"y":1e308}').error).toBe("invalid_result");
  });

  it("normalizes numeric predictions", () => {
    expect(normalizePrediction("7")).toBe("7");
    expect(normalizePrediction(" 7.0 ")).toBe("7");
    expect(normalizePrediction("invalid_json")).toBe("invalid_json");
  });
});

describe("section-3 evaluators", () => {
  it("requires all legacy runs plus correct cause", () => {
    const stage = mission!.stages.find((s) => s.type === "legacyTrace")!;
    let state = initialS3State(mission!);
    expect(evaluateS3Stage(stage, state).messageKey).toBe("empty");

    for (const c of stage.type === "legacyTrace" ? stage.cases : []) {
      state = runLegacyCase(stage, state, c.id);
    }
    state = {
      ...state,
      legacy: {
        ...state.legacy,
        [stage.id]: { ...state.legacy[stage.id], cause: "fallback" },
      },
    };
    expect(evaluateS3Stage(stage, state).ok).toBe(true);
  });

  it("accepts fields and rejects incomplete", () => {
    const stage = mission!.stages.find((s) => s.type === "fields")!;
    const base = initialS3State(mission!);
    expect(evaluateS3Stage(stage, base).messageKey).toBe("empty");
    const good = {
      ...base,
      fields: {
        ...base.fields,
        [stage.id]: {
          model: "model_var",
          system: "instructions",
          user: "query",
          format: "json",
        },
      },
    };
    expect(evaluateS3Stage(stage, good).ok).toBe(true);
  });

  it("requires correct acceptance predictions after run", () => {
    const stage = mission!.stages.find((s) => s.type === "acceptance")!;
    if (stage.type !== "acceptance") throw new Error("expected acceptance");
    let state = initialS3State(mission!);

    for (const c of stage.cases) {
      state = {
        ...state,
        acceptance: {
          ...state.acceptance,
          [stage.id]: {
            ...state.acceptance[stage.id],
            drafts: { ...state.acceptance[stage.id].drafts, [c.id]: c.expected },
          },
        },
      };
      const ran = runAcceptanceCase(stage, state, c.id);
      expect(ran.ok).toBe(true);
      state = ran.state;
    }

    expect(evaluateS3Stage(stage, state).ok).toBe(true);
  });

  it("restores by version and recomputes validated", () => {
    const base = initialS3State(mission!);
    const mismatch = restoreS3State(mission!, { ...base, version: "999" });
    expect(mismatch.screen).toBe(-1);

    let state = initialS3State(mission!);
    for (const [index, stage] of mission!.stages.entries()) {
      if (stage.type === "order") {
        state = { ...state, order: { ...state.order, [stage.id]: [...stage.expected] } };
      } else if (stage.type === "match") {
        state = { ...state, match: { ...state.match, [stage.id]: { ...stage.expected } } };
      } else if (stage.type === "fields") {
        state = { ...state, fields: { ...state.fields, [stage.id]: { ...stage.expected } } };
      } else if (stage.type === "legacyTrace") {
        for (const c of stage.cases) state = runLegacyCase(stage, state, c.id);
        state = {
          ...state,
          legacy: {
            ...state.legacy,
            [stage.id]: { ...state.legacy[stage.id], cause: stage.expected },
          },
        };
      } else if (stage.type === "acceptance") {
        for (const c of stage.cases) {
          state = {
            ...state,
            acceptance: {
              ...state.acceptance,
              [stage.id]: {
                ...state.acceptance[stage.id],
                drafts: { ...state.acceptance[stage.id].drafts, [c.id]: c.expected },
              },
            },
          };
          state = runAcceptanceCase(stage, state, c.id).state;
        }
      }
      const validated = [...state.validated];
      validated[index] = true;
      state = { ...state, validated, screen: index + 1 };
    }

    const restored = restoreS3State(mission!, { ...state, screen: mission!.stages.length });
    expect(isS3Complete(mission!, restored)).toBe(true);
  });
});
