import { useRef, type KeyboardEvent, type RefObject } from "react";
import { Check, X } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";
import type { QuizQuestion as QuizQuestionData, QuizOption } from "@/lib/quizzes/schema";

type Props = {
  question: QuizQuestionData;
  options: QuizOption[];
  questionIndex: number;
  total: number;
  selectedOptionId: string | null;
  onSelect: (optionId: string) => void;
  disabled?: boolean;
  headingRef?: RefObject<HTMLHeadingElement>;
};

const LETTERS_EN = ["A", "B", "C", "D"];
const LETTERS_AR = ["أ", "ب", "ج", "د"];

export default function QuizQuestionView({
  question,
  options,
  questionIndex,
  total,
  selectedOptionId,
  onSelect,
  disabled = false,
  headingRef,
}: Props) {
  const { t, locale } = useLanguage();
  const copy = t.course.quiz;
  const letters = locale === "ar" ? LETTERS_AR : LETTERS_EN;
  const groupId = `quiz-options-${question.id}`;
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleArrowKey = (event: KeyboardEvent<HTMLButtonElement>, optionIndex: number) => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const backwards = event.key === "ArrowUp" || event.key === "ArrowLeft";
    const nextIndex = (optionIndex + (backwards ? -1 : 1) + options.length) % options.length;
    const next = options[nextIndex];
    if (!next) return;
    onSelect(next.id);
    optionRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {copy.questionOf
          .replace("{current}", String(questionIndex + 1))
          .replace("{total}", String(total))}
      </p>

      <h4
        ref={headingRef}
        tabIndex={-1}
        className="text-base font-semibold leading-relaxed text-foreground lg:text-lg"
        dir="auto"
        style={{ unicodeBidi: "plaintext" }}
      >
        {question.prompt}
      </h4>

      <div
        role="radiogroup"
        aria-label={copy.optionsAria}
        aria-labelledby={groupId}
        className="space-y-2.5"
      >
        <span id={groupId} className="sr-only">
          {copy.optionsAria}
        </span>
        {options.map((option, optionIndex) => {
          const isSelected = selectedOptionId === option.id;

          return (
            <button
              key={option.id}
              ref={(node) => {
                optionRefs.current[optionIndex] = node;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => {
                if (disabled) return;
                onSelect(option.id);
              }}
              onKeyDown={(event) => handleArrowKey(event, optionIndex)}
              className={cn(
                "relative flex min-h-14 w-full cursor-pointer items-start gap-3 rounded-xl border border-border/70 bg-background p-4 text-start text-sm font-medium leading-relaxed transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                isSelected && "border-primary bg-primary/5",
                disabled && "cursor-default opacity-90",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                  isSelected ? "border-primary text-primary" : "border-border text-muted-foreground",
                )}
                aria-hidden
              >
                {isSelected ? <Check className="h-3.5 w-3.5" /> : letters[optionIndex]}
              </span>
              <span
                className="min-w-0 flex-1 pt-0.5 text-start font-medium"
                dir="auto"
                style={{ unicodeBidi: "plaintext" }}
              >
                {option.text}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function QuizResultOptionMark({ correct }: { correct: boolean }) {
  return correct ? (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white">
      <Check className="h-3.5 w-3.5" />
    </span>
  ) : (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-destructive text-white">
      <X className="h-3.5 w-3.5" />
    </span>
  );
}
