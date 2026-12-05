import { z } from "zod";

const reviewSchema = z.object({
  lessonNumber: z.string().min(1),
  lessonTitle: z.string().min(1),
  sourceVideoFilename: z.string().min(1),
  startSeconds: z.number().nonnegative(),
  endSeconds: z.number().positive(),
  displayRange: z.string().min(1),
  topic: z.string().min(1),
});

const messagesSchema = z.object({
  unknownStep: z.string().min(1),
  missingRoute: z.string().min(1),
  maeOutOfRange: z.string().min(1),
  maeTooHigh: z.string().min(1),
  orderWrong: z.string().min(1),
  needSample: z.string().min(1),
  inventCard: z.string().min(1),
  poemCard: z.string().min(1),
  missingCards: z.string().min(1),
  unknownCard: z.string().min(1),
  pickModel: z.string().min(1),
  noImages: z.string().min(1),
  contextShort: z.string().min(1),
  overBudget: z.string().min(1),
});

const choiceSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
});

const routeTaskSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  correct: z.string().min(1),
  feedback: z.string().min(1),
});

const routeStepSchema = z.object({
  id: z.literal("route"),
  title: z.string().min(1),
  clientMessage: z.string().min(1),
  instruction: z.string().min(1),
  interaction: z.literal("task_routing"),
  choices: z.array(choiceSchema).min(2),
  tasks: z.array(routeTaskSchema).min(1),
  hint: z.string().min(1),
  success: z.string().min(1),
  reviews: z.array(reviewSchema).min(1),
});

const fitPointSchema = z.object({
  area: z.number(),
  price: z.number(),
});

const paramSchema = z.object({
  min: z.number(),
  max: z.number(),
  step: z.number().positive(),
  initial: z.number(),
});

const fitStepSchema = z.object({
  id: z.literal("fit"),
  title: z.string().min(1),
  clientMessage: z.string().min(1),
  instruction: z.string().min(1),
  interaction: z.literal("parameter_adjustment"),
  formula: z.string().min(1),
  dataset: z.array(fitPointSchema).min(1),
  parameterM: paramSchema,
  parameterK: paramSchema,
  successThresholdMae: z.number().positive(),
  newArea: z.number().positive(),
  priceUnit: z.string().min(1),
  hint: z.string().min(1),
  success: z.string().min(1),
  editorialNote: z.string().optional(),
  reviews: z.array(reviewSchema).min(1),
});

const generationCardSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
});

const samplingDemoSchema = z.object({
  prefix: z.string().min(1),
  tokens: z.array(z.string().min(1)).min(2),
  logits: z.array(z.number()).min(2),
  temperature: paramSchema,
  draws: z.array(z.number()).min(1),
  notice: z.string().min(1),
  takeaway: z.string().min(1),
});

const generationStepSchema = z.object({
  id: z.literal("generation"),
  title: z.string().min(1),
  clientMessage: z.string().min(1),
  instruction: z.string().min(1),
  interaction: z.literal("sequence_and_sampling"),
  cards: z.array(generationCardSchema).min(2),
  initialOrder: z.array(z.string().min(1)).min(2),
  correctOrder: z.array(z.string().min(1)).min(2),
  samplingDemo: samplingDemoSchema,
  hint: z.string().min(1),
  success: z.string().min(1),
  reviews: z.array(reviewSchema).min(1),
});

const promptCardSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  text: z.string().min(1),
});

const promptStepSchema = z.object({
  id: z.literal("prompt"),
  title: z.string().min(1),
  clientMessage: z.string().min(1),
  instruction: z.string().min(1),
  interaction: z.literal("prompt_assembly"),
  cards: z.array(promptCardSchema).min(2),
  requiredCardIds: z.array(z.string().min(1)).min(1),
  forbiddenCardIds: z.array(z.string().min(1)).default([]),
  authoredOutput: z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    cta: z.string().min(1),
  }),
  hint: z.string().min(1),
  success: z.string().min(1),
  reviews: z.array(reviewSchema).min(1),
});

const modelSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  supportsImages: z.boolean(),
  contextTokens: z.number().positive(),
  inputUsdPerMillion: z.number().nonnegative(),
  outputUsdPerMillion: z.number().nonnegative(),
});

const modelStepSchema = z.object({
  id: z.literal("model"),
  title: z.string().min(1),
  clientMessage: z.string().min(1),
  instruction: z.string().min(1),
  interaction: z.literal("model_selection"),
  requirements: z.object({
    needsImages: z.boolean(),
    inputTokens: z.number().positive(),
    outputTokens: z.number().positive(),
    budgetUsdPerRequest: z.number().positive(),
    imageTokensIncludedInInput: z.boolean().optional(),
    contextIncludesInputAndOutput: z.boolean().optional(),
  }),
  models: z.array(modelSchema).min(2),
  notice: z.string().min(1),
  hint: z.string().min(1),
  success: z.string().min(1),
  reviews: z.array(reviewSchema).min(1),
});

const stepSchema = z.discriminatedUnion("id", [
  routeStepSchema,
  fitStepSchema,
  generationStepSchema,
  promptStepSchema,
  modelStepSchema,
]);

export const missionPackSchema = z
  .object({
    schemaVersion: z.number().int().positive(),
    id: z.string().min(1),
    version: z.string().min(1),
    language: z.string().min(1),
    direction: z.enum(["rtl", "ltr"]),
    title: z.string().min(1),
    subtitle: z.string().min(1),
    targetDurationMinutes: z.object({
      min: z.number().positive(),
      max: z.number().positive(),
      isEstimate: z.boolean(),
    }),
    placement: z.object({
      chapterTitle: z.string().min(1),
      afterLessonTitle: z.string().min(1),
      displayLessonNumber: z.string().optional(),
      location: z.string().optional(),
      lessonId: z.string().nullable().optional(),
      chapterId: z.string().nullable().optional(),
      createExtraVideoLesson: z.boolean().optional(),
      gateNextChapter: z.boolean().optional(),
    }),
    runtime: z.object({
      mode: z.string().min(1),
      externalApiCalls: z.boolean(),
      aiInference: z.boolean(),
      newBackendRequired: z.boolean(),
      storage: z.string().min(1),
      displayNotice: z.string().min(1),
      costExplanation: z.string().min(1),
    }),
    story: z.object({
      clientName: z.string().min(1),
      clientRole: z.string().min(1),
      intro: z.string().min(1),
      brief: z.array(z.string().min(1)).min(1),
      introCta: z.string().min(1),
      finishTitle: z.string().min(1),
      finishMessage: z.string().min(1),
      finishNotice: z.string().min(1),
    }),
    stepIds: z.array(z.string().min(1)).min(1),
    steps: z.array(stepSchema).min(1),
    completion: z.object({
      kind: z.string().min(1),
      requireAllFiveStepsValidated: z.boolean().optional(),
      retryLimit: z.number().nullable().optional(),
      timer: z.boolean().optional(),
      leaderboard: z.boolean().optional(),
      awardCertificate: z.boolean().optional(),
      changeExistingQuizScores: z.boolean().optional(),
      completionText: z.string().min(1),
    }),
    sourceNotes: z.array(z.string()).optional(),
    messages: messagesSchema,
  })
  .superRefine((pack, ctx) => {
    if (pack.steps.length !== pack.stepIds.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "steps/stepIds length mismatch" });
    }
    pack.stepIds.forEach((id, i) => {
      if (pack.steps[i]?.id !== id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `stepIds[${i}]="${id}" does not match steps[${i}].id`,
        });
      }
    });
    for (const step of pack.steps) {
      if (step.id !== "generation") continue;
      if (step.samplingDemo.tokens.length !== step.samplingDemo.logits.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "generation tokens/logits length mismatch",
        });
      }
      if (step.initialOrder.length !== step.correctOrder.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "generation order length mismatch",
        });
      }
    }
  });

export type MissionPack = z.infer<typeof missionPackSchema>;
export type MissionStep = MissionPack["steps"][number];
export type MissionMessages = MissionPack["messages"];
export type MissionReview = z.infer<typeof reviewSchema>;

export function parseMissionPack(raw: unknown): MissionPack {
  return missionPackSchema.parse(raw);
}
