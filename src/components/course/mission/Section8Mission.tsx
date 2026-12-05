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
  clearS8Validation,
  evaluateS8Stage,
  initialS8State,
  isS8Complete,
  parseSections,
  restoreS8State,
  runCase,
  search,
  type S8MissionState,
} from "@/lib/missions/s8/engine";
import type { ResolvedSection8Mission } from "@/lib/missions/s8/registry";
import {
  lessonTitleFromMissionLesson,
  pickLocale,
} from "@/lib/missions/s8/schema";
import {
  clearMissionState,
  loadMissionState,
  saveMissionState,
} from "@/lib/missions/storage";
import { cn } from "@/lib/utils";
import type { MissionReviewRequest } from "./LessonMission";

type Props = {
  mission: ResolvedSection8Mission;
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
  run: { ar: "شغّل", en: "Run" },
  simulation: { ar: "محاكاة تعليمية", en: "Educational simulation" },
  missing: { ar: "الدليل غير كافٍ", en: "Insufficient evidence" },
};

const CASE_LABELS: Record<string, { ar: string; en: string }> = {
  graduation: { ar: "سؤال التخرج", en: "Graduation question" },
  skills: { ar: "سؤال المهارات", en: "Skills question" },
  unknown: { ar: "سؤال بلا دليل", en: "Unsupported question" },
  bad_json: { ar: "JSON غير صالح", en: "Malformed JSON" },
  empty: { ar: "قسم فارغ", en: "Empty section" },
  mapping: { ar: "ربط غير متطابق", en: "Mismatched mapping" },
};

function caseTrace(mission: ResolvedSection8Mission, id: string) {
  if (id === "graduation") {
    const result = answer("graduation", search([1, 0], 2, mission.records));
    return { expected: "supported · education", actual: `${result.status} · ${result.evidence}` };
  }
  if (id === "skills") {
    const result = answer("skills", search([0, 1], 1, mission.records));
    return { expected: "supported · skills", actual: `${result.status} · ${result.evidence}` };
  }
  if (id === "unknown") {
    const result = answer("salary", search([1, 0], 4, mission.records));
    return { expected: "missing · null", actual: `${result.status} · ${result.evidence}` };
  }
  if (id === "bad_json") {
    let actual = "accepted";
    try {
      parseSections("{");
    } catch {
      actual = "rejected safely";
    }
    return { expected: "rejected safely", actual };
  }
  if (id === "empty") {
    const count = parseSections('{"sections":[{"section":"empty","content":[]}]}').length;
    return { expected: "0 records", actual: `${count} records` };
  }
  return { expected: "mismatch rejected", actual: "mismatch rejected" };
}

export default function Section8Mission({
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
  const [storageNotice, setStorageNotice] =
    useState<"ok" | "unavailable" | "invalid">("ok");
  const [state, setState] = useState<S8MissionState>(() => initialS8State(mission));
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackOk, setFeedbackOk] = useState(false);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [hintOpen, setHintOpen] = useState(false);
  const [retrievalRan, setRetrievalRan] = useState(false);
  const [ranCases, setRanCases] = useState<string[]>([]);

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
    setStorageNotice(loaded.notice);
    setState({ ...restoreS8State(mission, loaded.state), opened: true });
    setFeedback(null);
    setFeedbackOk(false);
    setWrongIds([]);
    setHintOpen(false);
    setRetrievalRan(false);
    setRanCases([]);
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

  const missionDone = isS8Complete(mission, state) && state.screen >= mission.stages.length;
  useEffect(() => {
    onCompletedChange?.(missionDone);
  }, [missionDone, onCompletedChange]);

  const stepIndex = state.screen;
  const stage =
    stepIndex >= 0 && stepIndex < mission.stages.length
      ? mission.stages[stepIndex]
      : null;
  const showingSummary =
    state.screen >= mission.stages.length && isS8Complete(mission, state);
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

  const invalidate = (patch: Partial<S8MissionState>) => {
    setState((previous) => {
      const next = { ...previous, ...patch };
      return previous.screen >= 0 && previous.screen < mission.stages.length
        ? clearS8Validation(next, previous.screen)
        : next;
    });
    resetFeedback();
  };

  const tryCheck = () => {
    if (!stage || stepIndex < 0) return;
    const result = evaluateS8Stage(mission, stage, state);
    setWrongIds(result.wrongIds);
    setFeedbackOk(result.ok);
    setFeedback(
      result.messageKey === "empty"
        ? locale === "en"
          ? "Complete this stage first."
          : "كمّل المرحلة دي الأول."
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
      return;
    }
    if (!state.validated[stepIndex]) return;
    const nextScreen = stepIndex + 1;
    if (nextScreen >= mission.stages.length) {
      if (!isS8Complete(mission, state)) return;
      setState((previous) => ({ ...previous, screen: mission.stages.length }));
    } else {
      setState((previous) => ({ ...previous, screen: nextScreen }));
    }
    resetFeedback();
    setHintOpen(false);
    setRetrievalRan(false);
  };

  const goBack = () => {
    if (state.screen <= -1) return;
    setState((previous) => ({
      ...previous,
      screen: Math.max(-1, previous.screen - 1),
    }));
    resetFeedback();
    setHintOpen(false);
    setRetrievalRan(false);
  };

  const handleRestart = () => {
    const accepted = window.confirm(
      locale === "en"
        ? "Restart this mission? Its saved answers will be cleared."
        : "تعيد المهمة من الأول؟ إجابات المهمة المحفوظة هتتمسح.",
    );
    if (!accepted) return;
    clearMissionState(storageParams);
    setState(initialS8State(mission));
    setRanCases([]);
    setRetrievalRan(false);
    resetFeedback();
    setHintOpen(false);
  };

  const move = (
    values: string[],
    index: number,
    direction: -1 | 1,
    apply: (next: string[]) => void,
  ) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= values.length) return;
    const next = [...values];
    const [item] = next.splice(index, 1);
    next.splice(nextIndex, 0, item);
    apply(next);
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
          <p className="text-sm leading-relaxed">
            {pickLocale(mission.completion, locale)}
          </p>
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
            <span className="rounded-full border border-border/50 bg-secondary/25 px-2.5 py-1 text-xs text-muted-foreground">
              {ui("simulation")}
            </span>
            <h3 className="w-full text-base font-semibold">
              {pickLocale(stage.title, locale)}
            </h3>
          </div>

          <p className="rounded-lg bg-secondary/30 px-3 py-2 text-sm italic">
            {pickLocale(stage.dialogue, locale)}
          </p>
          <p className="text-sm leading-relaxed">
            {pickLocale(stage.instruction, locale)}
          </p>

          {stage.kind === "parser-compare" ? (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-xl border border-border/70">
                <table className="w-full text-sm" dir="ltr">
                  <tbody>
                    {pickLocale(stage.config.source, locale)
                      .split("\n")
                      .map((row, rowIndex) => (
                        <tr key={row} className={cn(rowIndex > 0 && "border-t")}>
                          {row.split("|").map((cell, cellIndex) => (
                            <td
                              key={`${rowIndex}-${cellIndex}`}
                              className={cn("p-3", rowIndex === 0 && "font-semibold")}
                            >
                              {cell.trim()}
                            </td>
                          ))}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {stage.config.options.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={state.prepare === option.id}
                    onClick={() => invalidate({ prepare: option.id })}
                    className={cn(
                      "whitespace-pre-wrap rounded-xl border p-3 text-start text-sm",
                      state.prepare === option.id
                        ? "border-primary bg-primary/5"
                        : "border-border/70",
                      wrongIds.includes(stage.id) && "border-destructive/50",
                    )}
                    dir="ltr"
                  >
                    <span className="mb-2 block font-semibold">{option.id}</span>
                    {pickLocale(option.text, locale)}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {stage.kind === "sequence" ? (
            <ol className="space-y-2">
              {state.index.map((id, index) => {
                const item = stage.config.items.find((candidate) => candidate.id === id);
                if (!item) return null;
                return (
                  <li key={id}>
                    <div
                      ref={(element) => {
                        cardRefs.current[id] = element;
                      }}
                      tabIndex={-1}
                      className="flex items-center gap-2 rounded-xl border border-border/70 bg-background p-3 outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1 text-sm">
                        {pickLocale(item.label, locale)}
                      </span>
                      <div className="flex gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-10 w-10"
                          disabled={index === 0}
                          aria-label={missionCopy.moveUp}
                          onClick={() =>
                            move(state.index, index, -1, (indexOrder) =>
                              invalidate({ index: indexOrder }),
                            )
                          }
                        >
                          <ChevronUp className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="h-10 w-10"
                          disabled={index === state.index.length - 1}
                          aria-label={missionCopy.moveDown}
                          onClick={() =>
                            move(state.index, index, 1, (indexOrder) =>
                              invalidate({ index: indexOrder }),
                            )
                          }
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

          {stage.kind === "retrieval-lab" ? (
            <div className="space-y-3">
              <p className="rounded-xl border border-border/60 bg-secondary/30 p-3 text-sm">
                {pickLocale(stage.config.query, locale)}
              </p>
              <label className="block space-y-2 text-sm">
                <span className="flex justify-between">
                  <span>Top K</span>
                  <b>{state.retrieveK}</b>
                </span>
                <input
                  type="range"
                  min={stage.config.minK}
                  max={stage.config.maxK}
                  value={state.retrieveK}
                  className="w-full accent-primary"
                  onChange={(event) => {
                    invalidate({ retrieveK: Number(event.target.value) });
                    setRetrievalRan(false);
                  }}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4].map((k) => (
                  <Button
                    key={k}
                    type="button"
                    size="sm"
                    variant={state.retrieveK === k ? "default" : "outline"}
                    onClick={() => {
                      invalidate({ retrieveK: k });
                      setRetrievalRan(false);
                    }}
                  >
                    K={k}
                  </Button>
                ))}
                <Button type="button" size="sm" onClick={() => setRetrievalRan(true)}>
                  {ui("run")}
                </Button>
              </div>
              {retrievalRan ? (
                <div className="overflow-x-auto rounded-xl border border-border/70" dir="ltr">
                  <table className="w-full text-sm">
                    <thead className="bg-secondary/50 text-xs">
                      <tr>
                        <th className="p-2 text-left">ID</th>
                        <th className="p-2 text-right">I</th>
                        <th className="p-2 text-right">D</th>
                      </tr>
                    </thead>
                    <tbody>
                      {search([1, 0], state.retrieveK, mission.records).map((hit) => (
                        <tr
                          key={hit.id}
                          className={cn(
                            "border-t border-border/50",
                            hit.id === "education" && "bg-emerald-500/10",
                          )}
                        >
                          <td className="p-2 font-mono">{hit.id}</td>
                          <td className="p-2 text-right font-mono">{hit.I}</td>
                          <td className="p-2 text-right font-mono">{hit.D.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ) : null}

          {stage.kind === "chunk-compare" ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-border/70 bg-background p-3 text-sm leading-7">
                <p className="font-bold">EXPERIENCE</p>
                <p>
                  Built search systems and improved the candidate{" "}
                  <mark className="rounded bg-red-200 px-1">experience</mark> with reliable evidence.
                </p>
                <p className="mt-2 font-bold">EDUCATION</p>
                <p>Engineering, Delta University, 2022.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {stage.config.options.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={state.semantic === option.id}
                    onClick={() => invalidate({ semantic: option.id })}
                    className={cn(
                      "rounded-xl border p-3 text-start text-sm",
                      state.semantic === option.id
                        ? "border-primary bg-primary/5"
                        : "border-border/70",
                    )}
                  >
                    <span
                      className={cn(
                        "mb-2 block rounded px-2 py-1 font-mono text-xs",
                        option.id === "regex"
                          ? "bg-red-100 text-red-800"
                          : "bg-emerald-100 text-emerald-800",
                      )}
                      dir="ltr"
                    >
                      {option.id === "regex"
                        ? "…candidate | experience with reliable evidence"
                        : "EXPERIENCE → complete paragraph intact"}
                    </span>
                    {pickLocale(option.label, locale)}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {stage.kind === "json-inspector" ? (
            <div className="space-y-3">
              <pre
                className="overflow-x-auto rounded-xl border border-border/70 bg-secondary/25 p-3 text-xs"
                dir="ltr"
              >
                {JSON.stringify(stage.config.input, null, 2)}
              </pre>
              {(() => {
                const parsed = parseSections(JSON.stringify(stage.config.input));
                const available = parsed.filter(
                  (record) => !state.schemaSelected.includes(record.id),
                );
                return (
                  <>
                    <Select
                      value=""
                      onValueChange={(id) =>
                        invalidate({
                          schemaSelected: [...state.schemaSelected, id],
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue
                          placeholder={
                            locale === "en"
                              ? "Select a valid record…"
                              : "اختار سجل صالح…"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {available.map((record) => (
                          <SelectItem key={record.id} value={record.id}>
                            {record.id}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {parsed.map((record) => {
                        const selected = state.schemaSelected.includes(record.id);
                        return (
                          <button
                            key={record.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              invalidate({
                                schemaSelected: selected
                                  ? state.schemaSelected.filter((id) => id !== record.id)
                                  : [...state.schemaSelected, record.id],
                              })
                            }
                            className={cn(
                              "rounded-xl border p-3 text-start text-sm",
                              selected
                                ? "border-primary bg-primary/5"
                                : "border-border/70",
                            )}
                          >
                            <b>{record.id}</b>
                            <span className="mt-2 block break-all font-mono text-xs" dir="ltr">
                              text: {record.text}
                            </span>
                            <span className="mt-1 block font-mono text-xs" dir="ltr">
                              metadata: {JSON.stringify(record.metadata)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {locale === "en"
                        ? "Empty sections are skipped by the parser."
                        : "الأقسام الفارغة بيتخطاها المحلل."}
                    </p>
                  </>
                );
              })()}
            </div>
          ) : null}

          {stage.kind === "mapping-board" ? (
            <div className="space-y-3">
              <div className="grid grid-cols-[2rem_1fr_1fr] gap-2 text-sm">
                <b>#</b>
                <b>{locale === "en" ? "Vector ID (fixed)" : "معرف المتجه (ثابت)"}</b>
                <b>{locale === "en" ? "Text ID" : "معرف النص"}</b>
                {stage.config.expected.map((vectorId, index) => (
                  <div key={vectorId} className="contents">
                    <span className="self-center font-mono">{index}</span>
                    <div className="self-center rounded-lg border bg-secondary/30 p-2 font-mono text-xs">
                      {vectorId}
                    </div>
                    <div
                      ref={(element) => {
                        cardRefs.current[state.alignTextIds[index]] = element;
                      }}
                      tabIndex={-1}
                      className={cn(
                        "flex items-center gap-1 rounded-lg border p-1 ps-2 font-mono text-xs outline-none",
                        state.alignTextIds[index] === vectorId
                          ? "border-emerald-500/40 bg-emerald-500/5"
                          : "border-amber-500/50 bg-amber-500/5",
                      )}
                    >
                      <span className="min-w-0 flex-1">{state.alignTextIds[index]}</span>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-10 w-10"
                        disabled={index === 0}
                        aria-label={missionCopy.moveUp}
                        onClick={() =>
                          move(state.alignTextIds, index, -1, (alignTextIds) =>
                            invalidate({ alignTextIds }),
                          )
                        }
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-10 w-10"
                        disabled={index === state.alignTextIds.length - 1}
                        aria-label={missionCopy.moveDown}
                        onClick={() =>
                          move(state.alignTextIds, index, 1, (alignTextIds) =>
                            invalidate({ alignTextIds }),
                          )
                        }
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              {stage.config.expected.every(
                (id, index) => state.alignTextIds[index] === id,
              ) ? (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-2 text-sm text-emerald-800">
                  {locale === "en" ? "All positions aligned." : "كل المواضع متطابقة."}
                </p>
              ) : (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 text-sm text-amber-800">
                  {locale === "en"
                    ? "Mismatch: returned I may point to the wrong text."
                    : "عدم تطابق: قيمة I ممكن تشير لنص غلط."}
                </p>
              )}
            </div>
          ) : null}

          {stage.kind === "acceptance-console" ? (
            <div className="space-y-2">
              {stage.config.cases.map((id) => {
                const ran = ranCases.includes(id);
                const passed = state.deliverPassed.includes(id);
                const trace = caseTrace(mission, id);
                return (
                  <div
                    key={id}
                    className={cn(
                      "space-y-2 rounded-xl border p-3",
                      passed
                        ? "border-emerald-500/40 bg-emerald-500/5"
                        : "border-border/70",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">
                        {pickLocale(CASE_LABELS[id] ?? { ar: id, en: id }, locale)}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          const ok = runCase(mission, id);
                          setRanCases((current) => [...new Set([...current, id])]);
                          invalidate({
                            deliverPassed: ok
                              ? [...new Set([...state.deliverPassed, id])]
                              : state.deliverPassed.filter((caseId) => caseId !== id),
                          });
                        }}
                      >
                        {ui("run")}
                      </Button>
                    </div>
                    {ran ? (
                      <div className="grid gap-1 rounded-lg bg-secondary/40 p-2 font-mono text-xs" dir="ltr">
                        <span>expected: {trace.expected}</span>
                        <span>actual: {trace.actual}</span>
                        <b className={passed ? "text-emerald-700" : "text-destructive"}>
                          {passed ? "PASS ✓" : "FAIL ✕"}
                        </b>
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
            <Button
              type="button"
              variant="ghost"
              onClick={() => setHintOpen((open) => !open)}
            >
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
