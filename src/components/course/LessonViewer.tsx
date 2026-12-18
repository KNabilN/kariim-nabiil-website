import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Download,
  ExternalLink,
  FileText,
  ListVideo,
  Loader2,
  MessageCircleQuestion,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { extractGoogleDriveFileId, getVideoEmbedUrl } from "@/lib/videoUrl";
import { cn } from "@/lib/utils";
import LessonQuiz from "@/components/course/quiz/LessonQuiz";
import type { ResolvedLessonQuiz } from "@/lib/quizzes/registry";

interface Resource {
  id: string;
  title: string;
  file_url: string;
  file_type: string | null;
}

export interface LessonPosition {
  index: number;
  total: number;
  chapterLabel: string;
  nextTitle?: string | null;
}

interface LessonViewerProps {
  lessonId: string;
  title: string;
  description: string | null;
  videoUrl: string | null;
  completed: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  completing?: boolean;
  position: LessonPosition;
  onPrev: () => void;
  onNext: () => void;
  onToggleComplete: () => void;
  onOpenOutline?: () => void;
  onAskQuestion?: () => void;
  isLastLesson?: boolean;
  onAskGeneralQuestion?: () => void;
  quiz?: ResolvedLessonQuiz | null;
  studentId?: string | null;
  courseId?: string | null;
  missionReturnRange?: string | null;
  onBackToMission?: () => void;
}

function extractStoragePath(fileUrl: string): string | null {
  const markers = ["/object/public/course-resources/", "/object/sign/course-resources/", "/course-resources/"];
  for (const marker of markers) {
    const index = fileUrl.indexOf(marker);
    if (index !== -1) {
      try {
        return decodeURIComponent(fileUrl.substring(index + marker.length).split("?")[0]);
      } catch {
        return fileUrl.substring(index + marker.length).split("?")[0];
      }
    }
  }

  return fileUrl.startsWith("http") ? null : fileUrl;
}

const LessonViewer = ({
  lessonId,
  title,
  description,
  videoUrl,
  completed,
  hasPrev,
  hasNext,
  completing,
  position,
  onPrev,
  onNext,
  onToggleComplete,
  onOpenOutline,
  onAskQuestion,
  isLastLesson,
  onAskGeneralQuestion,
  quiz,
  studentId,
  courseId,
  missionReturnRange = null,
  onBackToMission,
}: LessonViewerProps) => {
  const { t, dir } = useLanguage();
  const learn = t.course.learn;
  const askCopy = t.course.askQuestion;
  const missionCopy = t.course.mission;
  const videoSectionRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);

  useEffect(() => {
    setDescriptionExpanded(false);
    const frame = window.requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [lessonId]);

  // Toggle native fullscreen on the video shell with F (YouTube-style).
  useEffect(() => {
    if (!videoUrl || !getVideoEmbedUrl(videoUrl)) return;

    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
    };

    const requestFs = (el: HTMLElement) => {
      const anyEl = el as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
        msRequestFullscreen?: () => Promise<void> | void;
      };
      if (el.requestFullscreen) return el.requestFullscreen();
      if (anyEl.webkitRequestFullscreen) return anyEl.webkitRequestFullscreen();
      if (anyEl.msRequestFullscreen) return anyEl.msRequestFullscreen();
      return undefined;
    };

    const exitFs = () => {
      const doc = document as Document & {
        webkitExitFullscreen?: () => Promise<void> | void;
        msExitFullscreen?: () => Promise<void> | void;
      };
      if (document.exitFullscreen) return document.exitFullscreen();
      if (doc.webkitExitFullscreen) return doc.webkitExitFullscreen();
      if (doc.msExitFullscreen) return doc.msExitFullscreen();
      return undefined;
    };

    const fullscreenElement = () =>
      document.fullscreenElement ||
      (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement ||
      null;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "f" && event.key !== "F") return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (isTypingTarget(event.target)) return;

      const shell = videoSectionRef.current;
      if (!shell) return;

      event.preventDefault();
      const active = fullscreenElement();
      if (active === shell || (active && shell.contains(active))) {
        void exitFs();
      } else {
        void requestFs(shell);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [videoUrl]);

  useEffect(() => {
    let isCurrent = true;
    const fetchResources = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("chapter_resources")
        .select("id, title, file_url, file_type")
        .eq("lesson_id", lessonId)
        .order("created_at");

      if (!isCurrent) return;
      setResources(data || []);
      if (error) {
        toast({ title: learn.resourcesUnavailable, description: error.message, variant: "destructive" });
      }
      setLoading(false);
    };

    void fetchResources();
    return () => {
      isCurrent = false;
    };
  }, [lessonId, learn.resourcesUnavailable]);

  const handleDownload = async (resource: Resource) => {
    const path = extractStoragePath(resource.file_url);
    if (!path) {
      toast({ title: learn.downloadFailed, description: learn.invalidResourcePath, variant: "destructive" });
      return;
    }

    setDownloading(resource.id);
    try {
      const { data, error } = await supabase.storage
        .from("course-resources")
        .createSignedUrl(path, 3600, { download: resource.title });

      if (error || !data?.signedUrl) {
        toast({ title: learn.downloadFailed, description: error?.message || learn.downloadLinkFailed, variant: "destructive" });
        return;
      }

      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast({
        title: learn.downloadFailed,
        description: error instanceof Error ? error.message : learn.resourceOpenFailed,
        variant: "destructive",
      });
    } finally {
      setDownloading(null);
    }
  };

  const embedUrl = videoUrl ? getVideoEmbedUrl(videoUrl) : null;
  const externalVideoUrl = videoUrl && !embedUrl ? videoUrl : null;
  const isDriveVideo = Boolean(videoUrl && extractGoogleDriveFileId(videoUrl));
  const driveOpenUrl = isDriveVideo && videoUrl ? videoUrl : null;
  const PrevIcon = dir === "rtl" ? ArrowRight : ArrowLeft;
  const NextIcon = dir === "rtl" ? ArrowLeft : ArrowRight;

  return (
    <main
      className={cn(
        "min-w-0 flex-1 space-y-4 lg:space-y-6 lg:pb-0",
        // Extra bottom room so quiz option taps aren't swallowed by the fixed lesson bar.
        quiz
          ? "pb-[calc(7.5rem+env(safe-area-inset-bottom))]"
          : "pb-[calc(5.5rem+env(safe-area-inset-bottom))]",
      )}
    >
      {embedUrl && (
        <div
          ref={videoSectionRef}
          tabIndex={-1}
          className={cn(
            "z-20 overflow-hidden border-y border-border bg-black outline-none",
            "-mx-4 sm:mx-0 sm:rounded-xl sm:border",
            // Sticky video covers lower content while scrolling — keep it in flow when a quiz is present.
            quiz ? "relative" : "sticky top-[var(--nav-h,3rem)] lg:static lg:top-auto",
            "phoneLandscape:fixed phoneLandscape:inset-x-0 phoneLandscape:top-12 phoneLandscape:bottom-12 phoneLandscape:z-50 phoneLandscape:m-0 phoneLandscape:flex phoneLandscape:items-center phoneLandscape:justify-center phoneLandscape:border-0 phoneLandscape:rounded-none",
          )}
        >
          <div
            className={cn(
              "aspect-video w-full",
              "phoneLandscape:h-[calc(100dvh-6rem)] phoneLandscape:w-full phoneLandscape:max-w-[calc((100dvh-6rem)*16/9)] phoneLandscape:aspect-auto",
            )}
          >
            <iframe
              key={lessonId}
              src={embedUrl}
              title={title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </div>
      )}

      {driveOpenUrl && (
        <p className="text-center text-xs text-muted-foreground lg:text-start">
          {learn.videoNotPlaying}{" "}
          <a
            href={driveOpenUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            {learn.openInDrive}
          </a>
        </p>
      )}

      {externalVideoUrl && (
        <Button variant="outline" asChild className="w-full sm:w-auto">
          <a href={externalVideoUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="me-2 h-4 w-4" />
            {learn.openLessonVideo}
          </a>
        </Button>
      )}

      <header className="phoneLandscape:hidden">
        <p className="mb-1.5 text-xs font-medium text-muted-foreground">
          {learn.lessonOf
            .replace("{current}", String(position.index))
            .replace("{total}", String(position.total))}
          {position.chapterLabel ? ` · ${position.chapterLabel}` : ""}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <h2 ref={titleRef} tabIndex={-1} className="text-xl font-bold leading-snug outline-none lg:text-2xl">{title}</h2>
          {completed && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {learn.completed}
            </span>
          )}
        </div>
        {(onAskQuestion || (isLastLesson && onAskGeneralQuestion)) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {onAskQuestion && (
              <Button type="button" variant="outline" size="sm" onClick={onAskQuestion}>
                <MessageCircleQuestion className="h-4 w-4" />
                {askCopy.cta}
              </Button>
            )}
            {isLastLesson && onAskGeneralQuestion && (
              <Button type="button" variant="ghost" size="sm" onClick={onAskGeneralQuestion}>
                {askCopy.ctaGeneral}
              </Button>
            )}
          </div>
        )}
        {description && (
          <div className="mt-2">
            <p
              className={cn(
                "text-sm text-muted-foreground lg:text-base",
                !descriptionExpanded && "line-clamp-3 lg:line-clamp-none",
              )}
            >
              {description}
            </p>
            <button
              type="button"
              className="mt-1 min-h-10 rounded px-2 text-xs font-semibold text-primary lg:hidden"
              onClick={() => setDescriptionExpanded((open) => !open)}
            >
              {descriptionExpanded ? learn.showLess : learn.showMore}
            </button>
          </div>
        )}
      </header>

      <div className="phoneLandscape:hidden">
        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {learn.loadingResources}
          </div>
        ) : resources.length > 0 ? (
          <section className="space-y-3 border-t border-border pt-4 lg:pt-5">
            <h3 className="font-semibold">{learn.resources}</h3>
            <ul className="divide-y divide-border">
              {resources.map((resource) => (
                <li key={resource.id}>
                  <Button
                    variant="ghost"
                    onClick={() => void handleDownload(resource)}
                    disabled={downloading === resource.id}
                    className="h-auto min-h-12 w-full justify-start gap-3 whitespace-normal px-3 py-3 text-start sm:px-4"
                  >
                    <FileText className="h-5 w-5 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1 break-words">{resource.title}</span>
                    {downloading === resource.id ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                    ) : (
                      <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <p className="text-sm text-muted-foreground">{learn.noResources}</p>
        )}
      </div>

      {onBackToMission ? (
        <div className="relative z-30 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 phoneLandscape:hidden">
          <p className="text-sm">
            {missionCopy.reviewAt}{" "}
            {missionReturnRange ? (
              <bdi dir="ltr" className="font-semibold">
                {missionReturnRange}
              </bdi>
            ) : null}
          </p>
          <Button type="button" size="sm" variant="outline" onClick={onBackToMission}>
            {missionCopy.backToMission}
          </Button>
        </div>
      ) : null}

      {quiz && studentId && courseId ? (
        <div className="relative z-30 phoneLandscape:hidden">
          <LessonQuiz
            quiz={quiz}
            studentId={studentId}
            courseId={courseId}
            canSeekVideo={false}
            onReviewRequest={() => {
              videoSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
              videoSectionRef.current?.focus({ preventScroll: true });
            }}
          />
        </div>
      ) : null}

      {/* Desktop footer */}
      <div className="hidden flex-wrap items-center justify-between gap-3 border-t border-border pt-5 lg:flex">
        <Button variant="outline" size="lg" disabled={!hasPrev || completing} onClick={onPrev}>
          <PrevIcon className="me-1 h-4 w-4" />
          {learn.previous}
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={completed ? "secondary" : "outline"}
            size="lg"
            disabled={completing}
            onClick={onToggleComplete}
          >
            {completing ? (
              <Loader2 className="me-2 h-4 w-4 animate-spin" />
            ) : completed ? (
              <CheckCircle2 className="me-2 h-4 w-4 text-emerald-600" />
            ) : (
              <Circle className="me-2 h-4 w-4" />
            )}
            {completed ? learn.completed : learn.markComplete}
          </Button>
          <Button size="lg" disabled={!hasNext || completing} onClick={onNext}>
            {learn.next}
            <NextIcon className="ms-1 h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Mobile sticky nav bar */}
      <div className="fixed inset-x-0 bottom-0 z-[60] border-t border-border bg-background/95 px-3 pt-2.5 backdrop-blur supports-[backdrop-filter]:bg-background/85 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden phoneLandscape:h-12 phoneLandscape:px-2 phoneLandscape:py-1">
        <div className="mx-auto flex max-w-3xl items-stretch gap-2">
          {onOpenOutline && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-11 w-11 shrink-0"
              aria-label={learn.courseContent}
              onClick={onOpenOutline}
            >
              <ListVideo className="h-4 w-4" />
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-11 w-11 shrink-0"
            aria-label={learn.previousLesson}
            disabled={!hasPrev || completing}
            onClick={onPrev}
          >
            <PrevIcon className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant={completed ? "secondary" : "outline"}
            className="h-11 min-w-0 flex-1 gap-1.5 px-3 sm:px-4"
            disabled={completing}
            onClick={onToggleComplete}
          >
            {completing ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : completed ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <Circle className="h-4 w-4 shrink-0" />
            )}
            <span className="truncate text-xs sm:text-sm">{completed ? learn.done : learn.complete}</span>
          </Button>
          <Button
            type="button"
            className="h-11 min-w-0 flex-[1.4] flex-col gap-0 px-3 py-1.5 sm:px-4"
            disabled={!hasNext || completing}
            onClick={onNext}
          >
            <span className="inline-flex items-center text-sm font-semibold leading-none">
              {learn.next}
              <NextIcon className="ms-1 h-3.5 w-3.5" />
            </span>
            {position.nextTitle ? (
              <span className="mt-0.5 hidden max-w-full truncate text-[10px] font-normal opacity-80 sm:block">
                {position.nextTitle}
              </span>
            ) : null}
          </Button>
        </div>
      </div>
    </main>
  );
};

export default LessonViewer;
