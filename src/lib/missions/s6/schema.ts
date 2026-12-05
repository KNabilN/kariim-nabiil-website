import { z } from "zod";

const localized = z.object({
  ar: z.string().min(1),
  en: z.string().min(1),
});

const itemSchema = z.object({
  id: z.string().min(1),
  label: localized,
});

const stageBase = {
  id: z.string().min(1),
  title: localized,
  lesson: z.string().min(1),
  instructions: localized,
  hint: localized,
  success: localized,
  failure: localized,
  items: z.array(itemSchema),
  expected: z.array(z.string()),
};

const selectManyStage = z.object({
  ...stageBase,
  kind: z.literal("select-many"),
  items: z.array(itemSchema).min(1),
  expected: z.array(z.string().min(1)).min(1),
});

const orderStage = z.object({
  ...stageBase,
  kind: z.literal("order"),
  items: z.array(itemSchema).min(2),
  expected: z.array(z.string().min(1)).min(2),
});

const casesStage = z.object({
  ...stageBase,
  kind: z.literal("cases"),
});

const stageSchema = z.discriminatedUnion("kind", [selectManyStage, orderStage, casesStage]);

const callSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    arguments: z.string(),
  })
  .nullable();

const caseSchema = z.object({
  id: z.string().min(1),
  stage: z.string().min(1),
  visitor: localized,
  call: callSchema,
  consent: z.boolean(),
  expected: z.enum(["none", "recorded", "invalid", "denied", "duplicate"]),
  reply: localized,
});

export const section6MissionSchema = z.object({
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
  cases: z.array(caseSchema).min(1),
  cv: localized,
  actionLabels: z.record(z.string(), localized),
  completion: localized,
  ui: z.record(z.string(), localized),
});

export type Section6Mission = z.infer<typeof section6MissionSchema>;
export type Section6Stage = Section6Mission["stages"][number];
export type Section6Case = Section6Mission["cases"][number];
export type LocalizedText = z.infer<typeof localized>;

export const LESSON_NUMBER_TO_TITLE: Record<string, string> = {
  "6.1": "LLMs Limitations and Tools Effect",
  "6.2": "What are Tools?",
  "6.3": "OpenRouter",
  "6.4": "Tools Description",
  "6.5": "Not That Smart",
  "6.6": "Tool Decision",
  "6.7": "Tool Calling",
  "6.8": "Push Notification Project",
};

export function parseSection6Mission(raw: unknown): Section6Mission {
  return section6MissionSchema.parse(raw);
}

export function pickLocale(text: LocalizedText, locale: string | null | undefined): string {
  return locale === "en" ? text.en : text.ar;
}

export function lessonTitleFromMissionLesson(label: string): string | null {
  const match = label.match(/6\.\d+/);
  if (!match) return null;
  return LESSON_NUMBER_TO_TITLE[match[0]] ?? null;
}
