import type { QuizAnswerRow, QuizAttemptRow, QuizProgressPayload } from "./api";
import { applyLocalSubmit } from "./scoring";

type LocalStore = {
  attempt: QuizAttemptRow;
  answers: Record<string, QuizAnswerRow>;
  requests: Record<string, { operation: string; digest: string; progress: QuizProgressPayload }>;
};

function storageKey(studentId: string, quizId: string, contentVersion: string) {
  return `quiz_progress_v1:${studentId}:${quizId}:${contentVersion}`;
}

function readStore(studentId: string, quizId: string, contentVersion: string): LocalStore | null {
  try {
    const raw = localStorage.getItem(storageKey(studentId, quizId, contentVersion));
    if (!raw) return null;
    return JSON.parse(raw) as LocalStore;
  } catch {
    return null;
  }
}

function writeStore(studentId: string, quizId: string, contentVersion: string, store: LocalStore) {
  localStorage.setItem(storageKey(studentId, quizId, contentVersion), JSON.stringify(store));
}

function toPayload(store: LocalStore): QuizProgressPayload {
  return {
    attempt: store.attempt,
    answers: Object.values(store.answers),
  };
}

function ensureStore(
  studentId: string,
  courseId: string,
  quizId: string,
  contentVersion: string,
): LocalStore {
  const existing = readStore(studentId, quizId, contentVersion);
  if (existing) return existing;
  return {
    attempt: {
      id: crypto.randomUUID(),
      quizId,
      contentVersion,
      attemptNo: 1,
      startedAt: new Date().toISOString(),
      courseId,
      studentId,
    },
    answers: {},
    requests: {},
  };
}

export function loadLocalQuizProgress(
  studentId: string,
  quizId: string,
  contentVersion: string,
): QuizProgressPayload {
  const store = readStore(studentId, quizId, contentVersion);
  if (!store) return { attempt: null, answers: [] };
  return toPayload(store);
}

export function submitLocalQuizAnswer(params: {
  studentId: string;
  courseId: string;
  quizId: string;
  contentVersion: string;
  questionId: string;
  optionId: string;
  isCorrect: boolean;
  clientRequestId: string;
}): QuizProgressPayload {
  const store = ensureStore(params.studentId, params.courseId, params.quizId, params.contentVersion);
  const digest = [
    "submit_quiz_answer",
    params.studentId,
    params.courseId,
    params.quizId,
    params.contentVersion,
    params.questionId,
    params.optionId,
    String(params.isCorrect),
  ].join("|");

  const cached = store.requests[params.clientRequestId];
  if (cached) {
    if (cached.operation !== "submit_quiz_answer" || cached.digest !== digest) {
      throw new Error("idempotency_payload_mismatch");
    }
    return cached.progress;
  }

  const existing = store.answers[params.questionId];
  store.answers[params.questionId] = applyLocalSubmit(existing, {
    questionId: params.questionId,
    optionId: params.optionId,
    isCorrect: params.isCorrect,
  });

  const progress = toPayload(store);
  store.requests[params.clientRequestId] = {
    operation: "submit_quiz_answer",
    digest,
    progress,
  };
  writeStore(params.studentId, params.quizId, params.contentVersion, store);
  return progress;
}

export function startLocalQuizAttempt(params: {
  studentId: string;
  courseId: string;
  quizId: string;
  contentVersion: string;
  clientRequestId: string;
}): QuizProgressPayload {
  const existing = readStore(params.studentId, params.quizId, params.contentVersion);
  const digest = ["start_quiz_attempt", params.studentId, params.courseId, params.quizId, params.contentVersion].join(
    "|",
  );

  if (existing?.requests[params.clientRequestId]) {
    const cached = existing.requests[params.clientRequestId];
    if (cached.operation !== "start_quiz_attempt" || cached.digest !== digest) {
      throw new Error("idempotency_payload_mismatch");
    }
    return cached.progress;
  }

  const nextNo = (existing?.attempt.attemptNo ?? 0) + 1;
  const store: LocalStore = {
    attempt: {
      id: crypto.randomUUID(),
      quizId: params.quizId,
      contentVersion: params.contentVersion,
      attemptNo: nextNo,
      startedAt: new Date().toISOString(),
      courseId: params.courseId,
      studentId: params.studentId,
    },
    answers: {},
    requests: { ...(existing?.requests ?? {}) },
  };
  const progress = toPayload(store);
  store.requests[params.clientRequestId] = {
    operation: "start_quiz_attempt",
    digest,
    progress,
  };
  writeStore(params.studentId, params.quizId, params.contentVersion, store);
  return progress;
}

export function isQuizBackendUnavailable(error: unknown): boolean {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message?: string }).message ?? "")
      : error instanceof Error
        ? error.message
        : String(error ?? "");
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: string }).code ?? "")
      : "";

  return (
    code === "PGRST202" ||
    message.includes("Could not find the function") ||
    message.includes("issue_student_access_token") ||
    message.includes("get_quiz_progress") ||
    message.includes("submit_quiz_answer") ||
    message.includes("start_quiz_attempt") ||
    message.includes("timed out") ||
    message.includes("Missing student access token")
  );
}
