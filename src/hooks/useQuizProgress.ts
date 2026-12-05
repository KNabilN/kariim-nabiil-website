import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchQuizProgress,
  startQuizAttempt,
  submitQuizAnswer,
  type QuizAnswerRow,
  type QuizProgressPayload,
} from "@/lib/quizzes/api";
import type { ResolvedLessonQuiz } from "@/lib/quizzes/registry";
import { scoreFirstAttempt, scoreMastered } from "@/lib/quizzes/scoring";

function progressKey(studentId: string, quizId: string, contentVersion: string) {
  return ["quiz-progress", studentId, quizId, contentVersion] as const;
}

export function summarizeProgress(quiz: ResolvedLessonQuiz, progress: QuizProgressPayload | undefined) {
  const answers = progress?.answers ?? [];
  const byQuestion = new Map(answers.map((a) => [a.questionId, a]));
  const total = quiz.questions.length;
  const answeredCount = quiz.questions.filter((q) => byQuestion.has(q.id)).length;
  const firstAttemptScore = scoreFirstAttempt(quiz, answers);
  const masteredCount = scoreMastered(quiz, answers);

  return {
    total,
    answeredCount,
    firstAttemptScore,
    masteredCount,
    byQuestion,
    isComplete: answeredCount === total && total > 0,
    allMastered: masteredCount === total && total > 0,
  };
}

type PendingOp =
  | {
      kind: "submit";
      clientRequestId: string;
      questionId: string;
      optionId: string;
      isCorrect: boolean;
    }
  | {
      kind: "start";
      clientRequestId: string;
    };

export function useQuizProgress(params: {
  studentId: string | null | undefined;
  courseId: string | null | undefined;
  quiz: ResolvedLessonQuiz | null;
}) {
  const { studentId, courseId, quiz } = params;
  const queryClient = useQueryClient();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingOp, setPendingOp] = useState<PendingOp | null>(null);
  const [localOnly, setLocalOnly] = useState(false);

  const enabled = Boolean(studentId && courseId && quiz);
  const emptyProgress: QuizProgressPayload = { attempt: null, answers: [] };

  const query = useQuery({
    queryKey: progressKey(studentId || "", quiz?.quizId || "", quiz?.contentVersion || ""),
    enabled,
    // Show the quiz immediately; never block the UI on a slow/missing backend.
    placeholderData: emptyProgress,
    retry: 1,
    retryDelay: 800,
    queryFn: async () => {
      try {
        const result = await fetchQuizProgress({
          courseId: courseId!,
          quizId: quiz!.quizId,
          contentVersion: quiz!.contentVersion,
        });
        setLocalOnly(result.localOnly);
        return result.progress;
      } catch (error) {
        // Missing migration / token RPC / network: treat as empty progress so questions stay usable.
        console.warn("[quizzes] progress sync failed; continuing offline", error);
        setLocalOnly(true);
        return emptyProgress;
      }
    },
  });

  const applyProgress = useCallback(
    (progress: QuizProgressPayload) => {
      if (!studentId || !quiz) return;
      queryClient.setQueryData(progressKey(studentId, quiz.quizId, quiz.contentVersion), progress);
    },
    [queryClient, quiz, studentId],
  );

  const submitMutation = useMutation({
    mutationFn: async (input: {
      questionId: string;
      optionId: string;
      isCorrect: boolean;
      clientRequestId?: string;
    }) => {
      if (!studentId || !courseId || !quiz) throw new Error("Quiz session unavailable");
      const clientRequestId = input.clientRequestId ?? crypto.randomUUID();
      setPendingOp({
        kind: "submit",
        clientRequestId,
        questionId: input.questionId,
        optionId: input.optionId,
        isCorrect: input.isCorrect,
      });
      return submitQuizAnswer({
        courseId,
        quizId: quiz.quizId,
        contentVersion: quiz.contentVersion,
        questionId: input.questionId,
        optionId: input.optionId,
        isCorrect: input.isCorrect,
        clientRequestId,
      });
    },
    onSuccess: ({ progress, localOnly: local }) => {
      applyProgress(progress);
      setLocalOnly((prev) => prev || local);
      setSaveError(null);
      setPendingOp(null);
    },
    onError: (error) => {
      setSaveError(error instanceof Error ? error.message : "لم يتم الحفظ");
    },
  });

  const startMutation = useMutation({
    mutationFn: async (clientRequestId?: string) => {
      if (!studentId || !courseId || !quiz) throw new Error("Quiz session unavailable");
      const requestId = clientRequestId ?? crypto.randomUUID();
      setPendingOp({ kind: "start", clientRequestId: requestId });
      return startQuizAttempt({
        courseId,
        quizId: quiz.quizId,
        contentVersion: quiz.contentVersion,
        clientRequestId: requestId,
      });
    },
    onSuccess: ({ progress, localOnly: local }) => {
      applyProgress(progress);
      setLocalOnly((prev) => prev || local);
      setSaveError(null);
      setPendingOp(null);
    },
    onError: (error) => {
      setSaveError(error instanceof Error ? error.message : "لم يتم الحفظ");
    },
  });

  const summary = useMemo(
    () => (quiz ? summarizeProgress(quiz, query.data) : null),
    [quiz, query.data],
  );

  const getAnswer = useCallback(
    (questionId: string): QuizAnswerRow | undefined => summary?.byQuestion.get(questionId),
    [summary],
  );

  const retryLastFailed = useCallback(async () => {
    if (!pendingOp) {
      await query.refetch();
      setSaveError(null);
      return;
    }

    // Same client_request_id: DB returns the committed response without double-counting.
    if (pendingOp.kind === "submit") {
      await submitMutation.mutateAsync({
        questionId: pendingOp.questionId,
        optionId: pendingOp.optionId,
        isCorrect: pendingOp.isCorrect,
        clientRequestId: pendingOp.clientRequestId,
      });
      return;
    }

    await startMutation.mutateAsync(pendingOp.clientRequestId);
  }, [pendingOp, query, startMutation, submitMutation]);

  return {
    progress: query.data,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    saveError,
    localOnly,
    isSaving: submitMutation.isPending || startMutation.isPending,
    summary,
    getAnswer,
    submitAnswer: submitMutation.mutateAsync,
    startNewAttempt: startMutation.mutateAsync,
    retryLastFailed,
    refetch: query.refetch,
  };
}
