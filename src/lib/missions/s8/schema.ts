import { z } from "zod";

const localized = z.object({
  ar: z.string().min(1),
  en: z.string().min(1),
});

const stageBase = {
  id: z.string().min(1),
  title: localized,
  dialogue: localized,
  instruction: localized,
  hint: localized,
  success: localized,
  failure: localized,
  lesson: z.string().min(1),
};

const parserCompare = z.object({
  ...stageBase,
  kind: z.literal("parser-compare"),
  config: z.object({
    source: localized,
    options: z
      .array(z.object({ id: z.string().min(1), text: localized }))
      .min(1),
    expected: z.string().min(1),
  }),
});

const sequence = z.object({
  ...stageBase,
  kind: z.literal("sequence"),
  config: z.object({
    items: z.array(z.object({ id: z.string().min(1), label: localized })).min(2),
    expected: z.array(z.string().min(1)).min(2),
  }),
});

const retrievalLab = z.object({
  ...stageBase,
  kind: z.literal("retrieval-lab"),
  config: z.object({
    query: localized,
    minK: z.number().int().positive(),
    maxK: z.number().int().positive(),
    expectedEvidence: z.string().min(1),
  }),
});

const chunkCompare = z.object({
  ...stageBase,
  kind: z.literal("chunk-compare"),
  config: z.object({
    options: z.array(z.object({ id: z.string().min(1), label: localized })).min(1),
    expected: z.string().min(1),
  }),
});

const jsonInspector = z.object({
  ...stageBase,
  kind: z.literal("json-inspector"),
  config: z.object({
    input: z.object({
      sections: z.array(
        z.object({
          section: z.string(),
          content: z.unknown(),
        }),
      ),
    }),
    expectedIds: z.array(z.string().min(1)).min(1),
  }),
});

const mappingBoard = z.object({
  ...stageBase,
  kind: z.literal("mapping-board"),
  config: z.object({
    expected: z.array(z.string().min(1)).min(1),
  }),
});

const acceptanceConsole = z.object({
  ...stageBase,
  kind: z.literal("acceptance-console"),
  config: z.object({
    cases: z.array(z.string().min(1)).min(1),
  }),
});

const stageSchema = z.discriminatedUnion("kind", [
  parserCompare,
  sequence,
  retrievalLab,
  chunkCompare,
  jsonInspector,
  mappingBoard,
  acceptanceConsole,
]);

const recordSchema = z.object({
  id: z.string().min(1),
  text: localized,
  section: z.string().min(1),
  vector: z.array(z.number()).min(1),
});

export const section8MissionSchema = z.object({
  id: z.string().min(1),
  version: z.union([z.string(), z.number()]),
  status: z.string().min(1),
  title: localized,
  intro: localized,
  completion: localized,
  estimatedMinutes: z.number().positive(),
  placement: z.object({
    afterLesson: z.string().min(1),
    publish: z.boolean(),
    reason: z.string().optional(),
  }),
  stages: z.array(stageSchema).min(1),
  records: z.array(recordSchema).min(1),
  ui: z.record(z.string(), localized),
});

export type Section8Mission = z.infer<typeof section8MissionSchema>;
export type Section8Stage = Section8Mission["stages"][number];
export type LocalizedText = z.infer<typeof localized>;

export const LESSON_NUMBER_TO_TITLE: Record<string, string> = {
  "8.1": "Pre-processing",
  "8.2": "RAG Coding - Part 1",
  "8.3": "RAG Coding - Part 2",
  "8.4": "RAG Coding - Part 3",
  "8.5": "RAG Coding - Part 4",
};

export function parseSection8Mission(raw: unknown): Section8Mission {
  return section8MissionSchema.parse(raw);
}

export function pickLocale(text: LocalizedText, locale: string | null | undefined): string {
  return locale === "en" ? text.en : text.ar;
}

export function lessonTitleFromMissionLesson(label: string): string | null {
  const match = label.match(/8\.\d+/);
  if (!match) return null;
  return LESSON_NUMBER_TO_TITLE[match[0]] ?? null;
}
