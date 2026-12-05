import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import LessonQuiz from "@/components/course/quiz/LessonQuiz";
import Section4Mission from "@/components/course/mission/Section4Mission";
import { useLanguage } from "@/i18n/LanguageProvider";
import { getQuizForLesson } from "@/lib/quizzes/registry";
import { getSection4Mission, shouldExposeSection4MissionPreview } from "@/lib/missions/s4/registry";
import { cn } from "@/lib/utils";

const PREVIEW_LESSONS = [
  "Agentic System Mindset",
  "What is an AI Agent?",
  "Prompt Chaining",
  "Router",
  "Parallelization",
  "Async",
  "Orchestration",
  "Reviewer Optimizer",
  "Gradio",
  "Practice",
] as const;

export default function Section4Preview() {
  const { locale, setLocale, dir } = useLanguage();
  const [lessonTitle, setLessonTitle] = useState<(typeof PREVIEW_LESSONS)[number]>("What is an AI Agent?");
  const [tab, setTab] = useState<"quiz" | "mission">("quiz");

  const quiz = useMemo(
    () => getQuizForLesson("Agentic Design Patterns", lessonTitle, locale),
    [lessonTitle, locale],
  );
  const mission = getSection4Mission();

  if (!import.meta.env.DEV || !shouldExposeSection4MissionPreview()) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className={cn("min-h-screen bg-background px-4 py-6 sm:px-6", locale === "ar" && "font-arabic")} dir={dir}>
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="space-y-2 border-b border-border pb-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">DEV preview · unpublished</p>
          <h1 className="text-2xl font-bold">Section 4 quizzes + mission</h1>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={locale === "ar" ? "default" : "outline"} onClick={() => setLocale("ar")}>
              العربية
            </Button>
            <Button type="button" size="sm" variant={locale === "en" ? "default" : "outline"} onClick={() => setLocale("en")}>
              English
            </Button>
            <Button type="button" size="sm" variant={tab === "quiz" ? "default" : "outline"} onClick={() => setTab("quiz")}>
              Quiz
            </Button>
            <Button type="button" size="sm" variant={tab === "mission" ? "default" : "outline"} onClick={() => setTab("mission")}>
              Mission
            </Button>
          </div>
        </header>

        {tab === "quiz" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {PREVIEW_LESSONS.map((title) => (
                <Button
                  key={title}
                  type="button"
                  size="sm"
                  variant={lessonTitle === title ? "default" : "outline"}
                  onClick={() => setLessonTitle(title)}
                >
                  {title}
                </Button>
              ))}
            </div>
            {quiz ? (
              <LessonQuiz quiz={quiz} studentId="dev-preview" courseId="dev-preview" />
            ) : (
              <p className="text-sm text-destructive">Quiz mapping failed for {lessonTitle}</p>
            )}
          </div>
        ) : mission ? (
          <Section4Mission mission={mission} studentId="dev-preview" courseId="dev-preview" />
        ) : (
          <p className="text-sm text-destructive">Section 4 mission failed to load</p>
        )}
      </div>
    </div>
  );
}
