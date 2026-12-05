import { useState } from "react";
import { Loader2, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/i18n/LanguageProvider";

export type FeedbackStage = "mid" | "end";

interface CourseFeedbackDialogProps {
  open: boolean;
  stage: FeedbackStage;
  studentId: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  courseTitle: string;
  onClose: () => void;
  onSubmitted: (stage: FeedbackStage) => void;
}

export default function CourseFeedbackDialog({
  open,
  stage,
  studentId,
  studentName,
  studentEmail,
  courseId,
  courseTitle,
  onClose,
  onSubmitted,
}: CourseFeedbackDialogProps) {
  const { t } = useLanguage();
  const copy = t.course.learn.feedback;
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);

  const title = stage === "mid" ? copy.midTitle : copy.endTitle;
  const description =
    stage === "mid"
      ? copy.midDescription
      : copy.endDescription;

  const reset = () => {
    setRating(0);
    setHover(0);
    setComment("");
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (rating < 1) {
      toast({ title: copy.pickRating, description: copy.pickRatingBody, variant: "destructive" });
      return;
    }

    setSaving(true);
    // Table has INSERT for anon but no UPDATE policy — use insert and treat unique conflicts as already submitted.
    const { error } = await supabase.from("course_feedback").insert({
      student_id: studentId,
      course_id: courseId,
      student_name: studentName,
      student_email: studentEmail,
      course_title: courseTitle,
      stage,
      rating,
      comment: comment.trim() || null,
    });
    setSaving(false);

    if (error && !/duplicate|unique|23505/i.test(error.message)) {
      toast({ title: copy.saveFailed, description: error.message, variant: "destructive" });
      return;
    }

    toast({ title: copy.thankYou });
    reset();
    onSubmitted(stage);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5 pt-1">
          <div>
            <Label className="mb-2 block">{copy.rating}</Label>
            <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map((value) => {
                const active = value <= (hover || rating);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-label={(value === 1 ? copy.star : copy.stars).replace("{count}", String(value))}
                    className="rounded-md p-1 transition-transform hover:scale-110"
                    onMouseEnter={() => setHover(value)}
                    onClick={() => setRating(value)}
                  >
                    <Star
                      className={cn(
                        "h-8 w-8",
                        active ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40",
                      )}
                    />
                  </button>
                );
              })}
              {rating > 0 && <span className="ms-2 text-sm font-semibold text-navy">{rating}/5</span>}
            </div>
          </div>

          <div>
            <Label htmlFor="course-feedback-comment">
              {copy.feedback} <span className="font-normal text-muted-foreground">({copy.optional})</span>
            </Label>
            <Textarea
              id="course-feedback-comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              className="mt-1.5 min-h-[110px]"
              placeholder={copy.placeholder}
            />
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={handleClose} disabled={saving}>
              {copy.skip}
            </Button>
            <Button type="button" onClick={() => void handleSubmit()} disabled={saving}>
              {saving ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
              {copy.submit}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
