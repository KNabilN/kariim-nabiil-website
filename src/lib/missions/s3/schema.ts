import { z } from "zod";

const localized = z.object({
  ar: z.string().min(1),
  en: z.string().min(1),
});

const itemSchema = z.object({
  id: z.string().min(1),
  label: localized,
});

const reviewSchema = z.object({
  startSeconds: z.number().nonnegative(),
  endSeconds: z.number().positive(),
  sourceCueStart: z.number().optional(),
  sourceCueEnd: z.number().optional(),
});

const stageBase = {
  id: z.string().min(1),
  lesson: z.string().min(1),
  reviewQuestionId: z.string().optional(),
  title: localized,
  dialogue: localized,
  instruction: localized,
  hint: localized,
  success: localized,
  incorrect: localized,
  review: reviewSchema,
};

const orderStageSchema = z.object({
  ...stageBase,
  type: z.literal("order"),
  items: z.array(itemSchema).min(2),
  expected: z.array(z.string().min(1)).min(2),
  fixture: z.string().optional(),
});

const matchStageSchema = z.object({
  ...stageBase,
  type: z.literal("match"),
  items: z.array(itemSchema).min(1),
  expected: z.record(z.string(), z.string()),
  targets: z.array(itemSchema).min(1),
  engineeringExtension: z.boolean().optional(),
});

const legacyTraceStageSchema = z.object({
  ...stageBase,
  type: z.literal("legacyTrace"),
  cases: z
    .array(
      z.object({
        id: z.string().min(1),
        request: z.union([z.string(), z.number()]),
        x: z.number(),
        y: z.number(),
      }),
    )
    .min(1),
  options: z.array(itemSchema).min(1),
  expected: z.string().min(1),
});

const fieldsStageSchema = z.object({
  ...stageBase,
  type: z.literal("fields"),
  fields: z
    .array(
      z.object({
        id: z.string().min(1),
        label: localized,
        options: z.array(itemSchema).min(1),
      }),
    )
    .min(1),
  expected: z.record(z.string(), z.string()),
});

const acceptanceStageSchema = z.object({
  ...stageBase,
  type: z.literal("acceptance"),
  cases: z
    .array(
      z.object({
        id: z.string().min(1),
        input: localized,
        response: z.string(),
        expected: z.string().min(1),
      }),
    )
    .min(1),
  engineeringExtension: z.boolean().optional(),
});

const stageSchema = z.discriminatedUnion("type", [
  orderStageSchema,
  matchStageSchema,
  legacyTraceStageSchema,
  fieldsStageSchema,
  acceptanceStageSchema,
]);

export const section3MissionSchema = z.object({
  id: z.string().min(1),
  version: z.union([z.string(), z.number()]),
  status: z.string().min(1),
  title: localized,
  intro: localized,
  placement: z.object({
    afterLesson: z.string().min(1),
    publish: z.boolean(),
    reason: z.string().optional(),
  }),
  estimatedMinutes: z.number().positive(),
  stages: z.array(stageSchema).min(1),
  completion: localized,
  ui: z.record(z.string(), localized),
});

export type Section3Mission = z.infer<typeof section3MissionSchema>;
export type Section3Stage = Section3Mission["stages"][number];
export type LocalizedText = z.infer<typeof localized>;

export function parseSection3Mission(raw: unknown): Section3Mission {
  return section3MissionSchema.parse(raw);
}

export function pickLocale(text: LocalizedText, locale: string | null | undefined): string {
  return locale === "en" ? text.en : text.ar;
}

export function formatDisplayRange(startSeconds: number, endSeconds: number): string {
  const fmt = (s: number) => {
    const total = Math.max(0, Math.floor(s));
    const m = Math.floor(total / 60);
    const sec = total % 60;
    return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };
  return `${fmt(startSeconds)}–${fmt(endSeconds)}`;
}

/** Map mission lesson labels like "3.4 LLM Flow Control - Part 3" to website title. */
export function websiteLessonTitleFromMissionLabel(label: string): string {
  return label.replace(/^\d+\.\d+\s+/, "").trim();
}
