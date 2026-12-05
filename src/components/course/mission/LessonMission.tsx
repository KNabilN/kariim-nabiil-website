import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
  clearStepValidation,
  evaluateStep,
  initialState,
  isComplete,
  restoreState,
  type MissionState,
} from "@/lib/missions/engine";
import type { ResolvedMission } from "@/lib/missions/registry";
import type { MissionReview } from "@/lib/missions/schema";
import {
  clearMissionState,
  loadMissionState,
  saveMissionState,
} from "@/lib/missions/storage";
import { cn } from "@/lib/utils";
import FitScene from "./FitScene";
import GenerationScene from "./GenerationScene";
import MissionSummary from "./MissionSummary";
import ModelScene from "./ModelScene";
import PromptScene from "./PromptScene";
import RouteScene from "./RouteScene";

export type MissionReviewRequest = {
  lessonTitle: string;
  displayRange: string;
  startSeconds: number;
  endSeconds: number;
};

type Props = {
  mission: ResolvedMission;
  studentId: string;
  courseId: string;
  returnFocus?: boolean;
  /** When true, render as a full lesson page (always open, no collapse chrome). */
  standalone?: boolean;
  onReviewRequest?: (payload: MissionReviewRequest) => void;
  onCompletedChange?: (complete: boolean) => void;
};

export default function LessonMission({
  mission,
  studentId,
  courseId,
  returnFocus = false,
  standalone = false,
  onReviewRequest,
  onCompletedChange,
}: Props) {
  const { t, dir, locale } = useLanguage();
  const copy = t.course.mission;
  const sectionRef = useRef<HTMLElement | null>(null);
  const [storageNotice, setStorageNotice] = useState<"ok" | "unavailable" | "invalid">("ok");
  const [state, setState] = useState<MissionState>(() => initialState(mission));
  const [feedback, setFeedback] = useState<string[] | null>(null);
  const [feedbackOk, setFeedbackOk] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);

  const storageParams = useMemo(
    () => ({
      missionId: mission.id,
      version: mission.version,
      courseId,
      studentId,
    }),
    [mission.id, mission.version, courseId, studentId],
  );

  useEffect(() => {
    const loaded = loadMissionState(storageParams);
    setStorageNotice(loaded.notice === "unavailable" ? "unavailable" : loaded.notice);
    const restored = restoreState(mission, loaded.state);
    setState(standalone ? { ...restored, opened: true } : restored);
    setFeedback(null);
    setFeedbackOk(false);
    setHintOpen(false);
  }, [mission, storageParams, standalone]);

  useEffect(() => {
    const result = saveMissionState(storageParams, state);
    if (result.notice === "unavailable") setStorageNotice("unavailable");
  }, [state, storageParams]);

  useEffect(() => {
    if (returnFocus) {
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      sectionRef.current?.focus({ preventScroll: true });
    }
  }, [returnFocus]);

  const missionDone = isComplete(mission, state) && state.screen >= mission.steps.length;
  useEffect(() => {
    onCompletedChange?.(missionDone);
  }, [missionDone, onCompletedChange]);

  const updateState = (updater: (prev: MissionState) => MissionState) => {
    setState((prev) => updater(prev));
  };

  const invalidateCurrent = (patch: Partial<MissionState>) => {
    updateState((prev) => {
      const next = { ...prev, ...patch };
      if (prev.screen >= 0 && prev.screen < mission.steps.length) {
        return clearStepValidation(next, prev.screen);
      }
      return next;
    });
    setFeedback(null);
    setFeedbackOk(false);
  };

  const stepIndex = state.screen;
  const step = stepIndex >= 0 && stepIndex < mission.steps.length ? mission.steps[stepIndex] : null;
  const showingSummary = state.screen >= mission.steps.length && isComplete(mission, state);
  const progressValue =
    stepIndex < 0
      ? 0
      : showingSummary
        ? 100
        : Math.round(((Math.max(stepIndex, 0) + (state.validated[stepIndex] ? 1 : 0)) / mission.steps.length) * 100);

  const tryDecision = () => {
    if (!step || stepIndex < 0) return;
    const result = evaluateStep(mission, state, stepIndex);
    setFeedback(result.messages);
    setFeedbackOk(result.ok);
    if (result.ok) {
      updateState((prev) => {
        const validated = [...prev.validated];
        validated[stepIndex] = true;
        return { ...prev, validated };
      });
    }
  };

  const continueMission = () => {
    if (stepIndex < 0) {
      updateState((prev) => ({ ...prev, screen: 0, opened: true }));
      setFeedback(null);
      setFeedbackOk(false);
      setHintOpen(false);
      return;
    }
    if (!state.validated[stepIndex]) return;
    const nextScreen = stepIndex + 1;
    if (nextScreen >= mission.steps.length) {
      if (!isComplete(mission, state)) return;
      updateState((prev) => ({ ...prev, screen: mission.steps.length }));
    } else {
      updateState((prev) => ({ ...prev, screen: nextScreen }));
    }
    setFeedback(null);
    setFeedbackOk(false);
    setHintOpen(false);
  };

  const goBack = () => {
    if (state.screen <= -1) return;
    updateState((prev) => ({ ...prev, screen: Math.max(-1, prev.screen - 1) }));
    setFeedback(null);
    setFeedbackOk(false);
    setHintOpen(false);
  };

  const handleRetry = () => {
    clearMissionState(storageParams);
    const next = { ...initialState(mission), opened: true, screen: -1 };
    setState(next);
    setFeedback(null);
    setFeedbackOk(false);
    setHintOpen(false);
  };

  const openReview = (review: MissionReview) => {
    onReviewRequest?.({
      lessonTitle: review.lessonTitle,
      displayRange: review.displayRange,
      startSeconds: review.startSeconds,
      endSeconds: review.endSeconds,
    });
  };

  const opened = standalone || Boolean(state.opened);

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      className={cn(
        "space-y-3 outline-none",
        standalone
          ? "rounded-2xl border border-border/70 bg-card p-4 shadow-sm sm:p-6"
          : "rounded-xl border border-border/60 bg-card p-4 sm:p-5",
        locale === "ar" && "font-arabic",
      )}
      dir={dir}
      lang={locale}
    >
      {!standalone ? (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold">{copy.cardTitle}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{copy.cardSubtitle}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => updateState((prev) => ({ ...prev, opened: !prev.opened }))}
          >
            {opened ? copy.collapse : copy.expand}
            {opened ? <ChevronUp className="ms-1 h-4 w-4" /> : <ChevronDown className="ms-1 h-4 w-4" />}
          </Button>
        </div>
      ) : (
        <div className="space-y-1 border-b border-border/50 pb-3">
          <h2 className="text-lg font-semibold sm:text-xl">{mission.title}</h2>
          <p className="text-sm text-muted-foreground">{mission.subtitle}</p>
        </div>
      )}

      {!opened ? (
        <Button
          type="button"
          onClick={() =>
            updateState((prev) => ({
              ...prev,
              opened: true,
              screen: prev.screen < 0 ? -1 : prev.screen,
            }))
          }
        >
          {state.screen > -1 || state.validated.some(Boolean) ? copy.continueOpen : copy.start}
        </Button>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">{mission.runtime.displayNotice}</p>
          {storageNotice === "unavailable" ? (
            <p className="text-xs text-amber-700">{copy.notSavedNotice}</p>
          ) : null}

          <Progress value={progressValue} className="h-2" />

          {showingSummary ? (
            <MissionSummary mission={mission} state={state} onRetry={handleRetry} />
          ) : stepIndex < 0 ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-border/60 bg-secondary/30 p-3">
                <p className="text-xs font-semibold text-muted-foreground">
                  {mission.story.clientName} · {mission.story.clientRole}
                </p>
                <p className="mt-2 text-sm leading-relaxed" dir="auto" style={{ unicodeBidi: "plaintext" }}>
                  {mission.story.intro}
                </p>
              </div>
              <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
                {mission.story.brief.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                {copy.durationEstimate
                  .replace("{min}", String(mission.targetDurationMinutes.min))
                  .replace("{max}", String(mission.targetDurationMinutes.max))}
              </p>
              <Button type="button" onClick={continueMission}>
                {mission.story.introCta}
              </Button>
            </div>
          ) : step ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-muted-foreground">
                  {copy.stationOf
                    .replace("{current}", String(stepIndex + 1))
                    .replace("{total}", String(mission.steps.length))}
                </p>
                <h4 className="w-full text-base font-semibold sm:w-auto">{step.title}</h4>
              </div>

              <div className="rounded-xl border border-border/60 bg-secondary/30 p-3">
                <p className="text-xs font-semibold text-muted-foreground">{mission.story.clientName}</p>
                <p className="mt-1 text-sm leading-relaxed" dir="auto" style={{ unicodeBidi: "plaintext" }}>
                  {step.clientMessage}
                </p>
              </div>
              <p className="text-sm leading-relaxed">{step.instruction}</p>

              {step.id === "route" ? (
                <RouteScene
                  step={step}
                  state={state}
                  onChange={(routes) => invalidateCurrent({ routes })}
                />
              ) : null}
              {step.id === "fit" ? (
                <FitScene
                  mission={mission}
                  step={step}
                  state={state}
                  onChange={({ m, k }) => invalidateCurrent({ m, k })}
                />
              ) : null}
              {step.id === "generation" ? (
                <GenerationScene
                  mission={mission}
                  step={step}
                  state={state}
                  onOrderChange={(order) => invalidateCurrent({ order, samples: 0, lastToken: "" })}
                  onTemperatureChange={(temperature) => invalidateCurrent({ temperature })}
                  onSample={({ samples, lastToken }) => {
                    invalidateCurrent({ samples, lastToken });
                  }}
                />
              ) : null}
              {step.id === "prompt" ? (
                <PromptScene
                  mission={mission}
                  step={step}
                  state={state}
                  stepIndex={stepIndex}
                  onChange={(promptCards) => invalidateCurrent({ promptCards })}
                />
              ) : null}
              {step.id === "model" ? (
                <ModelScene
                  mission={mission}
                  step={step}
                  state={state}
                  onChange={(modelId) => invalidateCurrent({ modelId })}
                />
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={goBack}>
                  {copy.back}
                </Button>
                <Button type="button" onClick={tryDecision}>
                  {copy.tryDecision}
                </Button>
                {feedbackOk && state.validated[stepIndex] ? (
                  <Button type="button" onClick={continueMission}>
                    {copy.continueMission}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setHintOpen((v) => !v)}
                >
                  <Lightbulb className="me-1 h-4 w-4" />
                  {hintOpen ? copy.hideHint : copy.showHint}
                </Button>
              </div>

              {hintOpen ? (
                <p className="rounded-lg bg-secondary/40 px-3 py-2 text-sm leading-relaxed">{step.hint}</p>
              ) : null}

              <div aria-live="polite" aria-atomic="true" className="space-y-2">
                {feedback?.map((message) => (
                  <p
                    key={message}
                    className={cn(
                      "rounded-lg px-3 py-2 text-sm leading-relaxed",
                      feedbackOk
                        ? "border border-emerald-500/30 bg-emerald-500/5 text-emerald-900"
                        : "border border-destructive/30 bg-destructive/5 text-destructive",
                    )}
                  >
                    {message}
                  </p>
                ))}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground">{copy.reviewTitle}</p>
                <ul className="space-y-1">
                  {step.reviews.map((review) => (
                    <li key={`${review.lessonTitle}-${review.displayRange}`}>
                      <button
                        type="button"
                        className="text-start text-sm text-primary underline-offset-2 hover:underline"
                        onClick={() => openReview(review)}
                      >
                        {review.lessonNumber} {review.lessonTitle} — {review.topic} · {copy.reviewAt}{" "}
                        <bdi dir="ltr">{review.displayRange}</bdi>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
