import { z } from "zod";

const localized = z.object({
  ar: z.string().min(1),
  en: z.string().min(1),
});

const stageBase = {
  id: z.string().min(1),
  lesson: z.string().min(1),
  title: localized,
  dialogue: localized,
  instruction: localized,
  hint: localized,
  success: localized,
  failure: localized,
};

const labeled = z.object({ id: z.string().min(1), label: localized });

const sequence = z.object({
  ...stageBase,
  kind: z.literal("sequence"),
  config: z.object({
    items: z.array(labeled).min(2),
    expected: z.array(z.string().min(1)).min(2),
  }),
});

const fieldBuilder = z.object({
  ...stageBase,
  kind: z.literal("field-builder"),
  config: z.object({
    fields: z.array(labeled).min(1),
    values: z.array(labeled).min(1),
    expected: z.record(z.string(), z.string()),
  }),
});

const schemaBuilder = z.object({
  ...stageBase,
  kind: z.literal("schema-builder"),
  config: z.object({
    fields: z.array(z.string().min(1)).min(1),
    typeOptions: z.array(z.string().min(1)).min(1),
    agentOptions: z.array(labeled).min(1),
    expected: z.record(z.string(), z.string()),
  }),
});

const crewBuilder = z.object({
  ...stageBase,
  kind: z.literal("crew-builder"),
  config: z.object({
    processOptions: z.array(z.string().min(1)).min(1),
    tasks: z.array(labeled).min(1),
    expected: z.object({
      process: z.string().min(1),
      tasks: z.array(z.string().min(1)).min(1),
      kickoff: z.boolean(),
    }),
  }),
});

const toolBoard = z.object({
  ...stageBase,
  kind: z.literal("tool-board"),
  config: z.object({
    agents: z.array(z.string().min(1)).min(1),
    tools: z.array(labeled).min(1),
    expected: z.object({
      agent: z.string().min(1),
      tool: z.string().min(1),
      run: z.boolean(),
    }),
  }),
});

const codeAssembly = z.object({
  ...stageBase,
  kind: z.literal("code-assembly"),
  config: z.object({
    lines: z.array(labeled).min(2),
    expected: z.object({
      order: z.array(z.string().min(1)).min(2),
      agent: z.string().min(1),
    }),
  }),
});

const outputPreview = z.object({
  ...stageBase,
  kind: z.literal("output-preview"),
  config: z.object({
    expected: z.object({
      evaluation: z.string().min(1),
      description: z.string().min(1),
      format: z.string().min(1),
      publish: z.boolean(),
    }),
  }),
});

const memoryLab = z.object({
  ...stageBase,
  kind: z.literal("memory-lab"),
  config: z.object({
    expected: z.object({
      sameSession: z.string().min(1),
      newSession: z.string().min(1),
      relationship: z.string().min(1),
      isolateUsers: z.boolean(),
    }),
  }),
});

const acceptanceConsole = z.object({
  ...stageBase,
  kind: z.literal("acceptance-console"),
  config: z.object({
    cases: z.array(labeled).min(1),
    expected: z.array(z.string().min(1)).min(1),
  }),
});

const stageSchema = z.discriminatedUnion("kind", [
  sequence,
  fieldBuilder,
  schemaBuilder,
  crewBuilder,
  toolBoard,
  codeAssembly,
  outputPreview,
  memoryLab,
  acceptanceConsole,
]);

export const section11MissionSchema = z.object({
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
  fixtures: z.object({
    brief: localized,
    evaluation: z.object({
      strengths: localized,
      weaknesses: z.array(localized).min(1),
      missing_tools: z.array(z.string().min(1)).min(1),
    }),
    market: z
      .array(
        z.object({
          id: z.string().min(1),
          skills: z.array(z.string()),
          source: localized,
          salary: z.null(),
        }),
      )
      .min(1),
    draft: localized,
  }),
  stages: z.array(stageSchema).min(1),
  ui: z.record(z.string(), localized),
});

export type Section11Mission = z.infer<typeof section11MissionSchema>;
export type Section11Stage = Section11Mission["stages"][number];
export type LocalizedText = z.infer<typeof localized>;

export const LESSON_NUMBER_TO_TITLE: Record<string, string> = {
  "11.1": "CrewAI Introduction",
  "11.2": "Agent",
  "11.3": "Task",
  "11.4": "Crew",
  "11.5": "Tools",
  "11.6": "Custom Tools",
  "11.7": "Output Style",
  "11.8": "Memory",
};

export function parseSection11Mission(raw: unknown): Section11Mission {
  return section11MissionSchema.parse(raw);
}

export function pickLocale(text: LocalizedText, locale: string | null | undefined): string {
  return locale === "en" ? text.en : text.ar;
}

export function lessonTitleFromMissionLesson(label: string): string | null {
  const match = label.match(/11\.\d+/);
  if (!match) return null;
  return LESSON_NUMBER_TO_TITLE[match[0]] ?? null;
}
