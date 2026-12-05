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
  applyReviewAction,
  clearS4Validation,
  evaluateS4Stage,
  initialS4State,
  isS4Complete,
  restoreS4State,
  runDeliveryFixture,
  runParallelSimulation,
  type S4MissionState,
} from "@/lib/missions/s4/engine";
import type { ResolvedSection4Mission } from "@/lib/missions/s4/registry";
import { lessonTitleFromRef, pickLocale } from "@/lib/missions/s4/schema";
import { clearMissionState, loadMissionState, saveMissionState } from "@/lib/missions/storage";
import { cn } from "@/lib/utils";
import type { MissionReviewRequest } from "./LessonMission";

type Props = {
  mission: ResolvedSection4Mission;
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
  complete: { ar: "تم تسليم الحملة", en: "Campaign delivered" },
  reset: { ar: "ابدأ من جديد", en: "Reset mission" },
  retry: { ar: "حاول تاني", en: "Try again" },
  run: { ar: "شغّل المحاكاة", en: "Run simulation" },
  simulation: { ar: "محاكاة تعليمية", en: "Educational simulation" },
  seconds: { ar: "ثواني تجريبية", en: "Simulated seconds" },
  synthesize: { ar: "اجمع النتائج", en: "Synthesize" },
  verify: { ar: "أكد المطابقة", en: "Confirm match" },
  approved: { ar: "مقبول", en: "Approved" },
  rejected: { ar: "مرفوض", en: "Rejected" },
  incomplete: { ar: "ناقص", en: "Incomplete" },
  needs_review: { ar: "يحتاج مراجعة", en: "Needs review" },
  not_approved: { ar: "غير مقبول", en: "Not approved" },
  limit: {
    ar: "وصلت لحد المراجعة — ابدأ تاني أو اطلب مراجعة",
    en: "Review limit reached — restart or request review",
  },
  passed: { ar: "المرحلة خلصت", en: "Stage complete" },
  failed: { ar: "لسه محتاج تعديل", en: "Not yet correct" },
};

export default function Section4Mission({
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
  const [state, setState] = useState<S4MissionState>(() => initialS4State(mission));
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackOk, setFeedbackOk] = useState(false);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [hintOpen, setHintOpen] = useState(false);

  const ui = (key: string) => {
    const text = mission.ui[key] ?? UI_FALLBACKS[key];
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
    setState({ ...restoreS4State(mission, loaded.state), opened: true });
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

  const missionDone = isS4Complete(mission, state) && state.screen >= mission.stages.length;
  useEffect(() => {
    onCompletedChange?.(missionDone);
  }, [missionDone, onCompletedChange]);

  const stepIndex = state.screen;
  const stage = stepIndex >= 0 && stepIndex < mission.stages.length ? mission.stages[stepIndex] : null;
  const showingSummary = state.screen >= mission.stages.length && isS4Complete(mission, state);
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

  const invalidate = (patch: Partial<S4MissionState>) => {
    setState((previous) => {
      const next = { ...previous, ...patch };
      return previous.screen >= 0 && previous.screen < mission.stages.length
        ? clearS4Validation(next, previous.screen)
        : next;
    });
    resetFeedback();
  };

  const tryCheck = () => {
    if (!stage || stepIndex < 0) return;
    const result = evaluateS4Stage(stage, state);
    setWrongIds(result.wrongIds);
    setFeedbackOk(result.ok);
    if (result.messageKey === "empty") {
      setFeedback(locale === "en" ? "Complete this stage first." : "كمّل المرحلة دي الأول.");
      return;
    }
    setFeedback(ui(result.ok ? "passed" : "failed"));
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
      setState((previous) => ({ ...previous, screen: 0 }));
      resetFeedback();
      setHintOpen(false);
      return;
    }
    if (!state.validated[stepIndex]) return;
    const nextScreen = stepIndex + 1;
    if (nextScreen >= mission.stages.length) {
      if (!isS4Complete(mission, state)) return;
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
    setState(initialS4State(mission));
    resetFeedback();
    setHintOpen(false);
  };

  const moveCard = (stageId: string, index: number, direction: -1 | 1) => {
    const current = state.chain[stageId] ?? [];
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= current.length) return;
    const next = [...current];
    const [item] = next.splice(index, 1);
    next.splice(nextIndex, 0, item);
    invalidate({ chain: { ...state.chain, [stageId]: next } });
    requestAnimationFrame(() => cardRefs.current[item]?.focus());
  };

  const lessonTitle = stage?.lessonRefs[0] ? lessonTitleFromRef(stage.lessonRefs[0]) : null;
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
          {mission.engineeringExtensions ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {pickLocale(mission.engineeringExtensions, locale)}
            </p>
          ) : null}
          <p className="text-sm font-medium text-primary">{ui("complete")}</p>
          <Button type="button" variant="outline" onClick={handleRestart}>
            {ui("reset")}
          </Button>
        </div>
      ) : stepIndex < 0 ? (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed">{pickLocale(mission.intro, locale)}</p>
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

          <div className="rounded-xl border border-border/60 bg-secondary/30 p-3">
            <p className="text-sm leading-relaxed">{pickLocale(stage.dialogue, locale)}</p>
          </div>
          <p className="text-sm leading-relaxed">{pickLocale(stage.instruction, locale)}</p>

          {stage.interaction === "scope-builder" ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {stage.options.map((option) => {
                const selected = (state.scope[stage.id] ?? []).includes(option.id);
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      const current = state.scope[stage.id] ?? [];
                      const next = selected
                        ? current.filter((id) => id !== option.id)
                        : [...current, option.id];
                      invalidate({ scope: { ...state.scope, [stage.id]: next } });
                    }}
                    className={cn(
                      "rounded-xl border p-3 text-start transition-colors",
                      selected ? "border-primary bg-primary/5" : "border-border/70 bg-background",
                      wrongIds.includes(option.id) && "border-destructive/50",
                    )}
                  >
                    <span className="text-sm font-medium">{pickLocale(option.label, locale)}</span>
                    {selected && option.feedback ? (
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {pickLocale(option.feedback, locale)}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}

          {stage.interaction === "route-matching" ? (
            <div className="space-y-3">
              {stage.cases.map((testCase) => {
                const chosen = state.routing[stage.id]?.[testCase.id];
                const route = stage.routes.find((candidate) => candidate.id === chosen);
                return (
                  <div
                    key={testCase.id}
                    className={cn(
                      "space-y-2 rounded-xl border p-3",
                      wrongIds.includes(testCase.id)
                        ? "border-destructive/50"
                        : "border-border/70",
                    )}
                  >
                    <p className="text-sm">{pickLocale(testCase.input!, locale)}</p>
                    <Select
                      value={chosen}
                      onValueChange={(value) =>
                        invalidate({
                          routing: {
                            ...state.routing,
                            [stage.id]: {
                              ...(state.routing[stage.id] ?? {}),
                              [testCase.id]: value,
                            },
                          },
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={locale === "en" ? "Choose route…" : "اختار المسار…"} />
                      </SelectTrigger>
                      <SelectContent>
                        {stage.routes.map((candidate) => (
                          <SelectItem key={candidate.id} value={candidate.id}>
                            {pickLocale(candidate.label, locale)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {route ? (
                      <p className="text-xs text-muted-foreground">
                        {locale === "en" ? "Branch" : "المسار"}: {pickLocale(route.label, locale)}
                        {route.id === "reject"
                          ? locale === "en"
                            ? " · 0 workers"
                            : " · ٠ عمال"
                          : ""}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          {stage.interaction === "sequence-builder" ? (
            <ol className="space-y-2">
              {(state.chain[stage.id] ?? []).map((id, index, order) => {
                const card = stage.cards.find((candidate) => candidate.id === id);
                if (!card) return null;
                const previous = stage.cards.find((candidate) => candidate.id === order[index - 1]);
                return (
                  <li key={id}>
                    <div
                      ref={(element) => {
                        cardRefs.current[id] = element;
                      }}
                      tabIndex={-1}
                      className={cn(
                        "rounded-xl border bg-background p-3 outline-none focus-visible:ring-2 focus-visible:ring-primary",
                        wrongIds.includes(id) ? "border-destructive/50" : "border-border/70",
                      )}
                    >
                      <div className="flex items-start gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold">
                          {index + 1}
                        </span>
                        <p className="min-w-0 flex-1 text-sm font-medium">
                          {pickLocale(card.label, locale)}
                        </p>
                        <div className="flex shrink-0 flex-col gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-10 w-10"
                            aria-label={missionCopy.moveUp}
                            disabled={index === 0}
                            onClick={() => moveCard(stage.id, index, -1)}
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
                            onClick={() => moveCard(stage.id, index, 1)}
                          >
                            <ChevronDown className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      <div className="mt-2 space-y-1 border-t border-border/50 pt-2 text-xs text-muted-foreground">
                        <p>
                          {locale === "en" ? "Input" : "المدخل"}:{" "}
                          {previous?.output
                            ? pickLocale(previous.output, locale)
                            : locale === "en"
                              ? "Approved campaign brief"
                              : "بريف الحملة المعتمد"}
                        </p>
                        <p>
                          {locale === "en" ? "Output → next input" : "المخرج ← مدخل الخطوة التالية"}:{" "}
                          {card.output ? pickLocale(card.output, locale) : "—"}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : null}

          {stage.interaction === "timeline-simulator" ? (
            <div className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-3">
                {stage.options.map((option) => {
                  const selected = state.parallel[stage.id]?.mode === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() =>
                        invalidate({
                          parallel: {
                            ...state.parallel,
                            [stage.id]: { mode: option.id, ran: false, bars: [], seconds: 0 },
                          },
                        })
                      }
                      className={cn(
                        "rounded-xl border p-3 text-start text-sm",
                        selected ? "border-primary bg-primary/5" : "border-border/70",
                        wrongIds.includes("mode") && selected && "border-destructive/50",
                      )}
                    >
                      <span className="font-medium">{pickLocale(option.label, locale)}</span>
                      {selected && option.feedback ? (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {pickLocale(option.feedback, locale)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <Button
                type="button"
                disabled={!state.parallel[stage.id]?.mode}
                onClick={() => {
                  setState((previous) =>
                    clearS4Validation(runParallelSimulation(stage, previous), stepIndex),
                  );
                  resetFeedback();
                }}
              >
                {ui("run")}
              </Button>
              {state.parallel[stage.id]?.ran ? (
                <div className="space-y-2 rounded-xl border border-border/70 p-3">
                  {state.parallel[stage.id].bars.map((bar) => {
                    const task = stage.tasks.find((candidate) => candidate.id === bar.id);
                    const total = Math.max(state.parallel[stage.id].seconds, 1);
                    return (
                      <div key={bar.id} className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
                        <span className="truncate text-xs">{task && pickLocale(task.label, locale)}</span>
                        <div className="relative h-6 rounded bg-secondary/60" dir="ltr">
                          <div
                            className="absolute top-1 h-4 rounded bg-primary/75"
                            style={{
                              left: `${(bar.start / total) * 100}%`,
                              width: `${((bar.end - bar.start) / total) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <p className="text-sm font-medium">
                    {ui("seconds")}: {state.parallel[stage.id].seconds}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          {stage.interaction === "worker-assignment" ? (
            <div className="space-y-3">
              {stage.cases.map((testCase) => {
                const answer = state.orchestrate[stage.id];
                const assigned = answer?.assignments[testCase.id];
                const completed = answer?.completed.includes(testCase.id) ?? false;
                return (
                  <div
                    key={testCase.id}
                    className={cn(
                      "grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_minmax(10rem,14rem)_auto] sm:items-center",
                      wrongIds.includes(testCase.id)
                        ? "border-destructive/50"
                        : "border-border/70",
                    )}
                  >
                    <p className="text-sm">{pickLocale(testCase.input!, locale)}</p>
                    <Select
                      value={assigned}
                      onValueChange={(value) => {
                        const current = state.orchestrate[stage.id];
                        invalidate({
                          orchestrate: {
                            ...state.orchestrate,
                            [stage.id]: {
                              assignments: { ...current.assignments, [testCase.id]: value },
                              completed: current.completed.filter((id) => id !== testCase.id),
                              synthesized: false,
                            },
                          },
                        });
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={locale === "en" ? "Choose worker…" : "اختار العامل…"} />
                      </SelectTrigger>
                      <SelectContent>
                        {stage.workers.map((worker) => (
                          <SelectItem key={worker.id} value={worker.id}>
                            {pickLocale(worker.label, locale)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      size="sm"
                      variant={completed ? "outline" : "default"}
                      disabled={!assigned || completed}
                      onClick={() => {
                        const current = state.orchestrate[stage.id];
                        invalidate({
                          orchestrate: {
                            ...state.orchestrate,
                            [stage.id]: {
                              ...current,
                              completed: [...current.completed, testCase.id],
                              synthesized: false,
                            },
                          },
                        });
                      }}
                    >
                      {completed ? (locale === "en" ? "Complete" : "اكتملت") : ui("run")}
                    </Button>
                  </div>
                );
              })}
              {(() => {
                const answer = state.orchestrate[stage.id];
                const ready =
                  stage.cases.every((item) => answer.assignments[item.id] === item.expected) &&
                  stage.cases.every((item) => answer.completed.includes(item.id));
                return (
                  <div className="space-y-2">
                    <Button
                      type="button"
                      disabled={!ready || answer.synthesized}
                      onClick={() =>
                        invalidate({
                          orchestrate: {
                            ...state.orchestrate,
                            [stage.id]: { ...answer, synthesized: true },
                          },
                        })
                      }
                    >
                      {ui("synthesize")}
                    </Button>
                    {answer.synthesized ? (
                      <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
                        {pickLocale(stage.synthesis, locale)}
                      </p>
                    ) : null}
                  </div>
                );
              })()}
            </div>
          ) : null}

          {stage.interaction === "review-loop" ? (
            <div className="space-y-3">
              {(() => {
                const answer = state.review[stage.id];
                const terminal = answer.status === "approved" || answer.status === "needs_review";
                return (
                  <>
                    <blockquote className="rounded-xl border border-border/70 bg-secondary/30 p-3 text-sm">
                      {pickLocale(
                        answer.status === "approved" ? stage.revisedDraft : stage.draft,
                        locale,
                      )}
                    </blockquote>
                    <p className="text-sm font-medium">
                      {locale === "en" ? "Status" : "الحالة"}: {ui(answer.status)}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {stage.options.map((option) => (
                        <Button
                          key={option.id}
                          type="button"
                          variant="outline"
                          disabled={terminal || answer.revisions >= stage.maxRevisions}
                          onClick={() => {
                            setState((previous) =>
                              clearS4Validation(
                                applyReviewAction(stage, previous, option.id),
                                stepIndex,
                              ),
                            );
                            resetFeedback();
                          }}
                        >
                          {pickLocale(option.label, locale)}
                        </Button>
                      ))}
                    </div>
                    {answer.actions.length ? (
                      <p className="text-xs text-muted-foreground">
                        {pickLocale(
                          stage.options.find(
                            (option) => option.id === answer.actions[answer.actions.length - 1],
                          )?.feedback ?? stage.hint,
                          locale,
                        )}
                      </p>
                    ) : null}
                    {answer.status === "needs_review" ? (
                      <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                        <p className="text-sm text-amber-800">{ui("limit")}</p>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            invalidate({
                              review: {
                                ...state.review,
                                [stage.id]: {
                                  actions: [],
                                  status: "not_approved",
                                  revisions: 0,
                                },
                              },
                            });
                          }}
                        >
                          {ui("retry")}
                        </Button>
                      </div>
                    ) : null}
                  </>
                );
              })()}
            </div>
          ) : null}

          {stage.interaction === "interface-builder" ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                {stage.cases.map((slot) => (
                  <label key={slot.id} className="space-y-1.5 text-sm">
                    <span className="font-mono" dir="ltr">
                      {pickLocale(slot.input!, locale)}
                    </span>
                    <Select
                      value={state.iface[stage.id]?.[slot.id]}
                      onValueChange={(value) =>
                        invalidate({
                          iface: {
                            ...state.iface,
                            [stage.id]: {
                              ...(state.iface[stage.id] ?? {}),
                              [slot.id]: value,
                            },
                          },
                        })
                      }
                    >
                      <SelectTrigger className={cn(wrongIds.includes(slot.id) && "border-destructive")}>
                        <SelectValue placeholder={locale === "en" ? "Choose…" : "اختار…"} />
                      </SelectTrigger>
                      <SelectContent>
                        {stage.choices.map((choice) => (
                          <SelectItem key={choice.id} value={choice.id}>
                            {pickLocale(choice.label, locale)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                ))}
              </div>
              <div className="overflow-x-auto rounded-xl border border-border/70 bg-secondary/20 p-3" dir="ltr">
                <div className="flex min-w-[30rem] items-center justify-center gap-2 text-center text-xs">
                  <div className="rounded-lg border bg-background p-3">
                    {stage.choices.find((item) => item.id === state.iface[stage.id]?.inputs)?.label
                      ? pickLocale(
                          stage.choices.find(
                            (item) => item.id === state.iface[stage.id]?.inputs,
                          )!.label,
                          locale,
                        )
                      : "inputs"}
                  </div>
                  <span aria-hidden="true">→</span>
                  <div className="rounded-lg border border-primary/40 bg-primary/5 p-3">
                    {stage.choices.find((item) => item.id === state.iface[stage.id]?.fn)?.label
                      ? pickLocale(
                          stage.choices.find((item) => item.id === state.iface[stage.id]?.fn)!.label,
                          locale,
                        )
                      : "fn"}
                  </div>
                  <span aria-hidden="true">→</span>
                  <div className="rounded-lg border bg-background p-3">
                    {stage.choices.find((item) => item.id === state.iface[stage.id]?.outputs)?.label
                      ? pickLocale(
                          stage.choices.find(
                            (item) => item.id === state.iface[stage.id]?.outputs,
                          )!.label,
                          locale,
                        )
                      : "outputs"}
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {stage.interaction === "acceptance-lab" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {stage.cases.map((testCase) => {
                const result = state.delivery[stage.id]?.[testCase.id];
                const matches = result?.observed === testCase.expected;
                return (
                  <div
                    key={testCase.id}
                    className={cn(
                      "space-y-2 rounded-xl border p-3",
                      result?.verified
                        ? "border-emerald-500/40 bg-emerald-500/5"
                        : wrongIds.includes(testCase.id)
                          ? "border-destructive/50"
                          : "border-border/70",
                    )}
                  >
                    <p className="text-sm font-medium">{pickLocale(testCase.label, locale)}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setState((previous) =>
                            clearS4Validation(
                              runDeliveryFixture(stage, previous, testCase.id),
                              stepIndex,
                            ),
                          );
                          resetFeedback();
                        }}
                      >
                        {ui("run")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!matches || result?.verified}
                        onClick={() => {
                          if (!result || !matches) return;
                          invalidate({
                            delivery: {
                              ...state.delivery,
                              [stage.id]: {
                                ...state.delivery[stage.id],
                                [testCase.id]: {
                                  observed: result.observed,
                                  workers: result.workers,
                                  verified: true,
                                },
                              },
                            },
                          });
                        }}
                      >
                        {ui("verify")}
                      </Button>
                    </div>
                    {result?.observed ? (
                      <div className="text-xs text-muted-foreground">
                        <p>
                          {locale === "en" ? "Observed" : "النتيجة"}: {ui(result.observed)}
                        </p>
                        <p>
                          {locale === "en" ? "Workers" : "العمال"}: {result.workers}
                        </p>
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
