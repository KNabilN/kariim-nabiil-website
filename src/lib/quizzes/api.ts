import { supabase } from "@/integrations/supabase/client";
import { hasUsableAccessToken, readStudentSession, writeStudentSession } from "@/lib/studentSession";
import { withAccessToken } from "@/lib/studentAccessToken";
import {
  isQuizBackendUnavailable,
  loadLocalQuizProgress,
  startLocalQuizAttempt,
  submitLocalQuizAnswer,
} from "./localProgress";

export type QuizAnswerRow = {
  questionId: string;
  firstSubmittedOptionId: string;
  firstAttemptCorrect: boolean;
  lastSubmittedOptionId: string;
  answeredCorrectly: boolean;
  attemptCount: number;
  updatedAt: string;
};

export type QuizAttemptRow = {
  id: string;
  quizId: string;
  contentVersion: string;
  attemptNo: number;
  startedAt: string;
  courseId: string;
  studentId?: string;
};

export type QuizProgressPayload = {
  attempt: QuizAttemptRow | null;
  answers: QuizAnswerRow[];
};

function asProgress(data: unknown): QuizProgressPayload {
  if (!data || typeof data !== "object") {
    return { attempt: null, answers: [] };
  }
  const raw = data as {
    attempt?: QuizAttemptRow | null;
    answers?: QuizAnswerRow[];
  };
  return {
    attempt: raw.attempt ?? null,
    answers: Array.isArray(raw.answers) ? raw.answers : [],
  };
}

function newRequestId(): string {
  return crypto.randomUUID();
}

function currentStudentId(): string {
  const session = readStudentSession();
  if (!session?.id) throw new Error("Not signed in");
  return session.id;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function requireAccessToken(): Promise<string> {
  let session = readStudentSession();
  if (!session) throw new Error("Not signed in");
  if (!hasUsableAccessToken(session)) {
    session = await withTimeout(withAccessToken(session), 4000, "issue_student_access_token");
    writeStudentSession(session);
  }
  if (!session.accessToken) throw new Error("Missing student access token");
  return session.accessToken;
}

export type QuizPersistResult = {
  progress: QuizProgressPayload;
  localOnly: boolean;
  clientRequestId?: string;
};

export async function fetchQuizProgress(params: {
  courseId: string;
  quizId: string;
  contentVersion: string;
}): Promise<QuizPersistResult> {
  const studentId = currentStudentId();
  try {
    const accessToken = await withTimeout(requireAccessToken(), 5000, "access token");
    const { data, error } = await withTimeout(
      supabase.rpc("get_quiz_progress", {
        p_access_token: accessToken,
        p_course_id: params.courseId,
        p_quiz_id: params.quizId,
        p_content_version: params.contentVersion,
      }),
      5000,
      "get_quiz_progress",
    );
    if (error) throw error;
    return { progress: asProgress(data), localOnly: false };
  } catch (error) {
    if (!isQuizBackendUnavailable(error)) throw error;
    return {
      progress: loadLocalQuizProgress(studentId, params.quizId, params.contentVersion),
      localOnly: true,
    };
  }
}

export async function submitQuizAnswer(params: {
  courseId: string;
  quizId: string;
  contentVersion: string;
  questionId: string;
  optionId: string;
  isCorrect: boolean;
  clientRequestId?: string;
}): Promise<QuizPersistResult> {
  const studentId = currentStudentId();
  const clientRequestId = params.clientRequestId ?? newRequestId();
  try {
    const accessToken = await requireAccessToken();
    const { data, error } = await supabase.rpc("submit_quiz_answer", {
      p_access_token: accessToken,
      p_course_id: params.courseId,
      p_quiz_id: params.quizId,
      p_content_version: params.contentVersion,
      p_question_id: params.questionId,
      p_option_id: params.optionId,
      p_is_correct: params.isCorrect,
      p_client_request_id: clientRequestId,
    });
    if (error) throw error;
    return { progress: asProgress(data), localOnly: false, clientRequestId };
  } catch (error) {
    if (!isQuizBackendUnavailable(error)) throw error;
    const progress = submitLocalQuizAnswer({
      studentId,
      courseId: params.courseId,
      quizId: params.quizId,
      contentVersion: params.contentVersion,
      questionId: params.questionId,
      optionId: params.optionId,
      isCorrect: params.isCorrect,
      clientRequestId,
    });
    return { progress, localOnly: true, clientRequestId };
  }
}

export async function startQuizAttempt(params: {
  courseId: string;
  quizId: string;
  contentVersion: string;
  clientRequestId?: string;
}): Promise<QuizPersistResult> {
  const studentId = currentStudentId();
  const clientRequestId = params.clientRequestId ?? newRequestId();
  try {
    const accessToken = await requireAccessToken();
    const { data, error } = await supabase.rpc("start_quiz_attempt", {
      p_access_token: accessToken,
      p_course_id: params.courseId,
      p_quiz_id: params.quizId,
      p_content_version: params.contentVersion,
      p_client_request_id: clientRequestId,
    });
    if (error) throw error;
    return { progress: asProgress(data), localOnly: false, clientRequestId };
  } catch (error) {
    if (!isQuizBackendUnavailable(error)) throw error;
    const progress = startLocalQuizAttempt({
      studentId,
      courseId: params.courseId,
      quizId: params.quizId,
      contentVersion: params.contentVersion,
      clientRequestId,
    });
    return { progress, localOnly: true, clientRequestId };
  }
}
