import { z } from "zod";

const localized = z.object({
  ar: z.string().min(1),
  en: z.string().min(1),
});

const feedbackItem = z.object({
  id: z.string().min(1),
  label: localized,
  feedback: localized.optional(),
  output: localized.optional(),
  seconds: z.number().positive().optional(),
});

const caseItem = z.object({
  id: z.string().min(1),
  input: localized.optional(),
  label: localized.optional(),
  expected: z.string().min(1),
  feedback: localized.optional(),
});

const stageBase = {
  id: z.string().min(1),
  title: localized,
  dialogue: localized,
  instruction: localized,
  hint: localized,
  lessonRefs: z.array(z.string().min(1)).min(1),
};

const scopeStage = z.object({
  ...stageBase,
  interaction: z.literal("scope-builder"),
  options: z.array(feedbackItem).min(2),
  expected: z.array(z.string().min(1)).min(1),
});

const routingStage = z.object({
  ...stageBase,
  interaction: z.literal("route-matching"),
  routes: z.array(z.object({ id: z.string().min(1), label: localized })).min(1),
  cases: z.array(caseItem).min(1),
});

const chainStage = z.object({
  ...stageBase,
  interaction: z.literal("sequence-builder"),
  cards: z.array(feedbackItem).min(2),
  expected: z.array(z.string().min(1)).min(2),
});

const parallelStage = z.object({
  ...stageBase,
  interaction: z.literal("timeline-simulator"),
  tasks: z
    .array(
      z.object({
        id: z.string().min(1),
        label: localized,
        seconds: z.number().positive(),
      }),
    )
    .min(1),
  options: z.array(feedbackItem).min(1),
  expected: z.string().min(1),
});

const orchestrateStage = z.object({
  ...stageBase,
  interaction: z.literal("worker-assignment"),
  workers: z.array(z.object({ id: z.string().min(1), label: localized })).min(1),
  cases: z.array(caseItem).min(1),
  synthesis: localized,
});

const reviewStage = z.object({
  ...stageBase,
  interaction: z.literal("review-loop"),
  draft: localized,
  options: z.array(feedbackItem).min(1),
  expected: z.string().min(1),
  revisedDraft: localized,
  maxRevisions: z.number().int().positive(),
});

const interfaceStage = z.object({
  ...stageBase,
  interaction: z.literal("interface-builder"),
  cases: z.array(caseItem).min(1),
  choices: z.array(z.object({ id: z.string().min(1), label: localized })).min(1),
});

const deliveryStage = z.object({
  ...stageBase,
  interaction: z.literal("acceptance-lab"),
  cases: z.array(caseItem.extend({ label: localized })).min(1),
});

const stageSchema = z.discriminatedUnion("interaction", [
  scopeStage,
  routingStage,
  chainStage,
  parallelStage,
  orchestrateStage,
  reviewStage,
  interfaceStage,
  deliveryStage,
]);

export const section4MissionSchema = z.object({
  id: z.string().min(1),
  version: z.union([z.string(), z.number()]),
  status: z.string().min(1),
  title: localized,
  description: localized,
  intro: localized,
  placement: z.object({
    afterLesson: z.string().min(1),
    publish: z.boolean(),
    reason: z.string().optional(),
  }),
  estimatedMinutes: z.number().positive(),
  stages: z.array(stageSchema).min(1),
  completion: localized,
  engineeringExtensions: localized.optional(),
  ui: z.record(z.string(), localized),
});

export type Section4Mission = z.infer<typeof section4MissionSchema>;
export type Section4Stage = Section4Mission["stages"][number];
export type LocalizedText = z.infer<typeof localized>;

export const LESSON_REF_TO_TITLE: Record<string, string> = {
  "s4-l1": "What is an AI Agent?",
  "s4-l2": "Agentic System Mindset",
  "s4-l3": "Prompt Chaining",
  "s4-l4": "Router",
  "s4-l5": "Parallelization",
  "s4-l6": "Orchestration",
  "s4-l7": "Reviewer Optimizer",
  "s4-l8": "Async",
  "s4-l9": "Gradio",
  "s4-l10": "Practice",
};

export function parseSection4Mission(raw: unknown): Section4Mission {
  return section4MissionSchema.parse(raw);
}

export function pickLocale(text: LocalizedText, locale: string | null | undefined): string {
  return locale === "en" ? text.en : text.ar;
}

export function lessonTitleFromRef(ref: string): string | null {
  return LESSON_REF_TO_TITLE[ref] ?? null;
}
