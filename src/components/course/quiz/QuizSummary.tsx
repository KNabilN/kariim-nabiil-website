import { useState, type RefObject } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, RefreshCw, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useLanguage } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";
import type { QuizQuestion } from "@/lib/quizzes/schema";

export type QuizResultItem = {
  question: QuizQuestion;
  selectedOptionId: string | null;
  correct: boolean;
};

type Props = {
  score: number;
  total: number;
  results: QuizResultItem[];
  onRestart: () => void;
  restarting?: boolean;
  headingRef?: RefObject<HTMLHeadingElement>;
};

export default function QuizSummary({ score, total, results, onRestart, restarting, headingRef }: Props) {
  const { t, dir, locale } = useLanguage();
  const copy = t.course.quiz;
  const [index, setIndex] = useState(0);
  const item = results[index];
  const selected = item?.question.options.find((o) => o.id === item.selectedOptionId);
  const correctOption = item?.question.options.find((o) => o.id === item.question.correctOptionId);

  const PrevIcon = dir === "rtl" ? ChevronRight : ChevronLeft;
  const NextIcon = dir === "rtl" ? ChevronLeft : ChevronRight;

  if (!item) return null;

  return (
    <div className="space-y-4">
      <div className="space-y-4 rounded-xl border border-border/70 bg-muted/20 p-4">
        <div className="flex items-start gap-2">
          <Trophy className="mt-0.5 h-5 w-5 text-primary" />
          <div>
            <h4 ref={headingRef} tabIndex={-1} className="font-semibold outline-none">{copy.summaryTitle}</h4>
            <p className="mt-1 text-sm text-muted-foreground">{copy.summarySubtitle}</p>
          </div>
        </div>

        <div className="rounded-xl bg-background px-4 py-4 text-center">
          <p className="text-xs text-muted-foreground">{copy.yourScore}</p>
          <p className="mt-1 text-3xl font-bold text-foreground">
            {score} / {total}
          </p>
        </div>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" className="h-11 w-full" disabled={restarting}>
              <RefreshCw className="me-1.5 h-4 w-4" />
              {copy.startNewAttempt}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent dir={dir} className={locale === "ar" ? "font-arabic" : undefined}>
            <AlertDialogHeader className="text-start">
              <AlertDialogTitle>{copy.startNewAttemptTitle}</AlertDialogTitle>
              <AlertDialogDescription className="text-start">{copy.startNewAttemptBody}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{copy.startNewAttemptCancel}</AlertDialogCancel>
              <AlertDialogAction onClick={onRestart}>{copy.startNewAttemptConfirm}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-semibold">{copy.questionResults}</h4>
          <p className="text-xs text-muted-foreground">
            {copy.questionOf.replace("{current}", String(index + 1)).replace("{total}", String(results.length))}
          </p>
        </div>

        <div className="flex flex-wrap gap-1" aria-label={copy.questionResults}>
          {results.map((result, i) => (
            <button
              key={result.question.id}
              type="button"
              onClick={() => setIndex(i)}
              className="flex min-h-10 min-w-10 items-center justify-center rounded-md p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              aria-label={
                result.correct
                  ? copy.questionStateMastered.replace("{n}", String(i + 1))
                  : copy.questionStateNeedsReview.replace("{n}", String(i + 1))
              }
            >
              <span
                className={cn(
                  "block h-3 w-8 rounded-full",
                  i === index && "ring-2 ring-primary ring-offset-2",
                  result.correct ? "bg-emerald-500" : "bg-destructive",
                )}
              />
            </button>
          ))}
        </div>

        <div
          className={cn(
            "rounded-xl border px-4 py-4 text-sm",
            item.correct ? "border-emerald-500/40 bg-emerald-500/5" : "border-destructive/40 bg-destructive/5",
          )}
        >
          <div className="flex items-start gap-3">
            {item.correct ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            )}
            <div className="min-w-0 flex-1 space-y-2.5">
              <p className="font-medium leading-relaxed text-foreground">
                {index + 1}.{" "}
                <span dir="auto" style={{ unicodeBidi: "plaintext" }}>
                  {item.question.prompt}
                </span>
              </p>
              <p className={cn("font-semibold", item.correct ? "text-emerald-800" : "text-destructive")}>
                {item.selectedOptionId == null
                  ? copy.unanswered
                  : item.correct
                    ? copy.correct
                    : copy.incorrect}
              </p>
              {!item.correct && correctOption ? (
                <p className="leading-relaxed text-foreground/90">
                  <span className="font-semibold">{copy.correctAnswerLabel}</span>{" "}
                  <span dir="auto" style={{ unicodeBidi: "plaintext" }}>
                    {correctOption.text}
                  </span>
                </p>
              ) : null}
              {selected && !item.correct ? (
                <p className="leading-relaxed text-foreground/80" dir="auto" style={{ unicodeBidi: "plaintext" }}>
                  {selected.feedback}
                </p>
              ) : null}
              <p className="leading-relaxed text-foreground/80" dir="auto" style={{ unicodeBidi: "plaintext" }}>
                {item.question.explanation}
              </p>
              {!item.correct ? (
                <p className="text-xs text-muted-foreground">
                  {copy.reviewAt}{" "}
                  <span dir="ltr" className="font-semibold text-foreground">
                    {item.question.review.displayRange}
                  </span>
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4"
            disabled={index <= 0}
            onClick={() => setIndex((v) => Math.max(0, v - 1))}
          >
            <PrevIcon className="me-1.5 h-4 w-4" />
            {copy.previous}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4"
            disabled={index >= results.length - 1}
            onClick={() => setIndex((v) => Math.min(results.length - 1, v + 1))}
          >
            {copy.next}
            <NextIcon className="ms-1.5 h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
