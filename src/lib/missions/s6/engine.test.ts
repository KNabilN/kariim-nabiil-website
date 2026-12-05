import { describe, expect, it } from "vitest";
import {
  checkStage,
  evaluateS6Stage,
  initialS6State,
  isS6Complete,
  restoreS6State,
  runCaseSimulation,
  simulate,
} from "./engine";
import { getSection6Mission, getSection6MissionValidationError } from "./registry";

const mission = getSection6Mission();

describe("section-6 mission pack", () => {
  it("validates bilingual pack with 7 stages and 8 cases", () => {
    expect(getSection6MissionValidationError()).toBeNull();
    expect(mission).toBeTruthy();
    expect(mission!.stages).toHaveLength(7);
    expect(mission!.cases).toHaveLength(8);
    expect(mission!.placement.afterLesson).toBe("Push Notification Project");
  });
});

describe("section-6 reference helpers", () => {
  it("checks select/order stages and simulate fixtures", () => {
    for (const stage of mission!.stages.filter((s) => s.kind !== "cases")) {
      expect(checkStage(stage, stage.expected)).toBe(true);
      expect(checkStage(stage, [])).toBe(false);
    }
    for (const c of mission!.cases) {
      const first = simulate(c.call, c.consent, []);
      expect(first.status).toBe(c.expected);
      if (c.id === "duplicate") {
        expect(simulate(c.call, c.consent, first.log).status).toBe("duplicate");
      }
    }
  });
});

describe("section-6 evaluators", () => {
  it("requires all project/delivery cases completed", () => {
    const stage = mission!.stages.find((s) => s.id === "project")!;
    let state = initialS6State(mission!);
    expect(evaluateS6Stage(mission!, stage, state).messageKey).toBe("empty");

    for (const c of mission!.cases.filter((item) => item.stage === "project")) {
      const ran = runCaseSimulation(c, state, c.expected);
      expect(ran.matched).toBe(true);
      state = ran.state;
    }
    expect(evaluateS6Stage(mission!, stage, state).ok).toBe(true);
  });

  it("requires duplicate replay prediction", () => {
    const c = mission!.cases.find((item) => item.id === "duplicate")!;
    let state = initialS6State(mission!);
    const first = runCaseSimulation(c, state, "recorded");
    expect(first.matched).toBe(false);
    expect(first.state.cases.delivery.duplicate.phase).toBe("replay");
    state = first.state;
    const second = runCaseSimulation(c, state, "duplicate");
    expect(second.matched).toBe(true);
    expect(second.state.cases.delivery.duplicate.completed).toBe(true);
  });

  it("restores completed mission by version", () => {
    let state = initialS6State(mission!);
    for (const [index, stage] of mission!.stages.entries()) {
      if (stage.kind === "select-many") {
        state = { ...state, select: { ...state.select, [stage.id]: [...stage.expected] } };
      } else if (stage.kind === "order") {
        state = { ...state, order: { ...state.order, [stage.id]: [...stage.expected] } };
      } else {
        for (const c of mission!.cases.filter((item) => item.stage === stage.id)) {
          if (c.id === "duplicate") {
            state = runCaseSimulation(c, state, "recorded").state;
            state = runCaseSimulation(c, state, "duplicate").state;
          } else {
            state = runCaseSimulation(c, state, c.expected).state;
          }
        }
      }
      const validated = [...state.validated];
      validated[index] = true;
      state = { ...state, validated, screen: index + 1 };
    }
    const restored = restoreS6State(mission!, { ...state, screen: mission!.stages.length });
    expect(isS6Complete(mission!, restored)).toBe(true);
    expect(restoreS6State(mission!, { ...state, version: "999" }).screen).toBe(-1);
  });
});
