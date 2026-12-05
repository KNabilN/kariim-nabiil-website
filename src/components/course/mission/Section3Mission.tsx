import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  clearS3Validation,
  evaluateS3Stage,
  initialS3State,
  isS3Complete,
  normalizePrediction,
  outcomeLabel,
  restoreS3State,
  runAcceptanceCase,
  runLegacyCase,
  type DispatchOutcome,
  type S3MissionState,
} from "@/lib/missions/s3/engine";
import type { ResolvedSection3Mission } from "@/lib/missions/s3/registry";
import {
  formatDisplayRange,
  pickLocale,
  websiteLessonTitleFromMissionLabel,
} from "@/lib/missions/s3/schema";
import { clearMissionState, loadMissionState, saveMissionState } from "@/lib/missions/storage";
import { cn } from "@/lib/utils";
import type { MissionReviewRequest } from "./LessonMission";

type Props = {
  mission: ResolvedSection3Mission;
  studentId: string;
  courseId: string;
  returnFocus?: boolean;
  onReviewRequest?: (payload: MissionReviewRequest) => void;
  onCompletedChange?: (complete: boolean) => void;
};

const QUICK_PREDICTIONS = [
  "invalid_json",
  "invalid_route",
  "invalid_operands",
  "division_by_zero",
] as const;

const UI_FALLBACKS: Record<string, { ar: string; en: string }> = {
  start: { ar: "ابدأ", en: "Start" },
  check: { ar: "تحقق", en: "Check" },
  back: { ar: "رجوع", en: "Back" },
  complete: { ar: "المهمة اكتملت", en: "Mission complete" },
  reset: { ar: "ابدأ من جديد", en: "Restart" },
  simulation: { ar: "محاكاة تعليمية", en: "Educational simulation" },
  run: { ar: "شغّل المحاكاة", en: "Run simulation" },
  predict: { ar: "توقعك", en: "Your prediction" },
  cause: { ar: "سبب العطل", en: "Failure cause" },
  preview: { ar: "معاينة الطلب", en: "Request preview" },
  trace: { ar: "المسار", en: "Trace" },
  retry: { ar: "حاول تاني", en: "Try again" },
  next: { ar: "التالي", en: "Next" },
  hint: { ar: "تلميح", en: "Hint" },
  review: { ar: "راجع الدرس", en: "Review lesson" },
  progress: { ar: "التقدم", en: "Progress" },
  invalid_json: { ar: "JSON غير صالح", en: "Invalid JSON" },
  invalid_route: { ar: "مسار غير مسموح", en: "Route not allowed" },
  invalid_operands: { ar: "مدخلات ناقصة أو غير رقمية", en: "Missing or nonnumeric operands" },
  division_by_zero: { ar: "لا يمكن القسمة على صفر", en: "Cannot divide by zero" },
  invalid_result: { ar: "ناتج غير صالح", en: "Invalid result" },
  invalid_input: { ar: "نوع المدخل غير صالح", en: "Invalid input" },
};

export default function Section3Mission({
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
  const [state, setState] = useState<S3MissionState>(() => initialS3State(mission));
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
    setStorageNotice(loaded.notice === "unavailable" ? "unavailable" : loaded.notice);
    setState({ ...restoreS3State(mission, loaded.state), opened: true });
    setFeedback(null);
    setFeedbackOk(false);
    setWrongIds([]);
    setHintOpen(false);
  }, [mission, storageParams]);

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

  const missionDone = isS3Complete(mission, state) && state.screen >= mission.stages.length;
  useEffect(() => {
    onCompletedChange?.(missionDone);
  }, [missionDone, onCompletedChange]);

  const stepIndex = state.screen;
  const stage = stepIndex >= 0 && stepIndex < mission.stages.length ? mission.stages[stepIndex] : null;
  const showingSummary = state.screen >= mission.stages.length && isS3Complete(mission, state);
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

  const invalidate = (patch: Partial<S3MissionState>) => {
    setState((prev) => {
      const next = { ...prev, ...patch };
      return prev.screen >= 0 && prev.screen < mission.stages.length
        ? clearS3Validation(next, prev.screen)
        : next;
    });
    resetFeedback();
  };

  const tryCheck = () => {
    if (!stage || stepIndex < 0) return;
    const result = evaluateS3Stage(stage, state);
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
      resetFeedback();
      setHintOpen(false);
      return;
    }
    if (!state.validated[stepIndex]) return;
    const nextScreen = stepIndex + 1;
    if (nextScreen >= mission.stages.length) {
      if (!isS3Complete(mission, state)) return;
      setState((prev) => ({ ...prev, screen: mission.stages.length }));
    } else {
      setState((prev) => ({ ...prev, screen: nextScreen }));
    }
    resetFeedback();
    setHintOpen(false);
  };

  const goBack = () => {
    if (state.screen <= -1) return;
    setState((prev) => ({ ...prev, screen: Math.max(-1, prev.screen - 1) }));
    resetFeedback();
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
    setState(initialS3State(mission));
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

  const openReview = () => {
    if (!stage) return;
    onReviewRequest?.({
      lessonTitle: websiteLessonTitleFromMissionLabel(stage.lesson),
      displayRange: formatDisplayRange(stage.review.startSeconds, stage.review.endSeconds),
      startSeconds: stage.review.startSeconds,
      endSeconds: stage.review.endSeconds,
    });
  };

  const outcomeText = (outcome: DispatchOutcome) =>
    outcome.error ? ui(outcome.error) : outcomeLabel(outcome);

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

          {stage.type === "order" ? (
            <div className="space-y-3">
              {stage.fixture ? (
                <pre
                  className="overflow-x-auto rounded-lg border border-border/60 bg-secondary/30 p-3 font-mono text-xs"
                  dir="ltr"
                >
                  {stage.fixture}
                </pre>
              ) : null}
              <ol className="space-y-2">
                {(state.order[stage.id] ?? []).map((id, index) => {
                  const item = stage.items.find((candidate) => candidate.id === id);
                  if (!item) return null;
                  const wrong = wrongIds.includes(id);
                  return (
                    <li key={id}>
                      <div
                        ref={(element) => {
                          cardRefs.current[id] = element;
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
            </div>
          ) : null}

          {stage.type === "match" ? (
            <div className="space-y-3">
              {stage.engineeringExtension ? (
                <p className="text-xs text-muted-foreground">
                  {locale === "en"
                    ? "The allowlist safeguard extends the lecture with a safer implementation pattern."
                    : "حماية الـallowlist توسّع فكرة المحاضرة بنمط تنفيذ أكثر أمانًا."}
                </p>
              ) : null}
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
                      onValueChange={(value) =>
                        invalidate({
                          match: {
                            ...state.match,
                            [stage.id]: { ...(state.match[stage.id] ?? {}), [item.id]: value },
                          },
                        })
                      }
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
            </div>
          ) : null}

          {stage.type === "fields" ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                {stage.fields.map((field) => {
                  const wrong = wrongIds.includes(field.id);
                  return (
                    <label key={field.id} className="space-y-1.5 text-sm">
                      <span>{pickLocale(field.label, locale)}</span>
                      <Select
                        value={state.fields[stage.id]?.[field.id] ?? undefined}
                        onValueChange={(value) =>
                          invalidate({
                            fields: {
                              ...state.fields,
                              [stage.id]: {
                                ...(state.fields[stage.id] ?? {}),
                                [field.id]: value,
                              },
                            },
                          })
                        }
                      >
                        <SelectTrigger className={cn(wrong && "border-destructive")}>
                          <SelectValue placeholder={locale === "en" ? "Choose…" : "اختَر…"} />
                        </SelectTrigger>
                        <SelectContent>
                          {field.options.map((option) => (
                            <SelectItem key={option.id} value={option.id}>
                              {pickLocale(option.label, locale)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </label>
                  );
                })}
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground">{ui("preview")}</p>
                <pre
                  className="overflow-x-auto rounded-lg border border-border/60 bg-secondary/30 p-3 font-mono text-xs"
                  dir="ltr"
                >
                  {JSON.stringify(
                    {
                      model:
                        stage.fields
                          .find((field) => field.id === "model")
                          ?.options.find(
                            (option) => option.id === state.fields[stage.id]?.model,
                          )?.label[locale === "en" ? "en" : "ar"] ?? "<model>",
                      messages: [
                        {
                          role: "system",
                          content:
                            stage.fields
                              .find((field) => field.id === "system")
                              ?.options.find(
                                (option) => option.id === state.fields[stage.id]?.system,
                              )?.label[locale === "en" ? "en" : "ar"] ?? "<system content>",
                        },
                        {
                          role: "user",
                          content:
                            stage.fields
                              .find((field) => field.id === "user")
                              ?.options.find(
                                (option) => option.id === state.fields[stage.id]?.user,
                              )?.label[locale === "en" ? "en" : "ar"] ?? "<user content>",
                        },
                      ],
                      response_format:
                        stage.fields
                          .find((field) => field.id === "format")
                          ?.options.find(
                            (option) => option.id === state.fields[stage.id]?.format,
                          )?.label[locale === "en" ? "en" : "ar"] ?? "<response format>",
                    },
                    null,
                    2,
                  )}
                </pre>
              </div>
            </div>
          ) : null}

          {stage.type === "legacyTrace" ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                {stage.cases.map((testCase) => {
                  const answer = state.legacy[stage.id];
                  const trace = answer?.traces[testCase.id];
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
                      <div className="font-mono text-xs" dir="ltr">
                        <p>request: {JSON.stringify(testCase.request)}</p>
                        <p>x: {testCase.x}</p>
                        <p>y: {testCase.y}</p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setState((prev) =>
                            clearS3Validation(
                              runLegacyCase(stage, prev, testCase.id),
                              stepIndex,
                            ),
                          );
                          resetFeedback();
                        }}
                      >
                        {ui("run")}
                      </Button>
                      {trace ? (
                        <div
                          className="space-y-1 border-t border-border/50 pt-2 font-mono text-xs"
                          dir="ltr"
                        >
                          <p className="font-sans font-semibold text-muted-foreground">
                            {ui("trace")}
                          </p>
                          <p>branch: {trace.root ?? "—"}</p>
                          <p>{trace.error ? "error" : "result"}: {outcomeText(trace)}</p>
                          <p>{trace.steps.join(" → ")}</p>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <label className="block space-y-1.5 text-sm">
                <span>{ui("cause")}</span>
                <Select
                  value={state.legacy[stage.id]?.cause ?? undefined}
                  onValueChange={(value) =>
                    invalidate({
                      legacy: {
                        ...state.legacy,
                        [stage.id]: { ...state.legacy[stage.id], cause: value },
                      },
                    })
                  }
                >
                  <SelectTrigger className={cn(wrongIds.includes("cause") && "border-destructive")}>
                    <SelectValue placeholder={locale === "en" ? "Choose…" : "اختَر…"} />
                  </SelectTrigger>
                  <SelectContent>
                    {stage.options.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {pickLocale(option.label, locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            </div>
          ) : null}

          {stage.type === "acceptance" ? (
            <div className="space-y-3">
              {stage.engineeringExtension ? (
                <p className="text-xs text-muted-foreground">
                  {locale === "en"
                    ? "These validation cases extend the lecture into delivery-ready safeguards."
                    : "حالات التحقق دي توسّع المحاضرة بحماية مناسبة للتسليم."}
                </p>
              ) : null}
              {stage.cases.map((testCase) => {
                const answer = state.acceptance[stage.id];
                const draft = answer?.drafts[testCase.id] ?? "";
                const result = answer?.results[testCase.id];
                const attempted = answer?.runs.includes(testCase.id) ?? false;
                const successful =
                  answer?.predictions[testCase.id] != null &&
                  normalizePrediction(answer.predictions[testCase.id]) === testCase.expected;

                const updateDraft = (value: string) => {
                  const current = state.acceptance[stage.id];
                  const predictions = { ...(current?.predictions ?? {}) };
                  delete predictions[testCase.id];
                  invalidate({
                    acceptance: {
                      ...state.acceptance,
                      [stage.id]: {
                        ...current,
                        predictions,
                        drafts: { ...(current?.drafts ?? {}), [testCase.id]: value },
                        runs: current?.runs ?? [],
                        results: current?.results ?? {},
                      },
                    },
                  });
                };

                return (
                  <div
                    key={testCase.id}
                    className={cn(
                      "space-y-3 rounded-xl border p-3",
                      successful
                        ? "border-emerald-500/40 bg-emerald-500/5"
                        : wrongIds.includes(testCase.id)
                          ? "border-destructive/50"
                          : "border-border/70",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium">{pickLocale(testCase.input, locale)}</p>
                      {successful ? (
                        <span
                          className="shrink-0 text-sm font-bold text-emerald-700"
                          aria-label={locale === "en" ? "Correct prediction" : "توقع صحيح"}
                        >
                          ✓
                        </span>
                      ) : null}
                    </div>
                    <pre
                      className="overflow-x-auto rounded-lg bg-secondary/40 p-2 font-mono text-xs"
                      dir="ltr"
                    >
                      {testCase.response}
                    </pre>
                    <div className="space-y-2">
                      <Input
                        value={draft}
                        onChange={(event) => updateDraft(event.target.value)}
                        placeholder={ui("predict")}
                        aria-label={`${ui("predict")}: ${pickLocale(testCase.input, locale)}`}
                        className="font-mono"
                        dir="ltr"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_PREDICTIONS.map((code) => (
                          <Button
                            key={code}
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 font-mono text-[11px]"
                            onClick={() => updateDraft(code)}
                          >
                            {code}
                          </Button>
                        ))}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!normalizePrediction(draft)}
                      onClick={() => {
                        const ran = runAcceptanceCase(stage, state, testCase.id);
                        if (!normalizePrediction(draft)) return;
                        setState(clearS3Validation(ran.state, stepIndex));
                        resetFeedback();
                      }}
                    >
                      {attempted && !successful ? ui("retry") : ui("run")}
                    </Button>
                    {attempted && result ? (
                      <div
                        className="space-y-1 border-t border-border/50 pt-2 font-mono text-xs"
                        dir="ltr"
                      >
                        <p className="font-sans font-semibold text-muted-foreground">
                          {ui("trace")}
                        </p>
                        <p>
                          {[
                            ...result.steps,
                            ...(result.steps[result.steps.length - 1] === "result"
                              ? []
                              : [result.error ? "error" : "result"]),
                          ].join(" → ")}
                        </p>
                        <p>{result.error ? "error" : "result"}: {outcomeText(result)}</p>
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
            <Button type="button" variant="ghost" onClick={() => setHintOpen((value) => !value)}>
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
