import { describe, expect, it } from "vitest";
import lecture1Ar from "@/data/missions/lecture-1.ar.json";
import lecture1En from "@/data/missions/lecture-1.en.json";
import {
  evaluateStep,
  fitMetrics,
  initialState,
  isComplete,
  modelMetrics,
  restoreState,
  sampleToken,
  tokenProbabilities,
} from "./engine";
import { parseMissionPack } from "./schema";
import { getMissionForLesson, getMissionValidationErrors } from "./registry";

const mission = parseMissionPack(lecture1Ar);
const missionEn = parseMissionPack(lecture1En);

describe("mission packs", () => {
  it("validates both locale packs", () => {
    expect(getMissionValidationErrors()).toEqual([]);
  });

  it("matches the synthetic 1.6 mission lesson titles", () => {
    expect(getMissionForLesson("Let's Learn More About AI!", "المهمة", "ar")?.id).toBe(
      "lecture-1-first-client",
    );
    expect(getMissionForLesson("Let's Learn More About AI!", "Mission", "en")?.id).toBe(
      "lecture-1-first-client",
    );
    expect(getMissionForLesson("Let's Learn More About AI!", "LLMs Models", "ar")).toBeNull();
    expect(getMissionForLesson("Other", "المهمة", "ar")).toBeNull();
  });

  it("keeps AR/EN ids and numeric values in parity", () => {
    expect(mission.id).toBe(missionEn.id);
    expect(mission.version).toBe(missionEn.version);
    expect(mission.stepIds).toEqual(missionEn.stepIds);
    for (let i = 0; i < mission.steps.length; i++) {
      const ar = mission.steps[i];
      const en = missionEn.steps[i];
      expect(ar.id).toBe(en.id);
      if (ar.id === "fit" && en.id === "fit") {
        expect(ar.dataset).toEqual(en.dataset);
        expect(ar.successThresholdMae).toBe(en.successThresholdMae);
        expect(ar.parameterM).toEqual(en.parameterM);
        expect(ar.parameterK).toEqual(en.parameterK);
        expect(ar.newArea).toBe(en.newArea);
      }
      if (ar.id === "generation" && en.id === "generation") {
        expect(ar.correctOrder).toEqual(en.correctOrder);
        expect(ar.initialOrder).toEqual(en.initialOrder);
        expect(ar.samplingDemo.logits).toEqual(en.samplingDemo.logits);
        expect(ar.samplingDemo.draws).toEqual(en.samplingDemo.draws);
        expect(ar.samplingDemo.temperature).toEqual(en.samplingDemo.temperature);
      }
      if (ar.id === "prompt" && en.id === "prompt") {
        expect(ar.requiredCardIds).toEqual(en.requiredCardIds);
        expect(ar.forbiddenCardIds).toEqual(en.forbiddenCardIds);
        expect(ar.cards.map((c) => c.id)).toEqual(en.cards.map((c) => c.id));
      }
      if (ar.id === "model" && en.id === "model") {
        expect(ar.requirements).toEqual(en.requirements);
        expect(ar.models.map((m) => ({ ...m, name: undefined }))).toEqual(
          en.models.map((m) => ({ ...m, name: undefined })),
        );
      }
      expect(ar.reviews.map((r) => ({ ...r, topic: undefined }))).toEqual(
        en.reviews.map((r) => ({ ...r, topic: undefined })),
      );
    }
  });
});

describe("fitMetrics", () => {
  it("matches expected MAE for starter and passing pairs", () => {
    const bad = fitMetrics(mission, { m: -70, k: 1 });
    expect(bad).not.toBeNull();
    expect(bad!.mae).toBeCloseTo(23.3333, 3);

    const good = fitMetrics(mission, { m: 10, k: 0.7 });
    expect(good).not.toBeNull();
    expect(good!.mae).toBeCloseTo(9.6667, 3);
    expect(good!.mae).toBeLessThanOrEqual(12);
  });

  it("rejects NaN and out-of-range values", () => {
    expect(fitMetrics(mission, { m: Number.NaN, k: 0.7 })).toBeNull();
    expect(fitMetrics(mission, { m: -101, k: 0.7 })).toBeNull();
    expect(fitMetrics(mission, { m: 10, k: 2 })).toBeNull();
  });

  it("accepts more than one passing pair", () => {
    const a = evaluateStep(mission, { ...initialState(mission), m: 10, k: 0.7 }, 1);
    const b = evaluateStep(mission, { ...initialState(mission), m: 20, k: 0.6 }, 1);
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
  });
});

describe("modelMetrics", () => {
  it("fails text on images, small on context, passes vision within budget", () => {
    const text = modelMetrics(mission, "text")!;
    expect(text.imagesOk).toBe(false);

    const small = modelMetrics(mission, "small")!;
    expect(small.contextOk).toBe(false);

    const vision = modelMetrics(mission, "vision")!;
    expect(vision.imagesOk).toBe(true);
    expect(vision.contextOk).toBe(true);
    expect(vision.cost).toBeCloseTo(0.036, 6);
    expect(vision.budgetOk).toBe(true);
  });

  it("fails budget when lowered to 0.03", () => {
    const patched = structuredClone(mission);
    const modelStep = patched.steps.find((s) => s.id === "model");
    if (!modelStep || modelStep.id !== "model") throw new Error("missing model step");
    modelStep.requirements.budgetUsdPerRequest = 0.03;
    const vision = modelMetrics(patched, "vision")!;
    expect(vision.cost).toBeCloseTo(0.036, 6);
    expect(vision.budgetOk).toBe(false);
    const evalResult = evaluateStep(patched, { ...initialState(patched), modelId: "vision" }, 4);
    expect(evalResult.ok).toBe(false);
  });
});

describe("generation step", () => {
  it("requires correct order and one sample", () => {
    const base = initialState(mission);
    expect(evaluateStep(mission, base, 2).ok).toBe(false);

    const ordered = {
      ...base,
      order: ["tokens", "process", "sample", "append"],
      samples: 0,
    };
    expect(evaluateStep(mission, ordered, 2).ok).toBe(false);

    const sampled = { ...ordered, samples: 1 };
    expect(evaluateStep(mission, sampled, 2).ok).toBe(true);
  });

  it("samples with stable softmax", () => {
    const probs = tokenProbabilities(mission, 0.7);
    expect(probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 8);
    const sample = sampleToken(mission, { temperature: 0.7, samples: 0 });
    expect(sample.token).toBeTruthy();
    expect(sample.nextSamples).toBe(1);
  });
});

describe("prompt step", () => {
  it("rejects invent/poem/missing required and accepts exact set", () => {
    const base = initialState(mission);
    expect(evaluateStep(mission, { ...base, promptCards: ["role", "context", "task", "format", "invent"] }, 3).ok).toBe(
      false,
    );
    expect(evaluateStep(mission, { ...base, promptCards: ["role", "context", "task", "format", "poem"] }, 3).ok).toBe(
      false,
    );
    expect(evaluateStep(mission, { ...base, promptCards: ["role", "context", "task"] }, 3).ok).toBe(false);
    expect(evaluateStep(mission, { ...base, promptCards: ["role", "context", "task", "format"] }, 3).ok).toBe(true);
  });
});

describe("restoreState / completion", () => {
  it("resets on version mismatch and recomputes validated", () => {
    const base = initialState(mission);
    const restored = restoreState(mission, { ...base, version: "9.9.9", m: 10, k: 0.7 });
    expect(restored.m).toBe(base.m);

    const good = restoreState(mission, {
      ...base,
      m: 10,
      k: 0.7,
      routes: { commission: "rules", estimate: "ml", advert: "llm" },
      order: ["tokens", "process", "sample", "append"],
      samples: 1,
      promptCards: ["role", "context", "task", "format"],
      modelId: "vision",
      validated: [true, true, true, true, true],
      screen: 5,
    });
    expect(good.validated.every(Boolean)).toBe(true);
    expect(isComplete(mission, good)).toBe(true);
  });

  it("drops invalid prompt cards and clamped temperature", () => {
    const restored = restoreState(mission, {
      ...initialState(mission),
      promptCards: ["role", "nope"],
      temperature: 99,
      order: ["broken"],
    });
    expect(restored.promptCards).toEqual(["role"]);
    expect(restored.temperature).toBeLessThanOrEqual(1.8);
    expect(restored.order).toEqual(initialState(mission).order);
  });
});
