import { z } from "zod";

const optionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  feedback: z.string().min(1),
});

const reviewSchema = z.object({
  sourceVideoFilename: z.string(),
  sourceSrtFilename: z.string().optional(),
  startSeconds: z.number().nonnegative(),
  endSeconds: z.number().positive(),
  displayRange: z.string().min(1),
  buttonLabel: z.string().min(1),
  transcriptExcerpt: z.string().optional(),
  excerptType: z.string().optional(),
  explanationType: z.string().optional(),
});

const questionSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal("single_choice"),
    topic: z.string().optional(),
    level: z.string().optional(),
    prompt: z.string().min(1),
    options: z.array(optionSchema).length(4),
    correctOptionId: z.string().min(1),
    explanation: z.string().min(1),
    review: reviewSchema,
  })
  .superRefine((question, ctx) => {
    const ids = question.options.map((o) => o.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Duplicate option ids in ${question.id}` });
    }
    const texts = question.options.map((o) => o.text);
    if (new Set(texts).size !== texts.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Duplicate option texts in ${question.id}` });
    }
    if (!ids.includes(question.correctOptionId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `correctOptionId missing in options for ${question.id}`,
      });
    }
    if (!(question.review.startSeconds < question.review.endSeconds)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Invalid review range for ${question.id}`,
      });
    }
  });

const lessonQuizSchema = z.object({
  quizId: z.string().min(1),
  lessonId: z.string().nullable().optional(),
  title: z.string().min(1),
  kind: z.string().optional(),
  sourceVideoFilename: z.string().optional(),
  sourceSrtFilename: z.string().optional(),
  sourceSrtSha256: z.string().optional(),
  sourceLastSubtitleEndSeconds: z.number().nonnegative().optional(),
  questions: z.array(questionSchema).min(1),
  lessonNumber: z.string().optional(),
  displayTitle: z.string().optional(),
  sectionNumber: z.string().optional(),
  sectionTitle: z.string().optional(),
  enabled: z.boolean(),
  mappingStatus: z.string().optional(),
  mappingNote: z.string().optional(),
});

const enabledLessonQuizSchema = lessonQuizSchema.superRefine((lesson, ctx) => {
  if (lesson.enabled && !lesson.sectionTitle?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Enabled quiz ${lesson.quizId} requires sectionTitle for lesson mapping`,
    });
  }
});

export const quizPackSchema = z
  .object({
    schemaVersion: z.number(),
    contentVersion: z.string().min(1),
    language: z.string(),
    direction: z.enum(["rtl", "ltr"]),
    courseTitle: z.string().optional(),
    sectionNumber: z.string().optional(),
    sectionTitle: z.string().optional(),
    purpose: z.string().optional(),
    lessons: z.array(enabledLessonQuizSchema),
    unassignedSources: z.array(lessonQuizSchema).optional(),
  })
  .superRefine((pack, ctx) => {
    const quizIds = pack.lessons.map((l) => l.quizId);
    if (new Set(quizIds).size !== quizIds.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Duplicate quizId in lessons" });
    }
    const questionIds: string[] = [];
    for (const lesson of pack.lessons) {
      for (const q of lesson.questions) {
        questionIds.push(q.id);
        if (
          lesson.sourceLastSubtitleEndSeconds != null &&
          q.review.endSeconds > lesson.sourceLastSubtitleEndSeconds + 0.01
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Review end beyond source for ${q.id}`,
          });
        }
      }
    }
    if (new Set(questionIds).size !== questionIds.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Duplicate question ids across lessons" });
    }
  });

export type QuizPack = z.infer<typeof quizPackSchema>;
export type LessonQuiz = z.infer<typeof lessonQuizSchema>;
export type QuizQuestion = z.infer<typeof questionSchema>;
export type QuizOption = z.infer<typeof optionSchema>;

export function parseQuizPack(data: unknown): QuizPack {
  return quizPackSchema.parse(data);
}
