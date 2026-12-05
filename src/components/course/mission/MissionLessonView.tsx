import { useEffect, useRef } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, ListVideo, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { ResolvedMission } from "@/lib/missions/registry";
import type { ResolvedSection2Mission } from "@/lib/missions/s2/registry";
import type { ResolvedSection3Mission } from "@/lib/missions/s3/registry";
import type { ResolvedSection4Mission } from "@/lib/missions/s4/registry";
import type { ResolvedSection6Mission } from "@/lib/missions/s6/registry";
import type { ResolvedSection7Mission } from "@/lib/missions/s7/registry";
import type { ResolvedSection8Mission } from "@/lib/missions/s8/registry";
import type { ResolvedSection11Mission } from "@/lib/missions/s11/registry";
import { pickLocale as pickS2Locale } from "@/lib/missions/s2/schema";
import { pickLocale as pickS3Locale } from "@/lib/missions/s3/schema";
import { pickLocale as pickS4Locale } from "@/lib/missions/s4/schema";
import { pickLocale as pickS6Locale } from "@/lib/missions/s6/schema";
import { pickLocale as pickS7Locale } from "@/lib/missions/s7/schema";
import { pickLocale as pickS8Locale } from "@/lib/missions/s8/schema";
import { pickLocale as pickS11Locale } from "@/lib/missions/s11/schema";
import { cn } from "@/lib/utils";
import LessonMission, { type MissionReviewRequest } from "./LessonMission";
import Section2Mission from "./Section2Mission";
import Section3Mission from "./Section3Mission";
import Section4Mission from "./Section4Mission";
import Section6Mission from "./Section6Mission";
import Section7Mission from "./Section7Mission";
import Section8Mission from "./Section8Mission";
import Section11Mission from "./Section11Mission";

type Props = {
  mission:
    | ResolvedMission
    | ResolvedSection2Mission
    | ResolvedSection3Mission
    | ResolvedSection4Mission
    | ResolvedSection6Mission
    | ResolvedSection7Mission
    | ResolvedSection8Mission
    | ResolvedSection11Mission;
  studentId: string;
  courseId: string;
  title: string;
  completed: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  completing?: boolean;
  position: { index: number; total: number; chapterLabel: string; nextTitle?: string | null };
  returnFocus?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToggleComplete: () => void;
  onOpenOutline?: () => void;
  onReviewRequest?: (payload: MissionReviewRequest) => void;
};

function isSection2(mission: Props["mission"]): mission is ResolvedSection2Mission {
  return "kind" in mission && mission.kind === "section2";
}

function isSection3(mission: Props["mission"]): mission is ResolvedSection3Mission {
  return "kind" in mission && mission.kind === "section3";
}

function isSection4(mission: Props["mission"]): mission is ResolvedSection4Mission {
  return "kind" in mission && mission.kind === "section4";
}

function isSection6(mission: Props["mission"]): mission is ResolvedSection6Mission {
  return "kind" in mission && mission.kind === "section6";
}

function isSection7(mission: Props["mission"]): mission is ResolvedSection7Mission {
  return "kind" in mission && mission.kind === "section7";
}

function isSection8(mission: Props["mission"]): mission is ResolvedSection8Mission {
  return "kind" in mission && mission.kind === "section8";
}

function isSection11(mission: Props["mission"]): mission is ResolvedSection11Mission {
  return "kind" in mission && mission.kind === "section11";
}

export default function MissionLessonView({
  mission,
  studentId,
  courseId,
  title,
  completed,
  hasPrev,
  hasNext,
  completing,
  position,
  returnFocus,
  onPrev,
  onNext,
  onToggleComplete,
  onOpenOutline,
  onReviewRequest,
}: Props) {
  const { t, dir, locale } = useLanguage();
  const copy = t.course.mission;
  const autoMarkedRef = useRef(false);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const section2 = isSection2(mission);
  const section3 = isSection3(mission);
  const section4 = isSection4(mission);
  const section6 = isSection6(mission);
  const section7 = isSection7(mission);
  const section8 = isSection8(mission);
  const section11 = isSection11(mission);
  const staged = section2 || section3 || section4 || section6 || section7 || section8 || section11;
  const PrevIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const NextIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [title]);

  const subtitle = section11
    ? pickS11Locale(mission.title, locale)
    : section8
      ? pickS8Locale(mission.title, locale)
      : section7
        ? pickS7Locale(mission.title, locale)
        : section6
          ? pickS6Locale(mission.title, locale)
          : section4
            ? pickS4Locale(mission.title, locale)
            : section3
              ? pickS3Locale(mission.title, locale)
              : section2
                ? pickS2Locale(mission.title, locale)
                : mission.subtitle;
  const durationLabel = staged
    ? copy.aboutMinutes.replace("{minutes}", String(mission.estimatedMinutes))
    : copy.durationEstimate
        .replace("{min}", String(mission.targetDurationMinutes.min))
        .replace("{max}", String(mission.targetDurationMinutes.max));

  const onCompletedChange = (done: boolean) => {
    if (!done) {
      autoMarkedRef.current = false;
      return;
    }
    if (!completed && !autoMarkedRef.current) {
      autoMarkedRef.current = true;
      onToggleComplete();
    }
  };

  return (
    <main
      className={cn(
        "min-w-0 flex-1 space-y-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:space-y-6 lg:pb-0",
        locale === "ar" && "font-arabic",
      )}
      dir={dir}
      lang={locale}
    >
      <header className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">
          {position.chapterLabel ? `${position.chapterLabel} · ` : null}
          {position.index}/{position.total}
        </p>
        <h1 ref={titleRef} tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none sm:text-3xl">{title}</h1>
        <p className="text-sm text-muted-foreground">
          {subtitle} · {durationLabel}
        </p>
      </header>

      {section11 ? (
        <Section11Mission
          mission={mission}
          studentId={studentId}
          courseId={courseId}
          returnFocus={returnFocus}
          onReviewRequest={onReviewRequest}
          onCompletedChange={onCompletedChange}
        />
      ) : section8 ? (
        <Section8Mission
          mission={mission}
          studentId={studentId}
          courseId={courseId}
          returnFocus={returnFocus}
          onReviewRequest={onReviewRequest}
          onCompletedChange={onCompletedChange}
        />
      ) : section7 ? (
        <Section7Mission
          mission={mission}
          studentId={studentId}
          courseId={courseId}
          returnFocus={returnFocus}
          onReviewRequest={onReviewRequest}
          onCompletedChange={onCompletedChange}
        />
      ) : section6 ? (
        <Section6Mission
          mission={mission}
          studentId={studentId}
          courseId={courseId}
          returnFocus={returnFocus}
          onReviewRequest={onReviewRequest}
          onCompletedChange={onCompletedChange}
        />
      ) : section4 ? (
        <Section4Mission
          mission={mission}
          studentId={studentId}
          courseId={courseId}
          returnFocus={returnFocus}
          onReviewRequest={onReviewRequest}
          onCompletedChange={onCompletedChange}
        />
      ) : section3 ? (
        <Section3Mission
          mission={mission}
          studentId={studentId}
          courseId={courseId}
          returnFocus={returnFocus}
          onReviewRequest={onReviewRequest}
          onCompletedChange={onCompletedChange}
        />
      ) : section2 ? (
        <Section2Mission
          mission={mission}
          studentId={studentId}
          courseId={courseId}
          returnFocus={returnFocus}
          onReviewRequest={onReviewRequest}
          onCompletedChange={onCompletedChange}
        />
      ) : (
        <LessonMission
          mission={mission}
          studentId={studentId}
          courseId={courseId}
          returnFocus={returnFocus}
          standalone
          onReviewRequest={onReviewRequest}
          onCompletedChange={onCompletedChange}
        />
      )}

      <div className="hidden flex-wrap items-center justify-between gap-3 border-t border-border pt-5 lg:flex">
        <Button variant="outline" size="lg" disabled={!hasPrev || completing} onClick={onPrev}>
          <PrevIcon className="me-1 h-4 w-4" />
          {copy.previous}
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={completed ? "secondary" : "outline"}
            size="lg"
            disabled={completing}
            onClick={onToggleComplete}
          >
            {completing ? (
              <Loader2 className="me-2 h-4 w-4 animate-spin" />
            ) : completed ? (
              <CheckCircle2 className="me-2 h-4 w-4 text-emerald-600" />
            ) : (
              <Circle className="me-2 h-4 w-4" />
            )}
            {completed ? copy.completed : copy.markComplete}
          </Button>
          <Button size="lg" disabled={!hasNext || completing} onClick={onNext}>
            {copy.next}
            <NextIcon className="ms-1 h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-[60] border-t border-border bg-background/95 px-3 pt-2.5 backdrop-blur supports-[backdrop-filter]:bg-background/85 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden phoneLandscape:h-12 phoneLandscape:px-2 phoneLandscape:py-1">
        <div className="mx-auto flex max-w-3xl items-stretch gap-2">
          {onOpenOutline ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-11 w-11 shrink-0"
              aria-label={copy.courseContent}
              onClick={onOpenOutline}
            >
              <ListVideo className="h-4 w-4" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-11 w-11 shrink-0"
            aria-label={copy.previousLesson}
            disabled={!hasPrev || completing}
            onClick={onPrev}
          >
            <PrevIcon className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant={completed ? "secondary" : "outline"}
            className="h-11 min-w-0 flex-1 gap-1.5 px-3 sm:px-4"
            disabled={completing}
            onClick={onToggleComplete}
          >
            {completing ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : completed ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <Circle className="h-4 w-4 shrink-0" />
            )}
            <span className="truncate text-xs sm:text-sm">{completed ? copy.done : copy.complete}</span>
          </Button>
          <Button
            type="button"
            className="h-11 min-w-0 flex-[1.4] flex-col gap-0 px-3 py-1.5 sm:px-4"
            disabled={!hasNext || completing}
            onClick={onNext}
          >
            <span className="inline-flex items-center text-sm font-semibold leading-none">
              {copy.next}
              <NextIcon className="ms-1 h-3.5 w-3.5" />
            </span>
            {position.nextTitle ? (
              <span className="mt-0.5 hidden max-w-full truncate text-[10px] font-normal opacity-80 sm:block">
                {position.nextTitle}
              </span>
            ) : null}
          </Button>
        </div>
      </div>
    </main>
  );
}
