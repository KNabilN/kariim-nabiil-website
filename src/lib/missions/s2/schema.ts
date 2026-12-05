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

const orderStageSchema = z.object({
  id: z.string().min(1),
  lesson: z.string().min(1),
  reviewQuestionId: z.string().optional(),
  title: localized,
  dialogue: localized,
  instruction: localized,
  type: z.literal("order"),
  items: z.array(itemSchema).min(2),
  expected: z.array(z.string().min(1)).min(2),
  hint: localized,
  success: localized,
  incorrect: localized,
  review: reviewSchema,
});

const multiStageSchema = z.object({
  id: z.string().min(1),
  lesson: z.string().min(1),
  reviewQuestionId: z.string().optional(),
  title: localized,
  dialogue: localized,
  instruction: localized,
  type: z.literal("multi"),
  items: z.array(itemSchema).min(2),
  expected: z.array(z.string().min(1)).min(1),
  hint: localized,
  success: localized,
  incorrect: localized,
  review: reviewSchema,
});

const matchStageSchema = z.object({
  id: z.string().min(1),
  lesson: z.string().min(1),
  reviewQuestionId: z.string().optional(),
  title: localized,
  dialogue: localized,
  instruction: localized,
  type: z.literal("match"),
  items: z.array(itemSchema).min(1),
  expected: z.record(z.string(), z.string()),
  targets: z.array(itemSchema).min(1),
  hint: localized,
  success: localized,
  incorrect: localized,
  review: reviewSchema,
});

const stageSchema = z.discriminatedUnion("type", [
  orderStageSchema,
  multiStageSchema,
  matchStageSchema,
]);

export const section2MissionSchema = z.object({
  id: z.string().min(1),
  version: z.union([z.string(), z.number()]),
  status: z.string().min(1),
  title: localized,
  intro: localized,
  fixture: z.object({
    cv: localized,
    fictional: z.boolean(),
  }),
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

export type Section2Mission = z.infer<typeof section2MissionSchema>;
export type Section2Stage = Section2Mission["stages"][number];
export type LocalizedText = z.infer<typeof localized>;

export function parseSection2Mission(raw: unknown): Section2Mission {
  return section2MissionSchema.parse(raw);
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

/** Map mission lesson labels like "2.2 Programming Basics" to website title "Programming Basics". */
export function websiteLessonTitleFromMissionLabel(label: string): string {
  return label.replace(/^\d+\.\d+\s+/, "").trim();
}
