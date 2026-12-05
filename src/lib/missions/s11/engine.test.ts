import { describe, expect, it } from "vitest";
import {
  createMemory,
  evaluateS11Stage,
  initialS11State,
  isS11Complete,
  restoreS11State,
  runCase,
  runCrew,
  validateEvaluation,
  validateStage,
} from "./engine";
import { getSection11Mission, getSection11MissionValidationError } from "./registry";

const mission = getSection11Mission();

describe("section-11 mission pack", () => {
  it("validates bilingual pack with 9 stages", () => {
    expect(getSection11MissionValidationError()).toBeNull();
    expect(mission).toBeTruthy();
    expect(mission!.stages).toHaveLength(9);
    expect(mission!.placement.afterLesson).toBe("Memory");
  });
});

describe("section-11 reference helpers", () => {
  it("matches pack validate/runCase/memory behavior", () => {
    for (const stage of mission!.stages) {
      expect(validateStage(mission!, stage.id, stage.config.expected)).toBe(true);
      expect(validateStage(mission!, stage.id, null)).toBe(false);
    }
    for (const c of (
      mission!.stages.find((s) => s.kind === "acceptance-console") as Extract<
        (typeof mission.stages)[number],
        { kind: "acceptance-console" }
      >
    ).config.cases) {
      expect(runCase(mission!, c.id)).toBe(true);
    }
    expect(runCase(mission!, "unknown")).toBe(false);
    expect(validateEvaluation({ strengths: "x", weaknesses: "bad", missing_tools: [] })).toBe(
      false,
    );
    expect(runCrew(mission!).salary).toBeNull();
    expect(runCrew(mission!).published).toBe(false);

    const mem = createMemory();
    mem.remember("a", "1", "draft");
    expect(mem.recall("a", "1")).toBe("draft");
    expect(mem.recall("a", "2")).toBeNull();
    mem.remember("a", "1", "approved", true);
    mem.relate("a", "team", "needs", "n8n");
    expect(mem.relation("a", "team")?.target).toBe("n8n");
    expect(mem.relation("b", "team")).toBeNull();
    mem.clearUser("a");
    expect(mem.recall("a", "1")).toBeNull();
    expect(mem.relation("a", "team")).toBeNull();
  });
});

describe("section-11 evaluators", () => {
  it("restores a completed mission by version", () => {
    let state = initialS11State(mission!);
    for (const [index, stage] of mission!.stages.entries()) {
      if (stage.kind === "sequence") state = { ...state, design: [...stage.config.expected] };
      if (stage.kind === "field-builder") state = { ...state, agents: { ...stage.config.expected } };
      if (stage.kind === "schema-builder") state = { ...state, task: { ...stage.config.expected } };
      if (stage.kind === "crew-builder") {
        state = {
          ...state,
          crew: {
            process: stage.config.expected.process,
            tasks: [...stage.config.expected.tasks],
            kickoff: true,
          },
        };
      }
      if (stage.kind === "tool-board") {
        state = {
          ...state,
          tools: {
            agent: stage.config.expected.agent,
            tool: stage.config.expected.tool,
            run: true,
          },
        };
      }
      if (stage.kind === "code-assembly") {
        state = {
          ...state,
          custom: { order: [...stage.config.expected.order], agent: stage.config.expected.agent },
        };
      }
      if (stage.kind === "output-preview") {
        state = { ...state, output: { ...stage.config.expected } };
      }
      if (stage.kind === "memory-lab") {
        state = { ...state, memory: { ...stage.config.expected } };
      }
      if (stage.kind === "acceptance-console") {
        state = { ...state, delivery: [...stage.config.expected] };
      }
      const validated = [...state.validated];
      validated[index] = true;
      state = { ...state, validated, screen: index + 1 };
      expect(evaluateS11Stage(mission!, stage, state).ok).toBe(true);
    }
    const restored = restoreS11State(mission!, { ...state, screen: mission!.stages.length });
    expect(isS11Complete(mission!, restored)).toBe(true);
    expect(restoreS11State(mission!, { ...state, version: "999" }).screen).toBe(-1);
  });
});
