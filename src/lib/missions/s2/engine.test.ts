import { describe, expect, it } from "vitest";
import {
  evaluateS2Stage,
  initialS2State,
  isS2Complete,
  restoreS2State,
} from "./engine";
import { getSection2Mission, getSection2MissionValidationError } from "./registry";
import { websiteLessonTitleFromMissionLabel } from "./schema";

const mission = getSection2Mission();

describe("section-2 mission pack", () => {
  it("validates bilingual pack with 7 stages", () => {
    expect(getSection2MissionValidationError()).toBeNull();
    expect(mission).toBeTruthy();
    expect(mission!.stages).toHaveLength(7);
    expect(mission!.stages.map((s) => s.type)).toEqual([
      "order",
      "match",
      "order",
      "multi",
      "match",
      "multi",
      "match",
    ]);
  });

  it("maps mission lesson labels to website titles", () => {
    expect(websiteLessonTitleFromMissionLabel("2.7 AI Generated Code")).toBe("AI Generated Code");
    expect(websiteLessonTitleFromMissionLabel("Programming Basics")).toBe("Programming Basics");
  });
});

describe("section-2 evaluators", () => {
  it("accepts correct order and rejects wrong/empty", () => {
    const flow = mission!.stages[0];
    const base = initialS2State(mission!);
    expect(evaluateS2Stage(flow, base).ok).toBe(false);
    const good = {
      ...base,
      order: { ...base.order, flow: ["read", "question", "messages", "request", "display"] },
    };
    expect(evaluateS2Stage(flow, good).ok).toBe(true);
    const bad = {
      ...base,
      order: { ...base.order, flow: ["display", "read", "question", "messages", "request"] },
    };
    expect(evaluateS2Stage(flow, bad).ok).toBe(false);
  });

  it("accepts exact multi sets and flags missing/extra", () => {
    const colab = mission!.stages.find((s) => s.id === "colab")!;
    const base = initialS2State(mission!);
    const good = {
      ...base,
      multi: { ...base.multi, colab: ["secret", "read", "install", "upload"] },
    };
    expect(evaluateS2Stage(colab, good).ok).toBe(true);
    const extra = {
      ...base,
      multi: { ...base.multi, colab: ["secret", "read", "install", "upload", "print"] },
    };
    const result = evaluateS2Stage(colab, extra);
    expect(result.ok).toBe(false);
    expect(result.wrongIds).toContain("print");
  });

  it("accepts match maps and rejects incomplete", () => {
    const api = mission!.stages.find((s) => s.id === "api")!;
    const base = initialS2State(mission!);
    expect(evaluateS2Stage(api, base).messageKey).toBe("empty");
    const good = {
      ...base,
      match: {
        ...base.match,
        api: { method: "method", endpoint: "endpoint", auth: "headers", payload: "body" },
      },
    };
    expect(evaluateS2Stage(api, good).ok).toBe(true);
  });

  it("restores by version and recomputes validated", () => {
    const base = initialS2State(mission!);
    const mismatch = restoreS2State(mission!, { ...base, version: "999" });
    expect(mismatch.order.flow).not.toEqual(["read", "question", "messages", "request", "display"]);

    const complete = {
      ...base,
      order: {
        flow: ["read", "question", "messages", "request", "display"],
        environment: ["init", "sync", "add", "run"],
      },
      multi: {
        colab: ["secret", "read", "install", "upload"],
        review: ["env", "provider", "raise", "deps"],
      },
      match: {
        python: {
          name: "string",
          skills: "list",
          profile: "dictionary",
          active: "boolean",
        },
        api: { method: "method", endpoint: "endpoint", auth: "headers", payload: "body" },
        test: { known: "skills", unknown: "missing", exit: "stop" },
      },
      validated: [true, true, true, true, true, true, true],
      screen: 7,
    };
    const restored = restoreS2State(mission!, complete);
    expect(isS2Complete(mission!, restored)).toBe(true);
  });
});
