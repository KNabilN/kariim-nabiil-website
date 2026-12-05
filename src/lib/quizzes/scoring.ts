import type { QuizAnswerRow } from "./api";
import type { ResolvedLessonQuiz } from "./registry";

/** Pure scoring helpers (also used by unit tests). */
export function scoreFirstAttempt(
  quiz: Pick<ResolvedLessonQuiz, "questions">,
  answers: QuizAnswerRow[],
): number {
  const byId = new Map(answers.map((a) => [a.questionId, a]));
  let score = 0;
  for (const question of quiz.questions) {
    if (byId.get(question.id)?.firstAttemptCorrect) score += 1;
  }
  return score;
}

export function scoreMastered(
  quiz: Pick<ResolvedLessonQuiz, "questions">,
  answers: QuizAnswerRow[],
): number {
  const byId = new Map(answers.map((a) => [a.questionId, a]));
  let score = 0;
  for (const question of quiz.questions) {
    if (byId.get(question.id)?.answeredCorrectly) score += 1;
  }
  return score;
}

/** Local reducer mirroring DB first_* / mastery sticky rules for unit tests. */
export function applyLocalSubmit(
  existing: QuizAnswerRow | undefined,
  input: { questionId: string; optionId: string; isCorrect: boolean },
): QuizAnswerRow {
  if (!existing) {
    return {
      questionId: input.questionId,
      firstSubmittedOptionId: input.optionId,
      firstAttemptCorrect: input.isCorrect,
      lastSubmittedOptionId: input.optionId,
      answeredCorrectly: input.isCorrect,
      attemptCount: 1,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    ...existing,
    lastSubmittedOptionId: input.optionId,
    answeredCorrectly: existing.answeredCorrectly || input.isCorrect,
    attemptCount: existing.attemptCount + 1,
    updatedAt: new Date().toISOString(),
  };
}
