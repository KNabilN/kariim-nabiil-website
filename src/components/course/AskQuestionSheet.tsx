import { useEffect, useState } from "react";
import { Loader2, MessageCircleQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export type QuestionScope = "lesson" | "general";

interface AskQuestionSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultScope?: QuestionScope;
  studentId: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  courseTitle: string;
  lessonId: string | null;
  lessonTitle: string | null;
}

const MIN_LEN = 10;
const MAX_LEN = 2000;

export default function AskQuestionSheet({
  open,
  onOpenChange,
  defaultScope = "lesson",
  studentId,
  studentName,
  studentEmail,
  courseId,
  courseTitle,
  lessonId,
  lessonTitle,
}: AskQuestionSheetProps) {
  const { t } = useLanguage();
  const copy = t.course.askQuestion;
  const canUseLesson = Boolean(lessonId && lessonTitle);
  const [scope, setScope] = useState<QuestionScope>(canUseLesson ? defaultScope : "general");
  const [question, setQuestion] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setScope(canUseLesson ? defaultScope : "general");
    setQuestion("");
    setSaving(false);
  }, [open, defaultScope, canUseLesson, lessonId]);

  const handleSubmit = async () => {
    const trimmed = question.trim();
    if (trimmed.length < MIN_LEN) {
      toast({
        title: copy.tooShortTitle,
        description: copy.tooShortBody,
        variant: "destructive",
      });
      return;
    }
    if (trimmed.length > MAX_LEN) {
      toast({
        title: copy.tooLongTitle,
        description: copy.tooLongBody,
        variant: "destructive",
      });
      return;
    }

    const useLesson = scope === "lesson" && canUseLesson;
    setSaving(true);
    const { error } = await supabase.from("course_questions").insert({
      student_id: studentId,
      course_id: courseId,
      lesson_id: useLesson ? lessonId : null,
      lesson_title: useLesson ? lessonTitle : null,
      student_name: studentName,
      student_email: studentEmail,
      course_title: courseTitle,
      question: trimmed,
      status: "new",
    });
    setSaving(false);

    if (error) {
      toast({ title: copy.errorTitle, description: error.message, variant: "destructive" });
      return;
    }

    toast({ title: copy.successTitle, description: copy.successBody });
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="flex max-h-[85dvh] flex-col gap-0 rounded-t-2xl p-0 pb-[env(safe-area-inset-bottom)] sm:max-w-lg sm:mx-auto"
      >
        <SheetHeader className="border-b border-border px-5 py-4 text-start">
          <SheetTitle className="flex items-center gap-2 text-navy">
            <MessageCircleQuestion className="h-5 w-5 text-primary" />
            {copy.title}
          </SheetTitle>
          <SheetDescription className="text-sm leading-relaxed">{copy.description}</SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div>
            <Label className="text-sm font-semibold text-navy">{copy.scopeLabel}</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!canUseLesson}
                onClick={() => setScope("lesson")}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                  scope === "lesson"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/40 hover:text-navy",
                  !canUseLesson && "cursor-not-allowed opacity-50",
                )}
              >
                {copy.scopeLesson}
              </button>
              <button
                type="button"
                onClick={() => setScope("general")}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                  scope === "general"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:border-primary/40 hover:text-navy",
                )}
              >
                {copy.scopeGeneral}
              </button>
            </div>
            {scope === "lesson" && lessonTitle ? (
              <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                {copy.aboutLesson}: <span className="font-medium text-foreground">{lessonTitle}</span>
              </p>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">{copy.aboutGeneral}</p>
            )}
          </div>

          <div>
            <Label htmlFor="course-question" className="text-sm font-semibold text-navy">
              {copy.questionLabel}
            </Label>
            <Textarea
              id="course-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={copy.questionPlaceholder}
              className="mt-2 min-h-[140px] resize-y text-base"
              maxLength={MAX_LEN}
              disabled={saving}
            />
            <p className="mt-1.5 text-xs text-muted-foreground">
              {question.trim().length}/{MAX_LEN}
            </p>
          </div>
        </div>

        <div className="flex gap-2 border-t border-border px-5 py-4">
          <Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)} disabled={saving}>
            {copy.cancel}
          </Button>
          <Button type="button" className="flex-1" onClick={() => void handleSubmit()} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : copy.submit}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
