import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
  clearS2Validation,
  evaluateS2Stage,
  initialS2State,
  isS2Complete,
  restoreS2State,
  type S2MissionState,
} from "@/lib/missions/s2/engine";
import type { ResolvedSection2Mission } from "@/lib/missions/s2/registry";
import {
  formatDisplayRange,
  pickLocale,
  websiteLessonTitleFromMissionLabel,
} from "@/lib/missions/s2/schema";
import { clearMissionState, loadMissionState, saveMissionState } from "@/lib/missions/storage";
import { cn } from "@/lib/utils";
import type { MissionReviewRequest } from "./LessonMission";

type Props = {
  mission: ResolvedSection2Mission;
  studentId: string;
  courseId: string;
  returnFocus?: boolean;
  onReviewRequest?: (payload: MissionReviewRequest) => void;
  onCompletedChange?: (complete: boolean) => void;
};

export default function Section2Mission({
  mission,
  studentId,
  courseId,
  returnFocus = false,
  onReviewRequest,
  onCompletedChange,
}: Props) {
  const { locale, dir, t } = useLanguage();
  const missionCopy = t.course.mission;
  const sectionRef = useRef<HTMLElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [storageNotice, setStorageNotice] = useState<"ok" | "unavailable" | "invalid">("ok");
  const [state, setState] = useState<S2MissionState>(() => initialS2State(mission));
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackOk, setFeedbackOk] = useState(false);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [hintOpen, setHintOpen] = useState(false);

  const ui = (key: string) => pickLocale(mission.ui[key] ?? { ar: key, en: key }, locale);
  const storageParams = useMemo(
    () => ({
      missionId: mission.id,
      version: String(mission.version),
      courseId,
      studentId,
    }),
    [mission.id, mission.version, courseId, studentId],
  );

  useEffect(() => {
    const loaded = loadMissionState(storageParams);
    setStorageNotice(loaded.notice === "unavailable" ? "unavailable" : loaded.notice);
    setState({ ...restoreS2State(mission, loaded.state), opened: true });
    setFeedback(null);
    setFeedbackOk(false);
    setWrongIds([]);
    setHintOpen(false);
  }, [mission, storageParams]);

  useEffect(() => {
    const result = saveMissionState(storageParams, state as never);
    if (result.notice === "unavailable") setStorageNotice("unavailable");
  }, [state, storageParams]);

  useEffect(() => {
    if (returnFocus) {
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      sectionRef.current?.focus({ preventScroll: true });
    }
  }, [returnFocus]);

  const missionDone = isS2Complete(mission, state) && state.screen >= mission.stages.length;
  useEffect(() => {
    onCompletedChange?.(missionDone);
  }, [missionDone, onCompletedChange]);

  const stepIndex = state.screen;
  const stage = stepIndex >= 0 && stepIndex < mission.stages.length ? mission.stages[stepIndex] : null;
  const showingSummary = state.screen >= mission.stages.length && isS2Complete(mission, state);
  const progressValue =
    stepIndex < 0
      ? 0
      : showingSummary
        ? 100
        : Math.round(((Math.max(stepIndex, 0) + (state.validated[stepIndex] ? 1 : 0)) / mission.stages.length) * 100);

  const invalidate = (patch: Partial<S2MissionState>) => {
    setState((prev) => {
      const next = { ...prev, ...patch };
      if (prev.screen >= 0 && prev.screen < mission.stages.length) {
        return clearS2Validation(next, prev.screen);
      }
      return next;
    });
    setFeedback(null);
    setFeedbackOk(false);
    setWrongIds([]);
  };

  const tryCheck = () => {
    if (!stage || stepIndex < 0) return;
    const result = evaluateS2Stage(stage, state);
    setWrongIds(result.wrongIds);
    setFeedbackOk(result.ok);
    if (result.messageKey === "empty") {
      setFeedback(locale === "en" ? "Complete this stage first." : "كمّل المرحلة دي الأول.");
      return;
    }
    setFeedback(pickLocale(result.ok ? stage.success : stage.incorrect, locale));
    if (result.ok) {
      setState((prev) => {
        const validated = [...prev.validated];
        validated[stepIndex] = true;
        return { ...prev, validated };
      });
    }
  };

  const continueMission = () => {
    if (stepIndex < 0) {
      setState((prev) => ({ ...prev, screen: 0 }));
      setFeedback(null);
      setFeedbackOk(false);
      setHintOpen(false);
      return;
    }
    if (!state.validated[stepIndex]) return;
    const nextScreen = stepIndex + 1;
    if (nextScreen >= mission.stages.length) {
      if (!isS2Complete(mission, state)) return;
      setState((prev) => ({ ...prev, screen: mission.stages.length }));
    } else {
      setState((prev) => ({ ...prev, screen: nextScreen }));
    }
    setFeedback(null);
    setFeedbackOk(false);
    setWrongIds([]);
    setHintOpen(false);
  };

  const goBack = () => {
    if (state.screen <= -1) return;
    setState((prev) => ({ ...prev, screen: Math.max(-1, prev.screen - 1) }));
    setFeedback(null);
    setFeedbackOk(false);
    setWrongIds([]);
    setHintOpen(false);
  };

  const handleRestart = () => {
    const ok = window.confirm(
      locale === "en"
        ? "Restart this mission? Your answers for this mission only will be cleared."
        : "تعيد المهمة من الأول؟ هتتمسح إجابات المهمة دي بس.",
    );
    if (!ok) return;
    clearMissionState(storageParams);
    setState(initialS2State(mission));
    setFeedback(null);
    setFeedbackOk(false);
    setWrongIds([]);
    setHintOpen(false);
  };

  const moveOrder = (stageId: string, index: number, direction: -1 | 1) => {
    const current = state.order[stageId] ?? [];
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= current.length) return;
    const next = [...current];
    const [item] = next.splice(index, 1);
    next.splice(nextIndex, 0, item);
    invalidate({ order: { ...state.order, [stageId]: next } });
    requestAnimationFrame(() => cardRefs.current[item]?.focus());
  };

  const openReview = () => {
    if (!stage) return;
    onReviewRequest?.({
      lessonTitle: websiteLessonTitleFromMissionLabel(stage.lesson),
      displayRange: formatDisplayRange(stage.review.startSeconds, stage.review.endSeconds),
      startSeconds: stage.review.startSeconds,
      endSeconds: stage.review.endSeconds,
    });
  };

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      className={cn(
        "space-y-4 rounded-2xl border border-border/70 bg-card p-4 shadow-sm outline-none sm:p-6",
        locale === "ar" && "font-arabic",
      )}
      dir={dir}
      lang={locale}
    >
      <div className="space-y-1 border-b border-border/50 pb-3">
        <h2 className="text-lg font-semibold sm:text-xl">{pickLocale(mission.title, locale)}</h2>
        {storageNotice === "unavailable" ? (
          <p className="text-xs text-amber-700">
            {locale === "en"
              ? "Progress won’t be saved on this device."
              : "التقدّم لن يُحفظ على هذا الجهاز."}
          </p>
        ) : null}
      </div>

      <Progress value={progressValue} className="h-2" />

      {showingSummary ? (
        <div className="space-y-4">
          <p className="text-sm leading-relaxed">{pickLocale(mission.completion, locale)}</p>
          <div className="rounded-xl border border-border/60 bg-secondary/30 p-3 text-sm">
            <p className="text-xs font-semibold text-muted-foreground">CV</p>
            <p className="mt-2" dir="auto" style={{ unicodeBidi: "plaintext" }}>
              {pickLocale(mission.fixture.cv, locale)}
            </p>
          </div>
          <p className="text-sm font-medium text-primary">{ui("complete")}</p>
          <Button type="button" variant="outline" onClick={handleRestart}>
            {ui("restart")}
          </Button>
        </div>
      ) : stepIndex < 0 ? (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed">{pickLocale(mission.intro, locale)}</p>
          <div className="rounded-xl border border-border/60 bg-secondary/30 p-3 text-sm">
            <p className="text-xs font-semibold text-muted-foreground">CV</p>
            <p className="mt-1" dir="auto" style={{ unicodeBidi: "plaintext" }}>
              {pickLocale(mission.fixture.cv, locale)}
            </p>
          </div>
          <Button type="button" onClick={continueMission}>
            {ui("start")}
          </Button>
        </div>
      ) : stage ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-muted-foreground">
              {ui("progress")}: {stepIndex + 1}/{mission.stages.length}
            </p>
            <h3 className="w-full text-base font-semibold sm:w-auto">{pickLocale(stage.title, locale)}</h3>
          </div>

          <div className="rounded-xl border border-border/60 bg-secondary/30 p-3">
            <p className="text-sm leading-relaxed">{pickLocale(stage.dialogue, locale)}</p>
          </div>
          <p className="text-sm leading-relaxed">{pickLocale(stage.instruction, locale)}</p>

          {stage.type === "order" ? (
            <ol className="space-y-2">
              {(state.order[stage.id] ?? []).map((id, index) => {
                const item = stage.items.find((i) => i.id === id);
                if (!item) return null;
                const wrong = wrongIds.includes(id);
                return (
                  <li key={id}>
                    <div
                      ref={(el) => {
                        cardRefs.current[id] = el;
                      }}
                      tabIndex={-1}
                      className={cn(
                        "flex items-start gap-2 rounded-xl border bg-background p-3 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                        wrong ? "border-destructive/50" : "border-border/70",
                      )}
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold">
                        {index + 1}
                      </span>
                      <p className="min-w-0 flex-1 text-sm leading-relaxed" dir="ltr">
                        {pickLocale(item.label, locale)}
                      </p>
                      <div className="flex shrink-0 flex-col gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-10 w-10"
                          aria-label={missionCopy.moveUp}
                          disabled={index === 0}
                          onClick={() => moveOrder(stage.id, index, -1)}
                        >
                          <ChevronUp className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="h-10 w-10"
                          aria-label={missionCopy.moveDown}
                          disabled={index === (state.order[stage.id]?.length ?? 0) - 1}
                          onClick={() => moveOrder(stage.id, index, 1)}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : null}

          {stage.type === "multi" ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {stage.items.map((item) => {
                const selected = (state.multi[stage.id] ?? []).includes(item.id);
                const wrong = wrongIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      const current = state.multi[stage.id] ?? [];
                      const next = selected
                        ? current.filter((x) => x !== item.id)
                        : [...current, item.id];
                      invalidate({ multi: { ...state.multi, [stage.id]: next } });
                    }}
                    className={cn(
                      "rounded-xl border p-3 text-start text-sm transition-colors",
                      selected ? "border-primary bg-primary/5" : "border-border/70 bg-background",
                      wrong && "border-destructive/50",
                    )}
                  >
                    {pickLocale(item.label, locale)}
                  </button>
                );
              })}
            </div>
          ) : null}

          {stage.type === "match" ? (
            <div className="space-y-3">
              {stage.items.map((item) => {
                const wrong = wrongIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_minmax(10rem,14rem)] sm:items-center",
                      wrong ? "border-destructive/50" : "border-border/70",
                    )}
                  >
                    <p className="text-sm" dir="auto" style={{ unicodeBidi: "plaintext" }}>
                      {pickLocale(item.label, locale)}
                    </p>
                    <Select
                      value={state.match[stage.id]?.[item.id] ?? undefined}
                      onValueChange={(value) => {
                        invalidate({
                          match: {
                            ...state.match,
                            [stage.id]: { ...(state.match[stage.id] ?? {}), [item.id]: value },
                          },
                        });
                      }}
                    >
                      <SelectTrigger className={cn(wrong && "border-destructive")}>
                        <SelectValue placeholder={locale === "en" ? "Choose…" : "اختَر…"} />
                      </SelectTrigger>
                      <SelectContent>
                        {stage.targets.map((target) => (
                          <SelectItem key={target.id} value={target.id}>
                            {pickLocale(target.label, locale)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}

              {stage.id === "test" && feedbackOk ? (
                <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
                  <p className="text-xs font-semibold text-muted-foreground">CV</p>
                  <p>{pickLocale(mission.fixture.cv, locale)}</p>
                  <div className="space-y-1 border-t border-border/40 pt-2 font-mono text-xs" dir="ltr">
                    <p>&gt; What are Noor’s skills?</p>
                    <p>Python and SQL</p>
                    <p>&gt; What university did Noor attend?</p>
                    <p>Not stated in the CV</p>
                    <p>&gt; exit</p>
                    <p>Conversation closed</p>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={goBack}>
              {ui("back")}
            </Button>
            <Button type="button" onClick={tryCheck}>
              {ui("check")}
            </Button>
            {feedbackOk && state.validated[stepIndex] ? (
              <Button type="button" onClick={continueMission}>
                {ui("next")}
              </Button>
            ) : null}
            <Button type="button" variant="ghost" onClick={() => setHintOpen((v) => !v)}>
              <Lightbulb className="me-1 h-4 w-4" />
              {ui("hint")}
            </Button>
            <Button type="button" variant="ghost" onClick={openReview}>
              {ui("review")}
            </Button>
          </div>

          {hintOpen ? (
            <p className="rounded-lg bg-secondary/40 px-3 py-2 text-sm leading-relaxed">
              {pickLocale(stage.hint, locale)}
            </p>
          ) : null}

          <div aria-live="polite" aria-atomic="true">
            {feedback ? (
              <p
                className={cn(
                  "rounded-lg px-3 py-2 text-sm leading-relaxed",
                  feedbackOk
                    ? "border border-emerald-500/30 bg-emerald-500/5 text-emerald-900"
                    : "border border-destructive/30 bg-destructive/5 text-destructive",
                )}
              >
                {feedback}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
