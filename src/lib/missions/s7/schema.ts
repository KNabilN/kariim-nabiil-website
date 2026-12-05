import { z } from "zod";

const localized = z.object({
  ar: z.string().min(1),
  en: z.string().min(1),
});

const optionSchema = z.object({
  id: z.string().min(1),
  label: localized,
});

const stageBase = {
  id: z.string().min(1),
  title: localized,
  instructions: localized,
  hint: localized,
  success: localized,
  failure: localized,
  reviewLesson: z.string().min(1),
  options: z.array(optionSchema),
};

const orderStage = z.object({
  ...stageBase,
  interaction: z.literal("order"),
  expected: z.array(z.string().min(1)).min(2),
});

const filterStage = z.object({
  ...stageBase,
  interaction: z.literal("filter"),
  expected: z.string().min(1),
});

const chunkStage = z.object({
  ...stageBase,
  interaction: z.literal("chunk"),
  expected: z.null(),
});

const groupStage = z.object({
  ...stageBase,
  interaction: z.literal("group"),
  expected: z.record(z.string(), z.string()),
});

const searchStage = z.object({
  ...stageBase,
  interaction: z.literal("search"),
  expected: z.null(),
});

const vectorStage = z.object({
  ...stageBase,
  interaction: z.literal("vector"),
  expected: z.array(z.string().min(1)).min(1),
});

const rerankStage = z.object({
  ...stageBase,
  interaction: z.literal("rerank"),
  expected: z.null(),
});

const testStage = z.object({
  ...stageBase,
  interaction: z.literal("test"),
  expected: z.null(),
});

const stageSchema = z.discriminatedUnion("interaction", [
  orderStage,
  filterStage,
  chunkStage,
  groupStage,
  searchStage,
  vectorStage,
  rerankStage,
  testStage,
]);

const documentSchema = z.object({
  id: z.string().min(1),
  region: z.string().min(1),
  effective: z.string().min(1),
  superseded: z.string().nullable(),
  text: localized,
  vector: z.array(z.number()).min(1),
});

const fixturesSchema = z.object({
  documents: z.array(documentSchema).min(1),
  chunkText: z.string().min(1),
  chunkPhrase: z.string().min(1),
  semanticSentences: z
    .array(z.object({ id: z.string().min(1), text: localized }))
    .min(1),
  searchScores: z.record(
    z.string(),
    z.object({ keyword: z.number(), semantic: z.number() }),
  ),
  queryVector: z.array(z.number()).min(1),
  initialRank: z.array(z.string().min(1)).min(1),
  tests: z
    .array(
      z.object({
        id: z.string().min(1),
        region: z.string().min(1),
        date: z.string().min(1),
        topic: z.string().min(1),
        expected: z.string().nullable(),
      }),
    )
    .min(1),
});

export const section7MissionSchema = z.object({
  id: z.string().min(1),
  version: z.union([z.string(), z.number()]),
  status: z.string().min(1),
  section: z.number().optional(),
  title: localized,
  intro: localized,
  completion: localized,
  placement: z.object({
    afterLesson: z.string().min(1),
    publish: z.boolean(),
    reason: z.string().optional(),
  }),
  estimatedMinutes: z.number().positive(),
  stages: z.array(stageSchema).min(1),
  fixtures: fixturesSchema,
  ui: z.record(z.string(), localized),
});

export type Section7Mission = z.infer<typeof section7MissionSchema>;
export type Section7Stage = Section7Mission["stages"][number];
export type LocalizedText = z.infer<typeof localized>;

export function parseSection7Mission(raw: unknown): Section7Mission {
  return section7MissionSchema.parse(raw);
}

export function pickLocale(text: LocalizedText, locale: string | null | undefined): string {
  return locale === "en" ? text.en : text.ar;
}

export function websiteLessonTitleFromReviewLesson(label: string): string {
  return label.replace(/^\d+\.\d+\s+/, "").trim();
}
