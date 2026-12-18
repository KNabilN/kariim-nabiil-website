import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Star, Trash2, PlusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { supabase } from "@/integrations/supabase/client";
import { normalizeCourseReviews, type CourseReview } from "@/data/courseReviews";
import { defaultCourseReviewsCms } from "@/lib/siteCmsDefaults";
import { getSiteContent, setSiteContent, siteCmsErrorMessage } from "@/lib/siteCms";

type FeedbackRow = {
  id: string;
  student_name: string;
  student_email: string;
  course_title: string;
  stage: string;
  rating: number;
  comment: string | null;
  created_at: string;
};

type NameMode = "registered" | "custom" | "anonymous";

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} of 5`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          className={`h-3.5 w-3.5 ${value <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"}`}
        />
      ))}
    </span>
  );
}

function detectLang(text: string): "ar" | "en" {
  return /[\u0600-\u06FF]/.test(text) ? "ar" : "en";
}

function feedbackReviewId(feedbackId: string) {
  return `feedback-${feedbackId}`;
}

export default function FeedbackPage() {
  const { t, locale } = useLanguage();
  const a = t.admin;
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState<"all" | "mid" | "end">("all");
  const [publishedIds, setPublishedIds] = useState<Set<string>>(new Set());
  const [publishing, setPublishing] = useState(false);

  const [promoteRow, setPromoteRow] = useState<FeedbackRow | null>(null);
  const [nameMode, setNameMode] = useState<NameMode>("registered");
  const [customName, setCustomName] = useState("");
  const [lang, setLang] = useState<"ar" | "en">("ar");

  const loadPublishedIds = async () => {
    const remote = await getSiteContent<unknown>("course_reviews");
    const reviews = normalizeCourseReviews(remote ?? defaultCourseReviewsCms());
    const ids = new Set<string>();
    for (const review of reviews) {
      if (review.id.startsWith("feedback-")) {
        ids.add(review.id.slice("feedback-".length));
      }
    }
    setPublishedIds(ids);
  };

  const fetchRows = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("course_feedback")
      .select("id, student_name, student_email, course_title, stage, rating, comment, created_at")
      .order("created_at", { ascending: false });
    if (error) toast({ title: "Failed to load feedback", description: error.message, variant: "destructive" });
    setRows((data as FeedbackRow[]) || []);
    await loadPublishedIds();
    setLoading(false);
  };

  useEffect(() => {
    void fetchRows();
  }, []);

  const filtered = useMemo(
    () => rows.filter((row) => stageFilter === "all" || row.stage === stageFilter),
    [rows, stageFilter],
  );

  const avg =
    filtered.length > 0 ? filtered.reduce((sum, row) => sum + row.rating, 0) / filtered.length : 0;

  const remove = async (id: string) => {
    const { error } = await supabase.from("course_feedback").delete().eq("id", id);
    if (error) toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    else void fetchRows();
  };

  const openPromote = (row: FeedbackRow) => {
    if (!row.comment?.trim()) {
      toast({
        title: locale === "ar" ? "مفيش تعليق" : "No comment",
        description:
          locale === "ar"
            ? "مش هينفع تنشر تقييم من غير نص على صفحة الكورس."
            : "Only feedback with a comment can be shown on the course page.",
        variant: "destructive",
      });
      return;
    }
    setPromoteRow(row);
    setNameMode("registered");
    setCustomName(row.student_name || "");
    setLang(detectLang(row.comment));
  };

  const confirmPromote = async () => {
    if (!promoteRow?.comment?.trim()) return;

    let displayName: string | null = null;
    if (nameMode === "registered") {
      displayName = promoteRow.student_name.trim() || null;
    } else if (nameMode === "custom") {
      displayName = customName.trim() || null;
      if (!displayName) {
        toast({
          title: locale === "ar" ? "اكتب الاسم" : "Enter a name",
          description: locale === "ar" ? "اختار اسم الطالب اللي هيظهر." : "Choose the student name to display.",
          variant: "destructive",
        });
        return;
      }
    }

    setPublishing(true);
    try {
      const remote = await getSiteContent<unknown>("course_reviews");
      const existing = normalizeCourseReviews(remote ?? defaultCourseReviewsCms());
      const reviewId = feedbackReviewId(promoteRow.id);
      const nextReview: CourseReview = {
        id: reviewId,
        name: displayName,
        quote: promoteRow.comment.trim(),
        lang,
      };

      const withoutDup = existing.filter((item) => item.id !== reviewId);
      const next = [nextReview, ...withoutDup];
      await setSiteContent("course_reviews", next);
      await queryClient.invalidateQueries({ queryKey: ["cms", "course_reviews"] });
      setPublishedIds((prev) => new Set(prev).add(promoteRow.id));
      setPromoteRow(null);
      toast({
        title: locale === "ar" ? "اتضاف لصفحة الكورس" : "Added to course page",
        description:
          locale === "ar"
            ? "الرأي هيظهر في سكشن آراء الطلاب. تقدر تعدّله من Course reviews."
            : "The review will show in Student reviews. You can edit it under Course reviews.",
      });
    } catch (error) {
      toast({
        title: locale === "ar" ? "فشل النشر" : "Could not publish",
        description: siteCmsErrorMessage(error),
        variant: "destructive",
      });
    } finally {
      setPublishing(false);
    }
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
      <div>
        <h1 className="text-2xl font-bold text-navy">{a.navFeedback}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {filtered.length} {locale === "ar" ? "تقييم" : "reviews"}
          {filtered.length > 0 ? ` · ${locale === "ar" ? "متوسط" : "avg"} ${avg.toFixed(1)}/5` : ""}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <select
          value={stageFilter}
          onChange={(event) => setStageFilter(event.target.value as "all" | "mid" | "end")}
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="all">{locale === "ar" ? "كل المراحل" : "All stages"}</option>
          <option value="mid">{locale === "ar" ? "منتصف الكورس" : "Mid-course"}</option>
          <option value="end">{locale === "ar" ? "نهاية الكورس" : "End of course"}</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="text-muted-foreground">{a.empty}</p>
      ) : (
        <div className="space-y-3">
          {filtered.map((row) => {
            const alreadyOnCourse = publishedIds.has(row.id);
            const canPublish = Boolean(row.comment?.trim());
            return (
              <article key={row.id} className="rounded-xl border border-border bg-card p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-navy">{row.student_name}</p>
                      <Stars rating={row.rating} />
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                        {row.stage === "mid"
                          ? locale === "ar"
                            ? "منتصف"
                            : "Mid"
                          : locale === "ar"
                            ? "نهاية"
                            : "End"}
                      </span>
                      {alreadyOnCourse && (
                        <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          {locale === "ar" ? "على صفحة الكورس" : "On course page"}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {row.student_email} · {row.course_title}
                    </p>
                    <p className="text-xs text-muted-foreground">{new Date(row.created_at).toLocaleString()}</p>
                    {row.comment ? (
                      <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">{row.comment}</p>
                    ) : (
                      <p className="mt-2 text-sm italic text-muted-foreground">
                        {locale === "ar" ? "بدون تعليق" : "No comment"}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!canPublish}
                      onClick={() => openPromote(row)}
                      title={
                        alreadyOnCourse
                          ? locale === "ar"
                            ? "تحديث على صفحة الكورس"
                            : "Update on course page"
                          : locale === "ar"
                            ? "إضافة لصفحة الكورس"
                            : "Add to course page"
                      }
                    >
                      <PlusCircle className="me-1 h-4 w-4" />
                      {alreadyOnCourse
                        ? locale === "ar"
                          ? "تحديث"
                          : "Update"
                        : locale === "ar"
                          ? "أضف للكورس"
                          : "Add to course"}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => void remove(row.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(promoteRow)} onOpenChange={(open) => !open && setPromoteRow(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{locale === "ar" ? "إضافة لصفحة الكورس" : "Add to course page"}</DialogTitle>
            <DialogDescription>
              {locale === "ar"
                ? "الرأي هيتضاف في سكشن آراء الطلاب. اختار الاسم اللي هيظهر."
                : "This will appear in Student reviews. Choose the display name."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>{locale === "ar" ? "اسم العرض" : "Display name"}</Label>
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="nameMode"
                    checked={nameMode === "registered"}
                    onChange={() => setNameMode("registered")}
                  />
                  <span>
                    {locale === "ar" ? "الاسم المسجّل" : "Registered name"}
                    {promoteRow?.student_name ? ` (${promoteRow.student_name})` : ""}
                  </span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="nameMode"
                    checked={nameMode === "custom"}
                    onChange={() => setNameMode("custom")}
                  />
                  <span>{locale === "ar" ? "اسم أختاره أنا" : "Custom name"}</span>
                </label>
                {nameMode === "custom" && (
                  <Input
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder={locale === "ar" ? "اسم الطالب" : "Student name"}
                    className="ms-6"
                  />
                )}
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="nameMode"
                    checked={nameMode === "anonymous"}
                    onChange={() => setNameMode("anonymous")}
                  />
                  <span>{locale === "ar" ? "بدون اسم (طالب)" : "Anonymous (Student)"}</span>
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <Label>{locale === "ar" ? "لغة الرأي" : "Review language"}</Label>
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as "ar" | "en")}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="ar">{locale === "ar" ? "عربي" : "Arabic"}</option>
                <option value="en">{locale === "ar" ? "إنجليزي" : "English"}</option>
              </select>
            </div>

            {promoteRow?.comment && (
              <div className="rounded-md border border-border bg-muted/40 p-3 text-sm text-foreground">
                <p className="mb-1 text-xs font-semibold text-muted-foreground">
                  {locale === "ar" ? "معاينة التعليق" : "Comment preview"}
                </p>
                <p className="whitespace-pre-wrap">{promoteRow.comment}</p>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPromoteRow(null)} disabled={publishing}>
              {locale === "ar" ? "إلغاء" : "Cancel"}
            </Button>
            <Button type="button" onClick={() => void confirmPromote()} disabled={publishing}>
              {publishing && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {locale === "ar" ? "أضف لصفحة الكورس" : "Add to course page"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
