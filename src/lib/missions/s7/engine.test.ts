import { describe, expect, it } from "vitest";
import {
  answer,
  chunks,
  evaluateS7Stage,
  initialS7State,
  isS7Complete,
  restoreS7State,
  search,
  validateStage,
  vectorRank,
  rerank,
} from "./engine";
import { getSection7Mission, getSection7MissionValidationError } from "./registry";

const mission = getSection7Mission();

describe("section-7 mission pack", () => {
  it("validates bilingual pack with 8 stages", () => {
    expect(getSection7MissionValidationError()).toBeNull();
    expect(mission).toBeTruthy();
    expect(mission!.stages).toHaveLength(8);
    expect(mission!.placement.afterLesson).toBe("How Vector Database Works");
  });
});

describe("section-7 reference helpers", () => {
  it("matches pack validate cases", () => {
    expect(validateStage(mission!, "goal", ["retrieve", "augment", "generate"])).toBe(true);
    expect(
      validateStage(mission!, "metadata", {
        region: "EG",
        date: "2026-06-01",
        source: answer(mission!, "EG", "2026-06-01", "refund").source,
      }),
    ).toBe(true);
    expect(validateStage(mission!, "fixed", { size: 8, overlap: 2 })).toBe(true);
    expect(validateStage(mission!, "fixed", { size: 2, overlap: 0 })).toBe(false);
    expect(() => chunks(mission!.fixtures.chunkText, 4, 4)).toThrow();
    expect(
      validateStage(mission!, "semantic", {
        s1: "refund",
        s2: "refund",
        s3: "shipping",
        s4: "shipping",
      }),
    ).toBe(true);
    expect(search(mission!, "keyword")[0]).toBe("s4");
    expect(search(mission!, "semantic")[0]).toBe("p2");
    expect(
      validateStage(mission!, "search", {
        compared: ["keyword", "semantic", "hybrid"],
        mode: "hybrid",
        weight: 0.8,
      }),
    ).toBe(true);
    expect(validateStage(mission!, "vector", vectorRank(mission!).slice(0, 2))).toBe(true);
    expect(rerank(mission!, 2)).toBeNull();
    expect(rerank(mission!, 3)).toBe("p2");
    expect(validateStage(mission!, "rerank", { k: 3, selected: "p2" })).toBe(true);

    const delivery = Object.fromEntries(
      mission!.fixtures.tests.map((t) => [t.id, t.expected]),
    );
    expect(validateStage(mission!, "delivery", delivery)).toBe(true);
  });
});

describe("section-7 evaluators", () => {
  it("restores a completed mission by version", () => {
    let state = initialS7State(mission!);
    for (const [index, stage] of mission!.stages.entries()) {
      if (stage.interaction === "order") {
        state = { ...state, order: { ...state.order, [stage.id]: [...stage.expected] } };
      } else if (stage.interaction === "filter") {
        state = {
          ...state,
          filter: {
            ...state.filter,
            [stage.id]: { region: "EG", date: "2026-06-01", source: "p2" },
          },
        };
      } else if (stage.interaction === "chunk") {
        state = { ...state, chunk: { ...state.chunk, [stage.id]: { size: 8, overlap: 2 } } };
      } else if (stage.interaction === "group") {
        state = {
          ...state,
          group: {
            ...state.group,
            [stage.id]: { s1: "refund", s2: "refund", s3: "shipping", s4: "shipping" },
          },
        };
      } else if (stage.interaction === "search") {
        state = {
          ...state,
          search: {
            ...state.search,
            [stage.id]: {
              mode: "hybrid",
              weight: 0.8,
              compared: ["keyword", "semantic", "hybrid"],
            },
          },
        };
      } else if (stage.interaction === "vector") {
        state = {
          ...state,
          vector: { ...state.vector, [stage.id]: vectorRank(mission!).slice(0, 2) },
        };
      } else if (stage.interaction === "rerank") {
        state = {
          ...state,
          rerank: { ...state.rerank, [stage.id]: { k: 3, selected: "p2" } },
        };
      } else if (stage.interaction === "test") {
        state = {
          ...state,
          delivery: {
            ...state.delivery,
            [stage.id]: Object.fromEntries(
              mission!.fixtures.tests.map((t) => [t.id, t.expected]),
            ),
          },
        };
      }
      const validated = [...state.validated];
      validated[index] = true;
      state = { ...state, validated, screen: index + 1 };
      expect(evaluateS7Stage(mission!, stage, state).ok).toBe(true);
    }

    const restored = restoreS7State(mission!, { ...state, screen: mission!.stages.length });
    expect(isS7Complete(mission!, restored)).toBe(true);
    expect(restoreS7State(mission!, { ...state, version: "999" }).screen).toBe(-1);
  });
});
