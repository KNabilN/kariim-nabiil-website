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
  clearS11Validation,
  createMemory,
  evaluateS11Stage,
  initialS11State,
  isS11Complete,
  restoreS11State,
  runCase,
  runCrew,
  type S11MissionState,
} from "@/lib/missions/s11/engine";
import type { ResolvedSection11Mission } from "@/lib/missions/s11/registry";
import {
  lessonTitleFromMissionLesson,
  pickLocale,
} from "@/lib/missions/s11/schema";
import {
  clearMissionState,
  loadMissionState,
  saveMissionState,
} from "@/lib/missions/storage";
import { cn } from "@/lib/utils";
import type { MissionReviewRequest } from "./LessonMission";

type Props = {
  mission: ResolvedSection11Mission;
  studentId: string;
  courseId: string;
  returnFocus?: boolean;
  onReviewRequest?: (payload: MissionReviewRequest) => void;
  onCompletedChange?: (complete: boolean) => void;
};

const FALLBACKS: Record<string, { ar: string; en: string }> = {
  start: { ar: "ابدأ", en: "Start" },
  check: { ar: "تحقق", en: "Check" },
  back: { ar: "رجوع", en: "Back" },
  next: { ar: "التالي", en: "Next" },
  hint: { ar: "تلميح", en: "Hint" },
  review: { ar: "راجع الدرس", en: "Review lesson" },
  progress: { ar: "التقدم", en: "Progress" },
  complete: { ar: "المهمة اكتملت", en: "Mission complete" },
  reset: { ar: "ابدأ من جديد", en: "Reset mission" },
  run: { ar: "شغّل المحاكاة", en: "Run simulation" },
  kickoff: { ar: "Kickoff", en: "Kickoff" },
  clearSession: { ar: "امسح الجلسة", en: "Clear session" },
  switchUser: { ar: "بدّل المستخدم", en: "Switch user" },
  simulation: { ar: "محاكاة تعليمية", en: "Educational simulation" },
};

const AGENT_RESPONSIBILITIES: Record<string, { ar: string; en: string }> = {
  evaluator: {
    ar: "يحوّل وصف الفريق إلى تقييم منظم لنقاط القوة والفجوات.",
    en: "Turns the team brief into a structured strengths and gaps evaluation.",
  },
  researcher: {
    ar: "يبحث عن دليل سوق تجريبي للأدوات والمهارات الناقصة.",
    en: "Finds simulated market evidence for the missing tools and skills.",
  },
  writer: {
    ar: "يحوّل النتائج إلى وصف وظيفي واضح للمراجعة البشرية.",
    en: "Turns the findings into a clear job description for human review.",
  },
};

function acceptanceTrace(mission: ResolvedSection11Mission, id: string) {
  if (id === "happy") return runCrew(mission);
  if (id === "invalid") return runCrew(mission, { evaluation: {} });
  if (id === "searchfail") return runCrew(mission, { searchAvailable: false });
  if (id === "badtool") return runCrew(mission, { toolAgent: "writer" });
  if (id === "memory") {
    const memory = createMemory();
    memory.remember("maya", "one", "n8n", true);
    memory.clearSession("maya", "one");
    return {
      status: memory.recall("maya", "two") === "n8n" ? "durable_memory" : "memory_lost",
      trace: ["remember", "clear_session", "new_session", "recall"],
      published: false,
    };
  }
  const memory = createMemory();
  memory.remember("maya", "one", "private brief", true);
  return {
    status: memory.recall("other", "one") === null ? "users_isolated" : "privacy_failure",
    trace: ["remember:user=maya", "recall:user=other"],
    published: false,
  };
}

export default function Section11Mission({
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
  const memoryRef = useRef(createMemory());
  const [state, setState] = useState<S11MissionState>(() => initialS11State(mission));
  const [storageNotice, setStorageNotice] =
    useState<"ok" | "unavailable" | "invalid">("ok");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackOk, setFeedbackOk] = useState(false);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [hintOpen, setHintOpen] = useState(false);
  const [ranCases, setRanCases] = useState<string[]>([]);
  const [memoryUser, setMemoryUser] = useState("maya");
  const [memorySession, setMemorySession] = useState("session-1");
  const [memoryMessage, setMemoryMessage] = useState<string | null>(null);

  const ui = (key: string) => {
    const text = mission.ui[key] ?? FALLBACKS[key];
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
    setState({ ...restoreS11State(mission, loaded.state), opened: true });
    setFeedback(null);
    setFeedbackOk(false);
    setWrongIds([]);
    setHintOpen(false);
    setRanCases([]);
    memoryRef.current = createMemory();
    setMemoryUser("maya");
    setMemorySession("session-1");
    setMemoryMessage(null);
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

  const missionDone =
    isS11Complete(mission, state) && state.screen >= mission.stages.length;
  useEffect(() => {
    onCompletedChange?.(missionDone);
  }, [missionDone, onCompletedChange]);

  const stepIndex = state.screen;
  const stage =
    stepIndex >= 0 && stepIndex < mission.stages.length
      ? mission.stages[stepIndex]
      : null;
  const showingSummary =
    state.screen >= mission.stages.length && isS11Complete(mission, state);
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

  const invalidate = (patch: Partial<S11MissionState>) => {
    setState((previous) => {
      const next = { ...previous, ...patch };
      return previous.screen >= 0 && previous.screen < mission.stages.length
        ? clearS11Validation(next, previous.screen)
        : next;
    });
    resetFeedback();
  };

  const tryCheck = () => {
    if (!stage || stepIndex < 0) return;
    const result = evaluateS11Stage(mission, stage, state);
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
    const next = stepIndex + 1;
    if (next >= mission.stages.length && !isS11Complete(mission, state)) return;
    setState((previous) => ({
      ...previous,
      screen: Math.min(next, mission.stages.length),
    }));
    resetFeedback();
    setHintOpen(false);
  };

  const goBack = () => {
    if (state.screen <= -1) return;
    setState((previous) => ({
      ...previous,
      screen: Math.max(-1, previous.screen - 1),
    }));
    resetFeedback();
    setHintOpen(false);
  };

  const restart = () => {
    const accepted = window.confirm(
      locale === "en"
        ? "Restart this mission? Its saved answers will be cleared."
        : "تعيد المهمة من الأول؟ إجابات المهمة المحفوظة هتتمسح.",
    );
    if (!accepted) return;
    clearMissionState(storageParams);
    setState(initialS11State(mission));
    setRanCases([]);
    memoryRef.current = createMemory();
    setMemoryMessage(null);
    resetFeedback();
    setHintOpen(false);
  };

  const move = (
    values: string[],
    index: number,
    direction: -1 | 1,
    apply: (next: string[]) => void,
  ) => {
    const target = index + direction;
    if (target < 0 || target >= values.length) return;
    const next = [...values];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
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

  const renderOrder = (
    values: string[],
    items: { id: string; label: { ar: string; en: string } }[],
    apply: (next: string[]) => void,
    code = false,
  ) => (
    <ol className="space-y-2" dir={code ? "ltr" : undefined}>
      {values.map((id, index) => {
        const item = items.find((candidate) => candidate.id === id);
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
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold">
                {index + 1}
              </span>
              <span
                className={cn(
                  "min-w-0 flex-1 text-sm",
                  code && "whitespace-pre font-mono text-xs",
                )}
              >
                {pickLocale(item.label, locale)}
              </span>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-10 w-10 shrink-0"
                disabled={index === 0}
                aria-label={missionCopy.moveUp}
                onClick={() => move(values, index, -1, apply)}
              >
                <ChevronUp className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="h-10 w-10 shrink-0"
                disabled={index === values.length - 1}
                aria-label={missionCopy.moveDown}
                onClick={() => move(values, index, 1, apply)}
              >
                <ChevronDown className="h-4 w-4" />
              </Button>
            </div>
          </li>
        );
      })}
    </ol>
  );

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
          <Button type="button" variant="outline" onClick={restart}>
            {ui("reset")}
          </Button>
        </div>
      ) : stepIndex < 0 ? (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed">{pickLocale(mission.intro, locale)}</p>
          <div className="rounded-xl border border-border/70 bg-secondary/30 p-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {locale === "en" ? "Hiring brief" : "ملخص التوظيف"}
            </p>
            <p className="text-sm leading-relaxed">
              {pickLocale(mission.fixtures.brief, locale)}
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

          {stage.kind === "sequence"
            ? renderOrder(state.design, stage.config.items, (design) =>
                invalidate({ design }),
              )
            : null}

          {stage.kind === "field-builder" ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                {stage.config.fields.map((field) => (
                  <label key={field.id} className="space-y-1.5 text-sm">
                    <span className="font-medium">{pickLocale(field.label, locale)}</span>
                    <Select
                      value={state.agents[field.id] ?? ""}
                      onValueChange={(value) =>
                        invalidate({ agents: { ...state.agents, [field.id]: value } })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={locale === "en" ? "Choose…" : "اختار…"} />
                      </SelectTrigger>
                      <SelectContent>
                        {stage.config.values.map((value) => (
                          <SelectItem key={value.id} value={value.id}>
                            {pickLocale(value.label, locale)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                ))}
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {Object.entries(AGENT_RESPONSIBILITIES).map(([id, responsibility]) => (
                  <div key={id} className="rounded-xl border border-border/70 p-3">
                    <p className="font-mono text-xs font-bold uppercase">{id}</p>
                    <p className="mt-2 text-sm leading-relaxed">
                      {pickLocale(responsibility, locale)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {stage.kind === "schema-builder" ? (
            <div className="space-y-3">
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">{locale === "en" ? "Assigned agent" : "الوكيل المسؤول"}</span>
                <Select
                  value={state.task.agent ?? ""}
                  onValueChange={(agent) =>
                    invalidate({ task: { ...state.task, agent } })
                  }
                >
                  <SelectTrigger><SelectValue placeholder={locale === "en" ? "Choose agent…" : "اختار الوكيل…"} /></SelectTrigger>
                  <SelectContent>
                    {stage.config.agentOptions.map((agent) => (
                      <SelectItem key={agent.id} value={agent.id}>
                        {pickLocale(agent.label, locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <div className="grid gap-2 sm:grid-cols-3">
                {stage.config.fields.map((field) => (
                  <label key={field} className="space-y-1.5 text-sm">
                    <span className="font-mono text-xs font-semibold">{field}</span>
                    <Select
                      value={state.task[field] ?? ""}
                      onValueChange={(value) =>
                        invalidate({ task: { ...state.task, [field]: value } })
                      }
                    >
                      <SelectTrigger><SelectValue placeholder="type" /></SelectTrigger>
                      <SelectContent>
                        {stage.config.typeOptions.map((type) => (
                          <SelectItem key={type} value={type}>{type}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                ))}
              </div>
              <div className="grid gap-2 sm:grid-cols-2" dir="ltr">
                <pre className="overflow-x-auto rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs" dir="ltr">
                  {JSON.stringify({
                    strengths: pickLocale(mission.fixtures.evaluation.strengths, locale),
                    weaknesses: mission.fixtures.evaluation.weaknesses.map((item) =>
                      pickLocale(item, locale),
                    ),
                    missing_tools: mission.fixtures.evaluation.missing_tools,
                  }, null, 2)}
                </pre>
                <pre className="overflow-x-auto rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs" dir="ltr">
                  {JSON.stringify({
                    strengths: ["Python"],
                    weaknesses: "automation",
                    missing_tools: [],
                  }, null, 2)}
                </pre>
              </div>
            </div>
          ) : null}

          {stage.kind === "crew-builder" ? (
            <div className="space-y-3">
              <Select
                value={state.crew.process ?? ""}
                onValueChange={(process) =>
                  invalidate({ crew: { ...state.crew, process, kickoff: false } })
                }
              >
                <SelectTrigger><SelectValue placeholder={locale === "en" ? "Choose process…" : "اختار نمط التنفيذ…"} /></SelectTrigger>
                <SelectContent>
                  {stage.config.processOptions.map((process) => (
                    <SelectItem key={process} value={process}>{process}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {renderOrder(state.crew.tasks, stage.config.tasks, (tasks) =>
                invalidate({ crew: { ...state.crew, tasks, kickoff: false } }),
              )}
              <Button
                type="button"
                onClick={() =>
                  invalidate({ crew: { ...state.crew, kickoff: true } })
                }
              >
                {ui("kickoff")}
              </Button>
              {state.crew.kickoff ? (() => {
                const result = runCrew(mission);
                return (
                  <div className="space-y-2 rounded-xl border border-border/70 bg-secondary/25 p-3 text-sm">
                    <p className="font-mono text-xs" dir="ltr">
                      trace: {result.trace.join(" → ")}
                    </p>
                    <p>
                      {locale === "en"
                        ? "Sequential execution passes each completed result to the next task."
                        : "التنفيذ المتسلسل بيمرّر نتيجة كل مهمة للمهمة اللي بعدها."}
                    </p>
                    <pre className="break-words whitespace-pre-wrap text-xs" dir="ltr">
                      {pickLocale(mission.fixtures.draft, locale)}
                    </pre>
                  </div>
                );
              })() : null}
            </div>
          ) : null}

          {stage.kind === "tool-board" ? (
            <div className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <Select
                  value={state.tools.agent ?? ""}
                  onValueChange={(agent) =>
                    invalidate({ tools: { ...state.tools, agent, run: false } })
                  }
                >
                  <SelectTrigger><SelectValue placeholder={locale === "en" ? "Assign agent…" : "اختار الوكيل…"} /></SelectTrigger>
                  <SelectContent>
                    {stage.config.agents.map((agent) => (
                      <SelectItem key={agent} value={agent}>{agent}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={state.tools.tool ?? ""}
                  onValueChange={(tool) =>
                    invalidate({ tools: { ...state.tools, tool, run: false } })
                  }
                >
                  <SelectTrigger><SelectValue placeholder={locale === "en" ? "Choose tool…" : "اختار الأداة…"} /></SelectTrigger>
                  <SelectContent>
                    {stage.config.tools.map((tool) => (
                      <SelectItem key={tool.id} value={tool.id}>
                        {pickLocale(tool.label, locale)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                onClick={() => invalidate({ tools: { ...state.tools, run: true } })}
                disabled={!state.tools.agent || !state.tools.tool}
              >
                {locale === "en" ? "Run search" : "شغّل البحث"}
              </Button>
              {state.tools.run ? (() => {
                const result = runCrew(mission, {
                  toolAgent: state.tools.agent ?? "",
                  searchAvailable: state.tools.tool === "mock_search",
                });
                return (
                  <div className={cn(
                    "rounded-xl border p-3 text-sm",
                    result.status === "review_required"
                      ? "border-emerald-500/30 bg-emerald-500/5"
                      : "border-destructive/30 bg-destructive/5",
                  )}>
                    <p className="font-mono text-xs" dir="ltr">status: {result.status}</p>
                    {result.status === "review_required" ? mission.fixtures.market.map((item) => (
                      <div key={item.id} className="mt-2" dir="ltr">
                        <p>skills: {item.skills.join(", ")}</p>
                        <p>salary: null</p>
                        <p>{pickLocale(item.source, locale)}</p>
                      </div>
                    )) : (
                      <p className="mt-2">
                        {result.status === "tool_not_allowed"
                          ? "tool error: mock_search is not allowed for this agent"
                          : "tool error: required market search is unavailable"}
                      </p>
                    )}
                  </div>
                );
              })() : null}
            </div>
          ) : null}

          {stage.kind === "code-assembly" ? (
            <div className="space-y-3">
              {renderOrder(state.custom.order, stage.config.lines, (order) =>
                invalidate({ custom: { ...state.custom, order } }),
              true)}
              <Select
                value={state.custom.agent ?? ""}
                onValueChange={(agent) =>
                  invalidate({ custom: { ...state.custom, agent } })
                }
              >
                <SelectTrigger><SelectValue placeholder={locale === "en" ? "Attach to agent…" : "اربط بالوكيل…"} /></SelectTrigger>
                <SelectContent>
                  {["evaluator", "researcher", "writer"].map((agent) => (
                    <SelectItem key={agent} value={agent}>{agent}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {stage.kind === "output-preview" ? (
            <div className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  ["evaluation", ["json", "text"]],
                  ["description", ["json", "text"]],
                  ["format", ["plain", "html-preview"]],
                ].map(([field, options]) => (
                  <label key={field as string} className="space-y-1.5 text-sm">
                    <span className="font-mono text-xs font-semibold">{field as string}</span>
                    <Select
                      value={state.output[field as "evaluation" | "description" | "format"] ?? ""}
                      onValueChange={(value) =>
                        invalidate({ output: { ...state.output, [field as string]: value } })
                      }
                    >
                      <SelectTrigger><SelectValue placeholder="…" /></SelectTrigger>
                      <SelectContent>
                        {(options as string[]).map((option) => (
                          <SelectItem key={option} value={option}>{option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                ))}
                <div className="space-y-1.5 text-sm">
                  <span className="font-mono text-xs font-semibold">publish</span>
                  <div className="flex gap-2">
                    {[false, true].map((value) => (
                      <Button
                        key={String(value)}
                        type="button"
                        size="sm"
                        variant={state.output.publish === value ? "default" : "outline"}
                        onClick={() =>
                          invalidate({ output: { ...state.output, publish: value } })
                        }
                      >
                        {String(value)}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-border/70 bg-background p-3">
                <pre className="break-words whitespace-pre-wrap text-sm" dir="ltr">
                  {pickLocale(mission.fixtures.draft, locale)}
                </pre>
                <p className="mt-3 border-t pt-2 text-xs font-medium text-amber-700">
                  {locale === "en"
                    ? "Escaped preview only — human review is required before publishing."
                    : "معاينة آمنة فقط — لازم مراجعة بشرية قبل النشر."}
                </p>
              </div>
            </div>
          ) : null}

          {stage.kind === "memory-lab" ? (
            <div className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  ["sameSession", ["short", "long", "entity"]],
                  ["newSession", ["short", "long", "entity"]],
                  ["relationship", ["short", "long", "entity"]],
                ].map(([field, options]) => (
                  <label key={field as string} className="space-y-1.5 text-sm">
                    <span className="font-mono text-xs font-semibold">{field as string}</span>
                    <Select
                      value={state.memory[field as "sameSession" | "newSession" | "relationship"] ?? ""}
                      onValueChange={(value) =>
                        invalidate({ memory: { ...state.memory, [field as string]: value } })
                      }
                    >
                      <SelectTrigger><SelectValue placeholder="…" /></SelectTrigger>
                      <SelectContent>
                        {(options as string[]).map((option) => (
                          <SelectItem key={option} value={option}>{option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                ))}
                <div className="space-y-1.5 text-sm">
                  <span className="font-mono text-xs font-semibold">isolateUsers</span>
                  <div className="flex gap-2">
                    {[true, false].map((value) => (
                      <Button
                        key={String(value)}
                        type="button"
                        size="sm"
                        variant={state.memory.isolateUsers === value ? "default" : "outline"}
                        onClick={() =>
                          invalidate({ memory: { ...state.memory, isolateUsers: value } })
                        }
                      >
                        {String(value)}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="space-y-2 rounded-xl border border-border/70 bg-secondary/25 p-3">
                <p className="font-mono text-xs" dir="ltr">
                  user={memoryUser} · session={memorySession}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      memoryRef.current.remember(
                        memoryUser,
                        memorySession,
                        "Approved gap: n8n",
                        true,
                      );
                      memoryRef.current.relate(memoryUser, "engineering", "needs", "n8n");
                      setMemoryMessage(locale === "en" ? "Context remembered." : "تم حفظ السياق.");
                    }}
                  >
                    {locale === "en" ? "Remember demo" : "احفظ المثال"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      memoryRef.current.clearSession(memoryUser, memorySession);
                      setMemoryMessage(
                        memoryRef.current.recall(memoryUser, memorySession) ??
                          (locale === "en" ? "No memory" : "لا توجد ذاكرة"),
                      );
                    }}
                  >
                    {ui("clearSession")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const next = memoryUser === "maya" ? "omar" : "maya";
                      setMemoryUser(next);
                      setMemorySession((current) =>
                        current === "session-1" ? "session-2" : "session-1",
                      );
                      setMemoryMessage(
                        memoryRef.current.recall(next, "session-2") ??
                          (locale === "en" ? "No memory for this user." : "لا توجد ذاكرة لهذا المستخدم."),
                      );
                    }}
                  >
                    {ui("switchUser")}
                  </Button>
                </div>
                {memoryMessage ? <p className="text-sm">{memoryMessage}</p> : null}
              </div>
            </div>
          ) : null}

          {stage.kind === "acceptance-console" ? (
            <div className="space-y-2">
              {stage.config.cases.map((testCase) => {
                const ran = ranCases.includes(testCase.id);
                const passed = state.delivery.includes(testCase.id);
                const trace = acceptanceTrace(mission, testCase.id);
                return (
                  <div
                    key={testCase.id}
                    className={cn(
                      "space-y-2 rounded-xl border p-3",
                      passed
                        ? "border-emerald-500/40 bg-emerald-500/5"
                        : "border-border/70",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">
                        {pickLocale(testCase.label, locale)}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          const ok = runCase(mission, testCase.id);
                          setRanCases((current) => [...new Set([...current, testCase.id])]);
                          invalidate({
                            delivery: ok
                              ? [...new Set([...state.delivery, testCase.id])]
                              : state.delivery.filter((id) => id !== testCase.id),
                          });
                        }}
                      >
                        {ui("run")}
                      </Button>
                    </div>
                    {ran ? (
                      <div className="space-y-1 rounded-lg bg-secondary/40 p-2 font-mono text-xs" dir="ltr">
                        <p>status: {trace.status}</p>
                        <p>trace: {trace.trace.join(" → ")}</p>
                        <b className={passed ? "text-emerald-700" : "text-destructive"}>
                          {passed ? "PASS ✓ · added to delivery" : "FAIL ✕"}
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
