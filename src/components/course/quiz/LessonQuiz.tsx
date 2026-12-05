import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useLanguage } from "@/i18n/LanguageProvider";
import { useQuizProgress } from "@/hooks/useQuizProgress";
import type { ResolvedLessonQuiz } from "@/lib/quizzes/registry";
import type { QuizQuestion } from "@/lib/quizzes/schema";
import { shuffleArray } from "@/lib/quizzes/shuffle";
import { cn } from "@/lib/utils";
import QuizQuestionView from "./QuizQuestion";
import QuizSummary, { type QuizResultItem } from "./QuizSummary";

type Props = {
  quiz: ResolvedLessonQuiz;
  studentId: string;
  courseId: string;
  canSeekVideo?: boolean;
  onReviewRequest?: (payload: { startSeconds: number; endSeconds: number; displayRange: string }) => void;
};

// canSeekVideo / onReviewRequest kept for LessonViewer compatibility; results no longer jump to video.

type Phase = "taking" | "results";

function buildShuffle(questions: QuizQuestion[]) {
  const ordered = shuffleArray(questions);
  const optionOrder: Record<string, string[]> = {};
  for (const question of ordered) {
    optionOrder[question.id] = shuffleArray(question.options.map((o) => o.id));
  }
  return { ordered, optionOrder };
}

export default function LessonQuiz({
  quiz,
  studentId,
  courseId,
}: Props) {
  const { t, dir, locale } = useLanguage();
  const copy = t.course.quiz;
  const sectionRef = useRef<HTMLElement | null>(null);
  const questionHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const summaryHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const [phase, setPhase] = useState<Phase>("taking");
  const [index, setIndex] = useState(0);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [shuffle, setShuffle] = useState(() => buildShuffle(quiz.questions));
  const [finishing, setFinishing] = useState(false);

  const { isFetching, isSaving, localOnly, summary, submitAnswer, startNewAttempt } = useQuizProgress({
    studentId,
    courseId,
    quiz,
  });

  useEffect(() => {
    setPhase("taking");
    setIndex(0);
    setSelections({});
    setShuffle(buildShuffle(quiz.questions));
    setFinishing(false);
    // Intentionally only reset when the quiz identity/version changes — not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz.quizId, quiz.contentVersion]);

  const orderedQuestions = useMemo(() => {
    const byId = new Map(quiz.questions.map((q) => [q.id, q]));
    return shuffle.ordered.map((q) => byId.get(q.id) ?? q);
  }, [quiz.questions, shuffle.ordered]);

  const question = orderedQuestions[index];
  const selectedOptionId = question ? selections[question.id] ?? null : null;
  const isLast = index >= orderedQuestions.length - 1;

  const orderedOptions = useMemo(() => {
    if (!question) return [];
    const order = shuffle.optionOrder[question.id] ?? question.options.map((o) => o.id);
    const byId = new Map(question.options.map((o) => [o.id, o]));
    return order.map((id) => byId.get(id)).filter(Boolean) as typeof question.options;
  }, [question, shuffle.optionOrder]);

  const answeredCount = orderedQuestions.filter((q) => Boolean(selections[q.id])).length;
  const progressValue = Math.round((answeredCount / Math.max(orderedQuestions.length, 1)) * 100);

  const results: QuizResultItem[] = useMemo(
    () =>
      orderedQuestions.map((q) => {
        const selected = selections[q.id] ?? null;
        return {
          question: q,
          selectedOptionId: selected,
          correct: selected != null && selected === q.correctOptionId,
        };
      }),
    [orderedQuestions, selections],
  );

  const score = results.filter((r) => r.correct).length;

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      if (phase === "results") summaryHeadingRef.current?.focus({ preventScroll: true });
      else questionHeadingRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [index, phase]);

  if (!question || !summary) {
    return (
      <section
        className={cn(
          "rounded-xl border border-border/60 bg-card p-4 sm:p-5",
          locale === "ar" && "font-arabic",
        )}
        dir={dir}
        lang={locale}
      >
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          {copy.loading}
        </div>
      </section>
    );
  }

  const handleSelect = (optionId: string) => {
    if (phase !== "taking" || finishing) return;
    setSelections((prev) => ({ ...prev, [question.id]: optionId }));
  };

  const goPrev = () => setIndex((v) => Math.max(0, v - 1));

  const goNext = async () => {
    if (!selections[question.id] || finishing) return;
    const optionId = selections[question.id];
    // Advance immediately so the next question stays interactive even if sync is slow.
    setIndex((v) => Math.min(orderedQuestions.length - 1, v + 1));
    void submitAnswer({
      questionId: question.id,
      optionId,
      isCorrect: optionId === question.correctOptionId,
    }).catch(() => undefined);
  };

  const finishQuiz = async () => {
    if (!selections[question.id] || finishing) return;
    setFinishing(true);
    try {
      for (const q of orderedQuestions) {
        const optionId = selections[q.id];
        if (!optionId) continue;
        await submitAnswer({
          questionId: q.id,
          optionId,
          isCorrect: optionId === q.correctOptionId,
        }).catch(() => undefined);
      }
      setPhase("results");
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } finally {
      setFinishing(false);
    }
  };

  const handleRestart = () => {
    void startNewAttempt()
      .catch(() => undefined)
      .finally(() => {
        setShuffle(buildShuffle(quiz.questions));
        setSelections({});
        setIndex(0);
        setPhase("taking");
      });
  };

  const PrevIcon = dir === "rtl" ? ChevronRight : ChevronLeft;
  const NextIcon = dir === "rtl" ? ChevronLeft : ChevronRight;

  return (
    <section
      ref={sectionRef}
      className={cn(
        "space-y-4 rounded-xl border border-border/60 bg-card p-4 sm:p-5",
        locale === "ar" && "font-arabic",
      )}
      dir={dir}
      lang={locale}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{copy.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{copy.subtitle}</p>
        </div>
        {isFetching || finishing || isSaving ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {finishing || isSaving ? copy.saving : copy.syncing}
          </span>
        ) : null}
      </div>
      {localOnly ? <p className="text-xs font-medium text-amber-700">{copy.savedLocallyNotice}</p> : null}

      {phase === "results" ? (
        <QuizSummary
          score={score}
          total={orderedQuestions.length}
          results={results}
          restarting={isSaving || finishing}
          onRestart={handleRestart}
          headingRef={summaryHeadingRef}
        />
      ) : (
        <>
          <Progress value={progressValue} className="h-2" />

          <div className="flex flex-wrap gap-1" aria-label={copy.optionsAria}>
            {orderedQuestions.map((q, i) => {
              const selected = selections[q.id];
              const state = !selected ? "pending" : selected === q.correctOptionId ? "mastered" : "needsReview";
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  className="flex min-h-10 min-w-10 items-center justify-center rounded-md p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  aria-label={
                    state === "mastered"
                      ? copy.questionStateMastered.replace("{n}", String(i + 1))
                      : state === "needsReview"
                        ? copy.questionStateNeedsReview.replace("{n}", String(i + 1))
                      : copy.questionStatePending.replace("{n}", String(i + 1))
                  }
                >
                  <span
                    className={cn(
                      "block h-3 w-8 rounded-full",
                      i === index && "ring-2 ring-primary ring-offset-2",
                      state === "mastered" && "bg-emerald-500",
                      state === "needsReview" && "bg-destructive",
                      state === "pending" && "bg-border",
                    )}
                  />
                </button>
              );
            })}
          </div>

          <QuizQuestionView
            question={question}
            options={orderedOptions}
            questionIndex={index}
            total={orderedQuestions.length}
            selectedOptionId={selectedOptionId}
            onSelect={handleSelect}
            disabled={finishing}
            headingRef={questionHeadingRef}
          />

          {!selectedOptionId ? (
            <p className="text-xs text-muted-foreground">{copy.selectToContinue}</p>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              className="h-11 px-4 text-sm"
              disabled={index <= 0 || finishing}
              onClick={goPrev}
            >
              <PrevIcon className="me-1.5 h-4 w-4 shrink-0" />
              <span className="truncate">{copy.previous}</span>
            </Button>

            {isLast ? (
              <Button
                type="button"
                className="h-11 px-4 text-sm"
                disabled={!selectedOptionId || finishing}
                onClick={() => void finishQuiz()}
              >
                <span className="truncate">{copy.finish}</span>
              </Button>
            ) : (
              <Button
                type="button"
                className="h-11 px-4 text-sm"
                disabled={!selectedOptionId || finishing}
                onClick={() => void goNext()}
              >
                <span className="truncate">{copy.next}</span>
                <NextIcon className="ms-1.5 h-4 w-4 shrink-0" />
              </Button>
            )}
          </div>
        </>
      )}

    </section>
  );
}
