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
  clearS6Validation,
  evaluateS6Stage,
  initialS6State,
  isS6Complete,
  restoreS6State,
  runCaseSimulation,
  type S6MissionState,
} from "@/lib/missions/s6/engine";
import type { ResolvedSection6Mission } from "@/lib/missions/s6/registry";
import { lessonTitleFromMissionLesson, pickLocale } from "@/lib/missions/s6/schema";
import { clearMissionState, loadMissionState, saveMissionState } from "@/lib/missions/storage";
import { cn } from "@/lib/utils";
import type { MissionReviewRequest } from "./LessonMission";

type Props = {
  mission: ResolvedSection6Mission;
  studentId: string;
  courseId: string;
  returnFocus?: boolean;
  onReviewRequest?: (payload: MissionReviewRequest) => void;
  onCompletedChange?: (complete: boolean) => void;
};

const UI_FALLBACKS: Record<string, { ar: string; en: string }> = {
  start: { ar: "ابدأ", en: "Start" },
  check: { ar: "تحقق", en: "Check" },
  back: { ar: "رجوع", en: "Back" },
  next: { ar: "التالي", en: "Next" },
  hint: { ar: "تلميح", en: "Hint" },
  review: { ar: "راجع الدرس", en: "Review lesson" },
  progress: { ar: "التقدم", en: "Progress" },
  done: { ar: "المهمة اكتملت", en: "Mission complete" },
  reset: { ar: "ابدأ المهمة من جديد", en: "Reset mission" },
  test: { ar: "شغّل المحاكاة", en: "Run simulation" },
  retry: { ar: "حاول تاني", en: "Try again" },
  predict: { ar: "الإجراء المتوقع", en: "Predicted action" },
  log: { ar: "سجل الإشعارات التجريبي", en: "Mock notification log" },
  empty: { ar: "مفيش إشعارات", en: "No notifications" },
  simulation: { ar: "محاكاة تعليمية", en: "Educational simulation" },
  success: { ar: "المرحلة اكتملت", en: "Stage completed" },
  failure: { ar: "راجع وحاول تاني", en: "Review and retry" },
};

const STATUS_KEYS = ["none", "recorded", "invalid", "denied", "duplicate"] as const;

export default function Section6Mission({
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
  const skipNextSaveRef = useRef(true);
  const [storageNotice, setStorageNotice] = useState<"ok" | "unavailable" | "invalid">("ok");
  const [state, setState] = useState<S6MissionState>(() => initialS6State(mission));
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackOk, setFeedbackOk] = useState(false);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [hintOpen, setHintOpen] = useState(false);

  const ui = (key: string) => {
    const text = mission.ui[key] ?? UI_FALLBACKS[key];
    return text ? pickLocale(text, locale) : key;
  };

  const actionLabel = (key: string) => {
    const text = mission.actionLabels[key];
    return text ? pickLocale(text, locale) : key;
  };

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
    skipNextSaveRef.current = true;
    setStorageNotice(loaded.notice === "unavailable" ? "unavailable" : loaded.notice);
    setState({ ...restoreS6State(mission, loaded.state), opened: true });
    setFeedback(null);
    setFeedbackOk(false);
    setWrongIds([]);
    setHintOpen(false);
  }, [mission, storageParams]);

  useEffect(() => {
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    const result = saveMissionState(storageParams, state);
    if (result.notice === "unavailable") setStorageNotice("unavailable");
  }, [state, storageParams]);

  useEffect(() => {
    if (!returnFocus) return;
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    sectionRef.current?.focus({ preventScroll: true });
  }, [returnFocus]);

  const missionDone = isS6Complete(mission, state) && state.screen >= mission.stages.length;
  useEffect(() => {
    onCompletedChange?.(missionDone);
  }, [missionDone, onCompletedChange]);

  const stepIndex = state.screen;
  const stage = stepIndex >= 0 && stepIndex < mission.stages.length ? mission.stages[stepIndex] : null;
  const showingSummary = state.screen >= mission.stages.length && isS6Complete(mission, state);
  const progressValue =
    stepIndex < 0
      ? 0
      : showingSummary
        ? 100
        : Math.round(
            ((Math.max(stepIndex, 0) + (state.validated[stepIndex] ? 1 : 0)) /
              mission.stages.length) *
              100,
          );

  const resetFeedback = () => {
    setFeedback(null);
    setFeedbackOk(false);
    setWrongIds([]);
  };

  const invalidate = (patch: Partial<S6MissionState>) => {
    setState((previous) => {
      const next = { ...previous, ...patch };
      return previous.screen >= 0 && previous.screen < mission.stages.length
        ? clearS6Validation(next, previous.screen)
        : next;
    });
    resetFeedback();
  };

  const tryCheck = () => {
    if (!stage || stepIndex < 0) return;
    const result = evaluateS6Stage(mission, stage, state);
    setWrongIds(result.wrongIds);
    setFeedbackOk(result.ok);
    setFeedback(
      result.messageKey === "empty"
        ? locale === "en"
          ? "Complete every item in this stage first."
          : "كمّل كل عناصر المرحلة دي الأول."
        : pickLocale(result.ok ? stage.success : stage.failure, locale),
    );
    if (result.ok) {
      setState((previous) => {
        const validated = [...previous.validated];
        validated[stepIndex] = true;
        return { ...previous, validated };
      });
    }
  };

  const continueMission = () => {
    if (stepIndex < 0) {
      setState((previous) => ({ ...previous, screen: 0, opened: true }));
      resetFeedback();
      setHintOpen(false);
      return;
    }
    if (!state.validated[stepIndex]) return;
    const nextScreen = stepIndex + 1;
    if (nextScreen >= mission.stages.length) {
      if (!isS6Complete(mission, state)) return;
      setState((previous) => ({ ...previous, screen: mission.stages.length }));
    } else {
      setState((previous) => ({ ...previous, screen: nextScreen }));
    }
    resetFeedback();
    setHintOpen(false);
  };

  const goBack = () => {
    if (state.screen <= -1) return;
    setState((previous) => ({ ...previous, screen: Math.max(-1, previous.screen - 1) }));
    resetFeedback();
    setHintOpen(false);
  };

  const handleRestart = () => {
    const accepted = window.confirm(
      locale === "en"
        ? "Restart this mission? Your answers for this mission only will be cleared."
        : "تعيد المهمة من الأول؟ هتتمسح إجابات المهمة دي بس.",
    );
    if (!accepted) return;
    clearMissionState(storageParams);
    setState(initialS6State(mission));
    resetFeedback();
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

  const lessonTitle = stage ? lessonTitleFromMissionLesson(stage.lesson) : null;
  const openReview = () => {
    if (!lessonTitle) return;
    onReviewRequest?.({
      lessonTitle,
      displayRange: "",
      startSeconds: 0,
      endSeconds: 1,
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
          <p className="text-sm font-medium text-primary">{ui("done")}</p>
          <Button type="button" variant="outline" onClick={handleRestart}>
            {ui("reset")}
          </Button>
        </div>
      ) : stepIndex < 0 ? (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed">{pickLocale(mission.intro, locale)}</p>
          <div className="rounded-xl border border-border/60 bg-secondary/30 p-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {locale === "en" ? "CV reference" : "مرجع السيرة الذاتية"}
            </p>
            <p className="text-sm leading-relaxed">{pickLocale(mission.cv, locale)}</p>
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
            <span className="rounded-full border border-border/60 bg-secondary/40 px-2.5 py-1 text-xs text-muted-foreground">
              {ui("simulation")}
            </span>
            <h3 className="w-full text-base font-semibold">{pickLocale(stage.title, locale)}</h3>
          </div>

          <p className="text-sm leading-relaxed">{pickLocale(stage.instructions, locale)}</p>

          {stage.kind === "select-many" ? (
            <div className="space-y-3">
              {stage.id === "decision" ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                    <p className="text-xs font-semibold text-amber-800">
                      {locale === "en" ? "Text claim" : "ادعاء نصي"}
                    </p>
                    <p className="mt-1 text-sm">
                      {locale === "en"
                        ? "Words alone do not prove that an action ran."
                        : "الكلام لوحده مش دليل إن إجراء اتنفذ."}
                    </p>
                  </div>
                  <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
                    <p className="text-xs font-semibold text-primary">
                      {locale === "en" ? "Structured tool call" : "طلب أداة منظم"}
                    </p>
                    <p className="mt-1 text-sm">
                      {locale === "en"
                        ? "Validate the call, consent, and arguments before local execution."
                        : "تحقق من الطلب والموافقة والمدخلات قبل التنفيذ المحلي."}
                    </p>
                  </div>
                </div>
              ) : null}
              <div className="grid gap-2 sm:grid-cols-2">
                {stage.items.map((item) => {
                  const selected = (state.select[stage.id] ?? []).includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        const current = state.select[stage.id] ?? [];
                        const next = selected
                          ? current.filter((id) => id !== item.id)
                          : [...current, item.id];
                        invalidate({ select: { ...state.select, [stage.id]: next } });
                      }}
                      className={cn(
                        "rounded-xl border p-3 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                        selected ? "border-primary bg-primary/5" : "border-border/70 bg-background",
                        wrongIds.includes(item.id) && "border-destructive/50",
                      )}
                    >
                      {pickLocale(item.label, locale)}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {stage.kind === "order" ? (
            <div className="space-y-3">
              {stage.id === "schema" ? (
                <div className="rounded-xl border border-border/60 bg-secondary/30 p-3 font-mono text-xs" dir="ltr">
                  <p>tool</p>
                  <p className="ps-4">└─ function</p>
                  <p className="ps-8">└─ parameters</p>
                  <p className="ps-12">└─ properties + required</p>
                </div>
              ) : null}
              {stage.id === "loop" ? (
                <p className="rounded-xl border border-border/60 bg-secondary/30 p-3 text-xs text-muted-foreground">
                  {locale === "en"
                    ? "Message trace: request → assistant tool call → validated execution → tool result → next model turn"
                    : "مسار الرسائل: طلب ← استدعاء أداة من المساعد ← تنفيذ متحقق ← نتيجة الأداة ← دورة موديل جديدة"}
                </p>
              ) : null}
              <ol className="space-y-2">
                {(state.order[stage.id] ?? []).map((id, index, order) => {
                  const item = stage.items.find((candidate) => candidate.id === id);
                  if (!item) return null;
                  return (
                    <li key={id}>
                      <div
                        ref={(element) => {
                          cardRefs.current[id] = element;
                        }}
                        tabIndex={-1}
                        className={cn(
                          "flex items-start gap-2 rounded-xl border bg-background p-3 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          wrongIds.includes(id) ? "border-destructive/50" : "border-border/70",
                        )}
                      >
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold">
                          {index + 1}
                        </span>
                        <p className="min-w-0 flex-1 text-sm leading-relaxed">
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
                            disabled={index === order.length - 1}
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
            </div>
          ) : null}

          {stage.kind === "cases" ? (
            <div className="space-y-3">
              {mission.cases
                .filter((missionCase) => missionCase.stage === stage.id)
                .map((missionCase) => {
                  const caseState = state.cases[stage.id]?.[missionCase.id];
                  const prediction = caseState?.prediction ?? undefined;
                  const completed = caseState?.completed ?? false;
                  const replay = missionCase.id === "duplicate" && caseState?.phase === "replay";
                  return (
                    <div
                      key={missionCase.id}
                      className={cn(
                        "space-y-3 rounded-xl border p-3",
                        completed
                          ? "border-emerald-500/40 bg-emerald-500/5"
                          : wrongIds.includes(missionCase.id)
                            ? "border-destructive/50"
                            : "border-border/70",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium">
                          {pickLocale(missionCase.visitor, locale)}
                        </p>
                        {completed ? (
                          <span
                            className="shrink-0 font-bold text-emerald-700"
                            aria-label={locale === "en" ? "Case completed" : "الحالة اكتملت"}
                          >
                            ✓
                          </span>
                        ) : null}
                      </div>

                      {replay ? (
                        <p className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
                          {locale === "en"
                            ? "Replay phase: the first mock record succeeded. Predict what happens when the same call ID runs again."
                            : "مرحلة الإعادة: التسجيل التجريبي الأول نجح. توقع إيه اللي يحصل لما نفس معرف الطلب يشتغل تاني."}
                        </p>
                      ) : null}

                      <label className="block space-y-1.5 text-sm">
                        <span>{ui("predict")}</span>
                        <Select
                          value={prediction}
                          onValueChange={(value) => {
                            const current = state.cases[stage.id]?.[missionCase.id];
                            if (!current) return;
                            invalidate({
                              cases: {
                                ...state.cases,
                                [stage.id]: {
                                  ...state.cases[stage.id],
                                  [missionCase.id]: {
                                    ...current,
                                    prediction: value,
                                    result: null,
                                    completed: false,
                                  },
                                },
                              },
                            });
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue
                              placeholder={
                                locale === "en" ? "Choose an action…" : "اختار الإجراء…"
                              }
                            />
                          </SelectTrigger>
                          <SelectContent>
                            {STATUS_KEYS.map((key) => (
                              <SelectItem key={key} value={key}>
                                {actionLabel(key)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </label>

                      <Button
                        type="button"
                        size="sm"
                        disabled={!prediction || completed}
                        onClick={() => {
                          if (!prediction) return;
                          const ran = runCaseSimulation(missionCase, state, prediction);
                          setState(clearS6Validation(ran.state, stepIndex));
                          resetFeedback();
                        }}
                      >
                        {caseState?.result && !completed ? ui("retry") : ui("test")}
                      </Button>

                      {caseState?.result ? (
                        <div className="space-y-2 border-t border-border/50 pt-3 text-sm">
                          <p>
                            <span className="font-semibold">
                              {locale === "en" ? "Simulation result" : "نتيجة المحاكاة"}:
                            </span>{" "}
                            {actionLabel(caseState.result)}
                          </p>
                          <p>{pickLocale(missionCase.reply, locale)}</p>
                          <div className="rounded-lg bg-secondary/40 p-2">
                            <p className="mb-1 text-xs font-semibold text-muted-foreground">
                              {ui("log")}
                            </p>
                            {caseState.localLog.length ? (
                              <ul className="space-y-1 font-mono text-xs" dir="ltr">
                                {caseState.localLog.map((entry) => (
                                  <li key={`${entry.id}-${entry.name}`}>
                                    {entry.name}({JSON.stringify(entry.args)})
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-xs text-muted-foreground">{ui("empty")}</p>
                            )}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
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
            <Button type="button" variant="ghost" onClick={() => setHintOpen((open) => !open)}>
              <Lightbulb className="me-1 h-4 w-4" />
              {ui("hint")}
            </Button>
            {lessonTitle ? (
              <Button type="button" variant="ghost" onClick={openReview}>
                {ui("review")}
              </Button>
            ) : null}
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
