import { useEffect, useMemo, useState } from "react";
import { endOfDay, format, startOfDay, subDays } from "date-fns";
import { Archive, CheckCircle2, Download, Loader2, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

type QuestionStatus = "new" | "answered" | "archived";
type DatePreset = "all" | "today" | "week" | "month" | "custom";

type QuestionRow = {
  id: string;
  student_name: string;
  student_email: string;
  course_title: string;
  lesson_id: string | null;
  lesson_title: string | null;
  question: string;
  status: string;
  created_at: string;
};

function csvEscape(value: string) {
  const text = value.replace(/\r?\n/g, " ").trim();
  if (/[",]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function downloadCsv(filename: string, rows: string[][]) {
  const body = rows.map((row) => row.map(csvEscape).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + body], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function presetRange(preset: DatePreset): { from: string; to: string } {
  const today = format(new Date(), "yyyy-MM-dd");
  if (preset === "today") return { from: today, to: today };
  if (preset === "week") return { from: format(subDays(new Date(), 6), "yyyy-MM-dd"), to: today };
  if (preset === "month") return { from: format(subDays(new Date(), 29), "yyyy-MM-dd"), to: today };
  return { from: "", to: "" };
}

export default function QuestionsPage() {
  const { t, locale } = useLanguage();
  const a = t.admin;
  const q = a.questions;
  const [rows, setRows] = useState<QuestionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | QuestionStatus>("all");
  const [scopeFilter, setScopeFilter] = useState<"all" | "lesson" | "general">("all");
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [search, setSearch] = useState("");

  const fetchRows = async () => {
    setLoading(true);
    setLoadError(null);
    const { data, error } = await supabase
      .from("course_questions")
      .select(
        "id, student_name, student_email, course_title, lesson_id, lesson_title, question, status, created_at",
      )
      .order("created_at", { ascending: false });
    if (error) {
      setLoadError(error.message);
      toast({ title: q.loadFailed, description: error.message, variant: "destructive" });
      setRows([]);
    } else {
      setRows((data as QuestionRow[]) || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    void fetchRows();
  }, []);

  const applyDatePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset === "custom") return;
    const range = presetRange(preset);
    setDateFrom(range.from);
    setDateTo(range.to);
  };

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const fromBound = dateFrom ? startOfDay(new Date(`${dateFrom}T00:00:00`)) : null;
    const toBound = dateTo ? endOfDay(new Date(`${dateTo}T00:00:00`)) : null;

    return rows.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (scopeFilter === "lesson" && !row.lesson_id) return false;
      if (scopeFilter === "general" && row.lesson_id) return false;

      const created = new Date(row.created_at);
      if (fromBound && created < fromBound) return false;
      if (toBound && created > toBound) return false;

      if (!needle) return true;
      return (
        row.student_name.toLowerCase().includes(needle) ||
        row.student_email.toLowerCase().includes(needle) ||
        row.question.toLowerCase().includes(needle) ||
        (row.lesson_title || "").toLowerCase().includes(needle) ||
        row.course_title.toLowerCase().includes(needle)
      );
    });
  }, [rows, statusFilter, scopeFilter, search, dateFrom, dateTo]);

  const newCount = rows.filter((row) => row.status === "new").length;

  const groups = useMemo(() => {
    const map = new Map<string, QuestionRow[]>();
    for (const row of filtered) {
      const key = row.lesson_id ? row.lesson_title || q.untitledLesson : q.generalGroup;
      const list = map.get(key) || [];
      list.push(row);
      map.set(key, list);
    }
    const entries = Array.from(map.entries());
    entries.sort(([left], [right]) => {
      if (left === q.generalGroup) return -1;
      if (right === q.generalGroup) return 1;
      return left.localeCompare(right, locale === "ar" ? "ar" : "en");
    });
    return entries;
  }, [filtered, q.generalGroup, q.untitledLesson, locale]);

  const setStatus = async (id: string, status: QuestionStatus) => {
    const { error } = await supabase.from("course_questions").update({ status }).eq("id", id);
    if (error) toast({ title: q.updateFailed, description: error.message, variant: "destructive" });
    else void fetchRows();
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("course_questions").delete().eq("id", id);
    if (error) toast({ title: q.deleteFailed, description: error.message, variant: "destructive" });
    else void fetchRows();
  };

  const exportSheet = () => {
    if (filtered.length === 0) {
      toast({ title: q.exportEmpty, variant: "destructive" });
      return;
    }

    const header = [
      q.colStudentName,
      q.colStudentEmail,
      q.colCourse,
      q.colLesson,
      q.colQuestion,
      q.colStatus,
      q.colDate,
    ];

    const dataRows = filtered.map((row) => [
      row.student_name,
      row.student_email,
      row.course_title,
      row.lesson_title || q.generalGroup,
      row.question,
      row.status,
      format(new Date(row.created_at), "yyyy-MM-dd HH:mm"),
    ]);

    const stamp = format(new Date(), "yyyy-MM-dd");
    downloadCsv(`course-questions-${stamp}.csv`, [header, ...dataRows]);
    toast({ title: q.exportDone, description: `${filtered.length} ${q.countLabel}` });
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-navy">{a.navQuestions}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {filtered.length} {q.countLabel}
            {newCount > 0 ? ` · ${newCount} ${q.newLabel}` : ""}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{q.subtitle}</p>
        </div>
        <Button type="button" variant="outline" onClick={exportSheet} disabled={filtered.length === 0}>
          <Download className="h-4 w-4" />
          {q.downloadSheet}
        </Button>
      </div>

      {loadError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <p className="font-semibold">{q.loadFailed}</p>
          <p className="mt-1 opacity-90">{loadError}</p>
          <p className="mt-2 text-foreground/80">{q.migrationHint}</p>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={q.searchPlaceholder}
              className="ps-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as "all" | QuestionStatus)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="all">{q.filterAllStatuses}</option>
            <option value="new">{q.statusNew}</option>
            <option value="answered">{q.statusAnswered}</option>
            <option value="archived">{q.statusArchived}</option>
          </select>
          <select
            value={scopeFilter}
            onChange={(event) => setScopeFilter(event.target.value as "all" | "lesson" | "general")}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="all">{q.filterAllScopes}</option>
            <option value="lesson">{q.filterLesson}</option>
            <option value="general">{q.filterGeneral}</option>
          </select>
          <select
            value={datePreset}
            onChange={(event) => applyDatePreset(event.target.value as DatePreset)}
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="all">{q.filterAllDates}</option>
            <option value="today">{q.filterToday}</option>
            <option value="week">{q.filterWeek}</option>
            <option value="month">{q.filterMonth}</option>
            <option value="custom">{q.filterCustom}</option>
          </select>
        </div>

        {(datePreset === "custom" || dateFrom || dateTo) && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>{q.dateFrom}</span>
              <Input
                type="date"
                value={dateFrom}
                onChange={(event) => {
                  setDatePreset("custom");
                  setDateFrom(event.target.value);
                }}
                className="h-10 w-auto"
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>{q.dateTo}</span>
              <Input
                type="date"
                value={dateTo}
                onChange={(event) => {
                  setDatePreset("custom");
                  setDateTo(event.target.value);
                }}
                className="h-10 w-auto"
              />
            </label>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <p className="text-muted-foreground">{a.empty}</p>
      ) : (
        <div className="space-y-8">
          {groups.map(([groupTitle, items]) => (
            <section key={groupTitle} className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-2">
                <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-primary">{groupTitle}</h2>
                <span className="text-xs text-muted-foreground">
                  {items.length} {q.countLabel}
                </span>
              </div>
              <div className="space-y-3">
                {items.map((row) => (
                  <article key={row.id} className="rounded-xl border border-border bg-card p-4 shadow-sm">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-bold text-navy">{row.student_name}</p>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                              row.status === "new" && "bg-primary/10 text-primary",
                              row.status === "answered" && "bg-emerald-500/10 text-emerald-700",
                              row.status === "archived" && "bg-secondary text-muted-foreground",
                            )}
                          >
                            {row.status === "new"
                              ? q.statusNew
                              : row.status === "answered"
                                ? q.statusAnswered
                                : q.statusArchived}
                          </span>
                          {!row.lesson_id && (
                            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                              {q.generalGroup}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {row.student_email} · {row.course_title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(row.created_at).toLocaleString(locale === "ar" ? "ar" : "en")}
                        </p>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{row.question}</p>
                      </div>
                      <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch">
                        {row.status !== "answered" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void setStatus(row.id, "answered")}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            {q.markAnswered}
                          </Button>
                        )}
                        {row.status !== "archived" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void setStatus(row.id, "archived")}
                          >
                            <Archive className="h-4 w-4" />
                            {q.archive}
                          </Button>
                        )}
                        {row.status !== "new" && (
                          <Button type="button" size="sm" variant="ghost" onClick={() => void setStatus(row.id, "new")}>
                            {q.markNew}
                          </Button>
                        )}
                        <Button type="button" size="sm" variant="ghost" onClick={() => void remove(row.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
