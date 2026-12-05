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
  answer,
  applicable,
  chunks,
  clearS7Validation,
  cosine,
  evaluateS7Stage,
  initialS7State,
  isS7Complete,
  rerank,
  restoreS7State,
  search,
  vectorRank,
  type S7MissionState,
  type SearchMode,
} from "@/lib/missions/s7/engine";
import type { ResolvedSection7Mission } from "@/lib/missions/s7/registry";
import {
  pickLocale,
  websiteLessonTitleFromReviewLesson,
} from "@/lib/missions/s7/schema";
import { clearMissionState, loadMissionState, saveMissionState } from "@/lib/missions/storage";
import { cn } from "@/lib/utils";
import type { MissionReviewRequest } from "./LessonMission";

type Props = {
  mission: ResolvedSection7Mission;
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
  complete: { ar: "المهمة اكتملت", en: "Mission complete" },
  reset: { ar: "ابدأ المهمة من جديد", en: "Reset mission" },
  run: { ar: "شغّل المحاكاة", en: "Run simulation" },
  simulation: { ar: "محاكاة تعليمية", en: "Educational simulation" },
  supplementary: { ar: "مرحلة تكميلية", en: "Supplemental stage" },
  noEvidence: { ar: "الدليل غير كافٍ", en: "Insufficient evidence" },
};

const SEARCH_MODES: SearchMode[] = ["keyword", "semantic", "hybrid"];
const WINDOW_COLORS = [
  "border-sky-400/40 bg-sky-500/10",
  "border-violet-400/40 bg-violet-500/10",
  "border-amber-400/40 bg-amber-500/10",
  "border-emerald-400/40 bg-emerald-500/10",
];

export default function Section7Mission({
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
  const [state, setState] = useState<S7MissionState>(() => initialS7State(mission));
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackOk, setFeedbackOk] = useState(false);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [hintOpen, setHintOpen] = useState(false);
  const [ranTests, setRanTests] = useState<string[]>([]);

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
    setState({ ...restoreS7State(mission, loaded.state), opened: true });
    setFeedback(null);
    setFeedbackOk(false);
    setWrongIds([]);
    setHintOpen(false);
    setRanTests([]);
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

  const missionDone = isS7Complete(mission, state) && state.screen >= mission.stages.length;
  useEffect(() => {
    onCompletedChange?.(missionDone);
  }, [missionDone, onCompletedChange]);

  const stepIndex = state.screen;
  const stage =
    stepIndex >= 0 && stepIndex < mission.stages.length ? mission.stages[stepIndex] : null;
  const showingSummary =
    state.screen >= mission.stages.length && isS7Complete(mission, state);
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

  const invalidate = (patch: Partial<S7MissionState>) => {
    setState((previous) => {
      const next = { ...previous, ...patch };
      return previous.screen >= 0 && previous.screen < mission.stages.length
        ? clearS7Validation(next, previous.screen)
        : next;
    });
    resetFeedback();
  };

  const tryCheck = () => {
    if (!stage || stepIndex < 0) return;
    const result = evaluateS7Stage(mission, stage, state);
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
      if (!isS7Complete(mission, state)) return;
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
    setState(initialS7State(mission));
    setRanTests([]);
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

  const lessonTitle = stage
    ? websiteLessonTitleFromReviewLesson(stage.reviewLesson)
    : null;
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
        <h2 className="text-lg font-semibold sm:text-xl">
          {pickLocale(mission.title, locale)}
        </h2>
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

          <p className="text-sm leading-relaxed">{pickLocale(stage.instructions, locale)}</p>

          {stage.interaction === "order" ? (
            <ol className="space-y-2">
              {(state.order[stage.id] ?? []).map((id, index, order) => {
                const item = stage.options.find((candidate) => candidate.id === id);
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
          ) : null}

          {stage.interaction === "filter" ? (
            <div className="space-y-3">
              {(() => {
                const value = state.filter[stage.id];
                const matching = new Set(
                  applicable(mission, value.region, value.date, "refund").map((doc) => doc.id),
                );
                return (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="space-y-1.5 text-sm">
                        <span>{locale === "en" ? "Region" : "المنطقة"}</span>
                        <Select
                          value={value.region}
                          onValueChange={(region) =>
                            invalidate({
                              filter: {
                                ...state.filter,
                                [stage.id]: { ...value, region, source: null },
                              },
                            })
                          }
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {["EG", "AE", "XX"].map((region) => (
                              <SelectItem key={region} value={region}>{region}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </label>
                      <label className="space-y-1.5 text-sm">
                        <span>{locale === "en" ? "Date" : "التاريخ"}</span>
                        <Select
                          value={value.date}
                          onValueChange={(date) =>
                            invalidate({
                              filter: {
                                ...state.filter,
                                [stage.id]: { ...value, date, source: null },
                              },
                            })
                          }
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {["2025-06-01", "2026-06-01"].map((date) => (
                              <SelectItem key={date} value={date}>{date}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </label>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {mission.fixtures.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className={cn(
                            "rounded-xl border p-3 text-sm",
                            matching.has(doc.id)
                              ? "border-emerald-500/40 bg-emerald-500/5"
                              : "border-border/70 bg-background",
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold">{doc.id}</span>
                            <span className="text-xs text-muted-foreground">
                              {matching.has(doc.id)
                                ? locale === "en" ? "Looks applicable" : "تبدو سارية"
                                : locale === "en" ? "Filtered out" : "مستبعدة"}
                            </span>
                          </div>
                          <p className="mt-1">{pickLocale(doc.text, locale)}</p>
                          <p className="mt-2 text-xs text-muted-foreground" dir="ltr">
                            {doc.region} · {doc.effective} → {doc.superseded ?? "current"}
                          </p>
                        </div>
                      ))}
                    </div>
                    <label className="block space-y-1.5 text-sm">
                      <span>{ui("source")}</span>
                      <Select
                        value={value.source ?? undefined}
                        onValueChange={(source) =>
                          invalidate({
                            filter: {
                              ...state.filter,
                              [stage.id]: { ...value, source },
                            },
                          })
                        }
                      >
                        <SelectTrigger className={cn(wrongIds.includes("source") && "border-destructive")}>
                          <SelectValue placeholder={locale === "en" ? "Choose source…" : "اختار المصدر…"} />
                        </SelectTrigger>
                        <SelectContent>
                          {stage.options.map((option) => (
                            <SelectItem key={option.id} value={option.id}>
                              {option.id} · {pickLocale(option.label, locale)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </label>
                  </>
                );
              })()}
            </div>
          ) : null}

          {stage.interaction === "chunk" ? (
            <div className="space-y-3">
              {(() => {
                const value = state.chunk[stage.id];
                const windows = chunks(mission.fixtures.chunkText, value.size, value.overlap);
                const totalWords = windows.reduce((sum, window) => sum + window.split(" ").length, 0);
                const duplicated = totalWords - mission.fixtures.chunkText.split(" ").length;
                const covered = windows.some((window) => window.includes(mission.fixtures.chunkPhrase));
                return (
                  <>
                    <p className="rounded-xl border border-border/60 bg-secondary/30 p-3 text-sm">
                      {locale === "en"
                        ? "The specimen remains in English so word boundaries and the target phrase stay exact."
                        : "النص التجريبي يظل بالإنجليزية للحفاظ على حدود الكلمات والعبارة المطلوبة بدقة."}
                    </p>
                    <div className="rounded-xl border border-border/70 bg-background p-3 text-sm" dir="ltr" lang="en">
                      {mission.fixtures.chunkText}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="space-y-2 text-sm">
                        <span className="flex justify-between"><span>{locale === "en" ? "Window size" : "حجم النافذة"}</span><b>{value.size}</b></span>
                        <input
                          className="w-full accent-primary"
                          type="range"
                          min={2}
                          max={12}
                          value={value.size}
                          onChange={(event) => {
                            const size = Number(event.target.value);
                            invalidate({
                              chunk: {
                                ...state.chunk,
                                [stage.id]: { size, overlap: Math.min(value.overlap, size - 1) },
                              },
                            });
                          }}
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="flex justify-between"><span>{locale === "en" ? "Overlap" : "التداخل"}</span><b>{value.overlap}</b></span>
                        <input
                          className="w-full accent-primary"
                          type="range"
                          min={0}
                          max={value.size - 1}
                          value={value.overlap}
                          onChange={(event) =>
                            invalidate({
                              chunk: {
                                ...state.chunk,
                                [stage.id]: { ...value, overlap: Number(event.target.value) },
                              },
                            })
                          }
                        />
                      </label>
                    </div>
                    <div className="space-y-2" dir="ltr" lang="en">
                      {windows.map((window, index) => (
                        <div
                          key={`${index}-${window}`}
                          className={cn("rounded-lg border p-2 text-sm", WINDOW_COLORS[index % WINDOW_COLORS.length])}
                        >
                          <span className="me-2 font-mono text-xs font-bold">#{index + 1}</span>
                          {window}
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full border px-2.5 py-1">
                        {locale === "en" ? "Duplicated overlap words" : "كلمات التداخل المكررة"}: {duplicated}
                      </span>
                      <span className={cn("rounded-full border px-2.5 py-1", covered && "border-emerald-500/40 bg-emerald-500/5")}>
                        “{mission.fixtures.chunkPhrase}” {covered ? "✓" : "✕"}
                      </span>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : null}

          {stage.interaction === "group" ? (
            <div className="space-y-3">
              {mission.fixtures.semanticSentences.map((sentence) => (
                <div
                  key={sentence.id}
                  className={cn(
                    "grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_12rem] sm:items-center",
                    wrongIds.includes(sentence.id) ? "border-destructive/50" : "border-border/70",
                  )}
                >
                  <p className="text-sm">{pickLocale(sentence.text, locale)}</p>
                  <Select
                    value={state.group[stage.id]?.[sentence.id]}
                    onValueChange={(topic) =>
                      invalidate({
                        group: {
                          ...state.group,
                          [stage.id]: { ...state.group[stage.id], [sentence.id]: topic },
                        },
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={locale === "en" ? "Choose topic…" : "اختار الموضوع…"} />
                    </SelectTrigger>
                    <SelectContent>
                      {stage.options.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {pickLocale(option.label, locale)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
          ) : null}

          {stage.interaction === "search" ? (
            <div className="space-y-3">
              {(() => {
                const value = state.search[stage.id];
                const ranking = search(mission, value.mode, value.weight);
                const scoreFor = (id: string) => {
                  const scores = mission.fixtures.searchScores[id];
                  return value.mode === "hybrid"
                    ? scores.keyword * (1 - value.weight) + scores.semantic * value.weight
                    : scores[value.mode];
                };
                return (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {SEARCH_MODES.map((mode) => (
                        <Button
                          key={mode}
                          type="button"
                          variant={value.mode === mode ? "default" : "outline"}
                          onClick={() =>
                            invalidate({
                              search: {
                                ...state.search,
                                [stage.id]: {
                                  ...value,
                                  mode,
                                  compared: [...new Set([...value.compared, mode])],
                                },
                              },
                            })
                          }
                        >
                          {mode}
                          {value.compared.includes(mode) ? " ✓" : ""}
                        </Button>
                      ))}
                    </div>
                    {value.mode === "hybrid" ? (
                      <label className="block space-y-2 text-sm">
                        <span className="flex justify-between">
                          <span>{locale === "en" ? "Semantic weight" : "وزن البحث الدلالي"}</span>
                          <b>{value.weight.toFixed(1)}</b>
                        </span>
                        <input
                          className="w-full accent-primary"
                          type="range"
                          min={0}
                          max={1}
                          step={0.1}
                          value={value.weight}
                          onChange={(event) =>
                            invalidate({
                              search: {
                                ...state.search,
                                [stage.id]: { ...value, weight: Number(event.target.value) },
                              },
                            })
                          }
                        />
                      </label>
                    ) : null}
                    <div className="overflow-x-auto rounded-xl border border-border/70">
                      <table className="w-full text-sm" dir="ltr">
                        <thead className="bg-secondary/50 text-xs">
                          <tr><th className="p-2 text-left">Rank</th><th className="p-2 text-left">ID</th><th className="p-2 text-right">Mock score</th></tr>
                        </thead>
                        <tbody>
                          {ranking.map((id, index) => (
                            <tr key={id} className="border-t border-border/50">
                              <td className="p-2">{index + 1}</td>
                              <td className="p-2 font-mono">{id}</td>
                              <td className="p-2 text-right font-mono">{scoreFor(id).toFixed(3)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : null}

          {stage.interaction === "vector" ? (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-xl border border-border/70 bg-secondary/20 p-3">
                <svg
                  viewBox="0 0 360 260"
                  className="mx-auto h-auto w-full max-w-xl"
                  role="img"
                  aria-label={locale === "en" ? "Two-dimensional vector plot" : "رسم متجهات ثنائي الأبعاد"}
                  dir="ltr"
                >
                  <line x1="35" y1="225" x2="335" y2="225" className="stroke-border" strokeWidth="2" />
                  <line x1="35" y1="225" x2="35" y2="20" className="stroke-border" strokeWidth="2" />
                  {mission.fixtures.documents.map((doc) => {
                    const x = 35 + doc.vector[0] * 280;
                    const y = 225 - doc.vector[1] * 185;
                    return (
                      <g key={doc.id}>
                        <line x1="35" y1="225" x2={x} y2={y} className="stroke-muted-foreground" strokeWidth="1.5" />
                        <circle cx={x} cy={y} r="7" className="fill-background stroke-primary" strokeWidth="3" />
                        <text x={x + 9} y={y - 7} className="fill-foreground text-[12px] font-semibold">{doc.id}</text>
                      </g>
                    );
                  })}
                  <line
                    x1="35" y1="225"
                    x2={35 + mission.fixtures.queryVector[0] * 280}
                    y2={225 - mission.fixtures.queryVector[1] * 185}
                    className="stroke-emerald-600"
                    strokeWidth="4"
                    strokeDasharray="7 4"
                  />
                  <text x="225" y="215" className="fill-emerald-700 text-[12px] font-bold">queryVector</text>
                </svg>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {mission.fixtures.documents.map((doc) => {
                  const selected = (state.vector[stage.id] ?? []).includes(doc.id);
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        const current = state.vector[stage.id] ?? [];
                        const chosen = selected
                          ? current.filter((id) => id !== doc.id)
                          : current.length < 2 ? [...current, doc.id] : current;
                        const rank = vectorRank(mission);
                        const next = chosen.sort((a, b) => rank.indexOf(a) - rank.indexOf(b));
                        invalidate({ vector: { ...state.vector, [stage.id]: next } });
                      }}
                      className={cn(
                        "rounded-xl border p-3 text-start text-sm",
                        selected ? "border-primary bg-primary/5" : "border-border/70",
                        wrongIds.includes(doc.id) && "border-destructive/50",
                      )}
                    >
                      <span className="font-semibold">{doc.id}</span>
                      <span className="float-end font-mono text-xs" dir="ltr">
                        cosine {cosine(doc.vector, mission.fixtures.queryVector).toFixed(3)}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        [{doc.vector.join(", ")}]
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {locale === "en"
                  ? "Select exactly two. Your selection is kept in nearest-first order."
                  : "اختار نتيجتين بالضبط. سيُحفظ اختيارك بترتيب الأقرب أولاً."}
              </p>
            </div>
          ) : null}

          {stage.interaction === "rerank" ? (
            <div className="space-y-3">
              {(() => {
                const value = state.rerank[stage.id];
                const result = rerank(mission, value.k);
                const pool = new Set(mission.fixtures.initialRank.slice(0, value.k));
                const valid = new Set(applicable(mission, "EG", "2026-06-01", "refund").map((doc) => doc.id));
                return (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">
                        {locale === "en" ? "Initial rank" : "الترتيب الأولي"}:{" "}
                        <span className="font-mono" dir="ltr">{mission.fixtures.initialRank.join(" → ")}</span>
                      </p>
                      <span className="rounded-full border border-border/60 bg-secondary/40 px-2.5 py-1 text-xs">
                        {ui("supplementary")}
                      </span>
                    </div>
                    <label className="block space-y-2 text-sm">
                      <span className="flex justify-between"><span>K</span><b>{value.k}</b></span>
                      <input
                        className="w-full accent-primary"
                        type="range"
                        min={1}
                        max={mission.fixtures.initialRank.length}
                        value={value.k}
                        onChange={(event) =>
                          invalidate({
                            rerank: {
                              ...state.rerank,
                              [stage.id]: { k: Number(event.target.value), selected: null },
                            },
                          })
                        }
                      />
                    </label>
                    <div className="space-y-2">
                      {mission.fixtures.initialRank.map((id, index) => {
                        const reason = !pool.has(id)
                          ? locale === "en" ? "Outside top-K pool" : "خارج مجموعة top-K"
                          : !valid.has(id)
                            ? locale === "en" ? "Region/date/topic mismatch" : "غير مطابق للمنطقة أو التاريخ أو الموضوع"
                            : locale === "en" ? "Applicable candidate" : "مرشح ساري";
                        return (
                          <div key={id} className="flex items-center justify-between rounded-lg border border-border/60 p-2 text-sm">
                            <span className="font-mono" dir="ltr">{index + 1}. {id}</span>
                            <span className={cn("text-xs text-muted-foreground", valid.has(id) && pool.has(id) && "text-emerald-700")}>{reason}</span>
                          </div>
                        );
                      })}
                    </div>
                    <p className="rounded-lg bg-secondary/40 p-3 text-sm">
                      {locale === "en" ? "Reranked result" : "نتيجة إعادة الترتيب"}:{" "}
                      <b>{result ?? ui("noEvidence")}</b>
                    </p>
                    <label className="block space-y-1.5 text-sm">
                      <span>{locale === "en" ? "Select final result" : "اختار النتيجة النهائية"}</span>
                      <Select
                        value={value.selected ?? undefined}
                        onValueChange={(selected) =>
                          invalidate({
                            rerank: {
                              ...state.rerank,
                              [stage.id]: { ...value, selected },
                            },
                          })
                        }
                      >
                        <SelectTrigger className={cn(wrongIds.includes("selected") && "border-destructive")}>
                          <SelectValue placeholder={locale === "en" ? "Choose result…" : "اختار النتيجة…"} />
                        </SelectTrigger>
                        <SelectContent>
                          {mission.fixtures.initialRank.map((id) => (
                            <SelectItem key={id} value={id}>{id}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </label>
                  </>
                );
              })()}
            </div>
          ) : null}

          {stage.interaction === "test" ? (
            <div className="space-y-3">
              {mission.fixtures.tests.map((test) => {
                const result = answer(mission, test.region, test.date, test.topic);
                const ran = ranTests.includes(test.id);
                const selected = state.delivery[stage.id]?.[test.id] ?? null;
                return (
                  <div
                    key={test.id}
                    className={cn(
                      "space-y-3 rounded-xl border p-3",
                      wrongIds.includes(test.id) ? "border-destructive/50" : "border-border/70",
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{test.id}</p>
                        <p className="text-xs text-muted-foreground" dir="ltr">
                          {test.region} · {test.date} · {test.topic}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setRanTests((current) => [...new Set([...current, test.id])])}
                      >
                        {ui("run")}
                      </Button>
                    </div>
                    {ran ? (
                      <div className="rounded-lg bg-secondary/40 p-2 text-sm">
                        <p><b>{ui("source")}:</b> {result.source ?? ui("noEvidence")}</p>
                        <p className="mt-1">{pickLocale(result.text, locale)}</p>
                      </div>
                    ) : null}
                    <Select
                      value={selected ?? "__no_evidence__"}
                      onValueChange={(choice) =>
                        invalidate({
                          delivery: {
                            ...state.delivery,
                            [stage.id]: {
                              ...state.delivery[stage.id],
                              [test.id]: choice === "__no_evidence__" ? null : choice,
                            },
                          },
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {mission.fixtures.documents.map((doc) => (
                          <SelectItem key={doc.id} value={doc.id}>{doc.id}</SelectItem>
                        ))}
                        <SelectItem value="__no_evidence__">{ui("noEvidence")}</SelectItem>
                      </SelectContent>
                    </Select>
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
