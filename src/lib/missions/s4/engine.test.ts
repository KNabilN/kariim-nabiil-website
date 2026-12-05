import { describe, expect, it } from "vitest";
import {
  applyReviewAction,
  evaluateS4Stage,
  initialS4State,
  isS4Complete,
  review,
  runDeliveryFixture,
  runFixture,
  runParallelSimulation,
  schedule,
  restoreS4State,
} from "./engine";
import { getSection4Mission, getSection4MissionValidationError } from "./registry";

const mission = getSection4Mission();

describe("section-4 mission pack", () => {
  it("validates bilingual pack with 8 stages", () => {
    expect(getSection4MissionValidationError()).toBeNull();
    expect(mission).toBeTruthy();
    expect(mission!.stages).toHaveLength(8);
    expect(mission!.stages.map((s) => s.interaction)).toEqual([
      "scope-builder",
      "route-matching",
      "sequence-builder",
      "timeline-simulator",
      "worker-assignment",
      "review-loop",
      "interface-builder",
      "acceptance-lab",
    ]);
    expect(mission!.placement.afterLesson).toBe("Practice");
    expect(mission!.placement.publish).toBe(false);
  });
});

describe("section-4 reference helpers", () => {
  it("matches schedule/review/fixture reference behavior", () => {
    const parallel = mission!.stages.find((s) => s.interaction === "timeline-simulator")!;
    if (parallel.interaction !== "timeline-simulator") throw new Error("expected parallel");
    expect(schedule(parallel.tasks, "sequential").seconds).toBe(12);
    expect(schedule(parallel.tasks, "concurrent").seconds).toBe(5);
    expect(review(["amplify", "amplify", "repair"]).status).toBe("needs_review");
    expect(review(["approve"]).status).toBe("not_approved");
    expect(review(["amplify", "repair"]).status).toBe("approved");
    expect(runFixture("unrelated").workers).toBe(0);
    expect(runFixture("missing").status).toBe("incomplete");
  });
});

describe("section-4 evaluators", () => {
  it("accepts exact scope set", () => {
    const stage = mission!.stages.find((s) => s.id === "scope")!;
    const base = initialS4State(mission!);
    expect(evaluateS4Stage(stage, base).messageKey).toBe("empty");
    const good = { ...base, scope: { ...base.scope, scope: ["research", "copy", "timeline"] } };
    expect(evaluateS4Stage(stage, good).ok).toBe(true);
    const bad = { ...base, scope: { ...base.scope, scope: ["copy", "copy", "research"] } };
    expect(evaluateS4Stage(stage, bad).ok).toBe(false);
  });

  it("requires concurrent timeline run", () => {
    const stage = mission!.stages.find((s) => s.id === "parallel")!;
    if (stage.interaction !== "timeline-simulator") throw new Error("expected parallel");
    let state = initialS4State(mission!);
    state = {
      ...state,
      parallel: { ...state.parallel, parallel: { ...state.parallel.parallel, mode: "concurrent" } },
    };
    expect(evaluateS4Stage(stage, state).messageKey).toBe("empty");
    state = runParallelSimulation(stage, state);
    expect(evaluateS4Stage(stage, state).ok).toBe(true);
  });

  it("approves after repair review action", () => {
    const stage = mission!.stages.find((s) => s.id === "review")!;
    if (stage.interaction !== "review-loop") throw new Error("expected review");
    let state = initialS4State(mission!);
    state = applyReviewAction(stage, state, "repair");
    expect(evaluateS4Stage(stage, state).ok).toBe(true);
  });

  it("requires delivery run + verify for all fixtures", () => {
    const stage = mission!.stages.find((s) => s.id === "delivery")!;
    if (stage.interaction !== "acceptance-lab") throw new Error("expected delivery");
    let state = initialS4State(mission!);
    for (const c of stage.cases) {
      state = runDeliveryFixture(stage, state, c.id);
      state = {
        ...state,
        delivery: {
          ...state.delivery,
          delivery: {
            ...state.delivery.delivery,
            [c.id]: { ...state.delivery.delivery[c.id], verified: true },
          },
        },
      };
    }
    expect(evaluateS4Stage(stage, state).ok).toBe(true);
  });

  it("restores validated progress by version", () => {
    const base = initialS4State(mission!);
    expect(restoreS4State(mission!, { ...base, version: "999" }).screen).toBe(-1);

    let state = initialS4State(mission!);
    for (const [index, stage] of mission!.stages.entries()) {
      if (stage.interaction === "scope-builder") {
        state = { ...state, scope: { ...state.scope, [stage.id]: [...stage.expected] } };
      } else if (stage.interaction === "route-matching" || stage.interaction === "interface-builder") {
        const map = Object.fromEntries(stage.cases.map((c) => [c.id, c.expected]));
        state =
          stage.interaction === "route-matching"
            ? { ...state, routing: { ...state.routing, [stage.id]: map } }
            : { ...state, iface: { ...state.iface, [stage.id]: map } };
      } else if (stage.interaction === "sequence-builder") {
        state = { ...state, chain: { ...state.chain, [stage.id]: [...stage.expected] } };
      } else if (stage.interaction === "timeline-simulator") {
        state = {
          ...state,
          parallel: {
            ...state.parallel,
            [stage.id]: { mode: "concurrent", ran: false, bars: [], seconds: 0 },
          },
        };
        state = runParallelSimulation(stage, state);
      } else if (stage.interaction === "worker-assignment") {
        state = {
          ...state,
          orchestrate: {
            ...state.orchestrate,
            [stage.id]: {
              assignments: Object.fromEntries(stage.cases.map((c) => [c.id, c.expected])),
              completed: stage.cases.map((c) => c.id),
              synthesized: true,
            },
          },
        };
      } else if (stage.interaction === "review-loop") {
        state = applyReviewAction(stage, state, "repair");
      } else if (stage.interaction === "acceptance-lab") {
        for (const c of stage.cases) {
          state = runDeliveryFixture(stage, state, c.id);
          state = {
            ...state,
            delivery: {
              ...state.delivery,
              [stage.id]: {
                ...state.delivery[stage.id],
                [c.id]: { ...state.delivery[stage.id][c.id], verified: true },
              },
            },
          };
        }
      }
      const validated = [...state.validated];
      validated[index] = true;
      state = { ...state, validated, screen: index + 1 };
    }

    const restored = restoreS4State(mission!, { ...state, screen: mission!.stages.length });
    expect(isS4Complete(mission!, restored)).toBe(true);
  });
});
