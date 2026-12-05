import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Award, BookOpen, ListVideo, Loader2, LogOut, User } from "lucide-react";
import DeviceGate from "@/components/course/DeviceGate";
import ChapterSidebar from "@/components/course/ChapterSidebar";
import LessonViewer from "@/components/course/LessonViewer";
import CertificateActions from "@/components/course/CertificateActions";
import { type CertificateView } from "@/components/course/CompletionCertificate";
import CourseFeedbackDialog, { type FeedbackStage } from "@/components/course/CourseFeedbackDialog";
import AskQuestionSheet, { type QuestionScope } from "@/components/course/AskQuestionSheet";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { supabase } from "@/integrations/supabase/client";
import {
  clearStudentSession,
  makeCertificateCode,
  writeStudentSession,
  type StudentSession,
} from "@/lib/studentSession";
import { getQuizForLesson } from "@/lib/quizzes/registry";
import { getMissionByLessonId, getMissionForLesson } from "@/lib/missions/registry";
import { getSection2MissionByLessonId } from "@/lib/missions/s2/registry";
import { getSection3MissionByLessonId } from "@/lib/missions/s3/registry";
import { getSection4MissionByLessonId } from "@/lib/missions/s4/registry";
import { getSection6MissionByLessonId } from "@/lib/missions/s6/registry";
import { getSection7MissionByLessonId } from "@/lib/missions/s7/registry";
import { getSection8MissionByLessonId } from "@/lib/missions/s8/registry";
import { getSection11MissionByLessonId } from "@/lib/missions/s11/registry";
import {
  loadMissionLessonCompletions,
  setMissionLessonComplete,
} from "@/lib/missions/localCompletion";
import { injectSyntheticMissionLessons, isMissionLessonId } from "@/lib/missions/syntheticLesson";
import MissionLessonView from "@/components/course/mission/MissionLessonView";
import { useLanguage } from "@/i18n/LanguageProvider";

function feedbackDismissKey(courseId: string, stage: FeedbackStage) {
  return `course_feedback_dismissed_${courseId}_${stage}`;
}

interface Chapter {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_published: boolean;
}

interface Lesson {
  id: string;
  chapter_id: string;
  title: string;
  description: string | null;
  video_url: string | null;
  order_index: number;
  is_published: boolean;
}

interface CourseAccess {
  course_id: string;
  course_title: string;
}

const CourseLearn = () => {
  const { courseId, lessonId } = useParams<{ courseId?: string; lessonId?: string }>();
  const navigate = useNavigate();
  const { locale, setLocale, t, dir } = useLanguage();
  const learn = t.course.learn;
  const [student, setStudent] = useState<StudentSession | null>(null);
  const [courses, setCourses] = useState<CourseAccess[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [dbLessons, setDbLessons] = useState<Lesson[]>([]);
  const [completedLessonIds, setCompletedLessonIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadRetryToken, setLoadRetryToken] = useState(0);
  const [completing, setCompleting] = useState(false);
  const [certificate, setCertificate] = useState<CertificateView | null>(null);
  const [showCertificate, setShowCertificate] = useState(false);
  const [curriculumOpen, setCurriculumOpen] = useState(false);
  const [submittedFeedbackStages, setSubmittedFeedbackStages] = useState<Set<FeedbackStage>>(new Set());
  const [feedbackPrompt, setFeedbackPrompt] = useState<FeedbackStage | null>(null);
  const [pendingCertificate, setPendingCertificate] = useState<CertificateView | null>(null);
  const [askQuestionOpen, setAskQuestionOpen] = useState(false);
  const [askQuestionScope, setAskQuestionScope] = useState<QuestionScope>("lesson");
  const [missionReturn, setMissionReturn] = useState<{
    missionLessonId: string;
    range: string;
  } | null>(null);
  const [missionReturnFocus, setMissionReturnFocus] = useState(false);

  const handleAccess = useCallback((session: StudentSession) => {
    setStudent(session);
  }, []);

  useEffect(() => {
    if (!missionReturnFocus) return;
    const timer = window.setTimeout(() => setMissionReturnFocus(false), 800);
    return () => window.clearTimeout(timer);
  }, [missionReturnFocus, lessonId]);

  const selectLesson = useCallback(
    (id: string, options?: { replace?: boolean }) => {
      if (!courseId) return;
      navigate(`/course/learn/${courseId}/${id}`, { replace: options?.replace });
    },
    [courseId, navigate],
  );

  useEffect(() => {
    if (!student) return;
    let isCurrent = true;
    const fetchCourses = async () => {
      setLoading(true);
      setLoadError(null);
      const { data: access, error: accessError } = await supabase
        .from("course_student_access")
        .select("course_id")
        .eq("student_id", student.id);

      if (!isCurrent) return;
      if (accessError) {
        setCourses([]);
        setLoadError(accessError.message || learn.loadError);
        setLoading(false);
        return;
      }

      const courseIds = access?.map((a) => a.course_id) || [];
      if (courseIds.length === 0) {
        setCourses([]);
        setLoading(false);
        return;
      }

      const { data: coursesData, error: coursesError } = await supabase
        .from("paid_courses")
        .select("id, title")
        .in("id", courseIds);

      if (!isCurrent) return;
      if (coursesError) {
        setCourses([]);
        setLoadError(coursesError.message || learn.loadError);
        setLoading(false);
        return;
      }

      const mapped = (coursesData || []).map((c) => ({
        course_id: c.id,
        course_title: c.title,
      }));
      setCourses(mapped);

      if (!courseId && mapped.length === 1) {
        navigate(`/course/learn/${mapped[0].course_id}`, { replace: true });
      }
      setLoading(false);
    };
    void fetchCourses();
    return () => {
      isCurrent = false;
    };
  }, [student, courseId, navigate, loadRetryToken, learn.loadError]);

  useEffect(() => {
    if (!student || !courseId || courses.length === 0) return;
    let isCurrent = true;
    if (!courses.some((course) => course.course_id === courseId)) {
      setChapters([]);
      setDbLessons([]);
      setCompletedLessonIds(new Set());
      setLoadError(null);
      setLoading(false);
      return;
    }

    const fetchChapters = async () => {
      setLoading(true);
      setLoadError(null);
      const { data, error } = await supabase
        .from("course_chapters")
        .select("id, title, description, order_index, is_published")
        .eq("is_published", true)
        .eq("course_id", courseId)
        .order("order_index");
      if (!isCurrent) return;
      if (error) {
        setChapters([]);
        setDbLessons([]);
        setLoadError(error.message || learn.loadError);
        setLoading(false);
        return;
      }

      const chaps = (data || []) as Chapter[];
      setChapters(chaps);
      if (chaps.length === 0) {
        setDbLessons([]);
        setLoading(false);
        return;
      }

      const { data: lessonData, error: lessonError } = await supabase
        .from("course_lessons")
        .select("id, chapter_id, title, description, video_url, order_index, is_published")
        .in(
          "chapter_id",
          chaps.map((chapter) => chapter.id),
        )
        .eq("is_published", true)
        .order("order_index");
      if (!isCurrent) return;
      if (lessonError) {
        setDbLessons([]);
        setLoadError(lessonError.message || learn.loadError);
        setLoading(false);
        return;
      }
      const courseLessons = (lessonData || []) as Lesson[];
      setDbLessons(courseLessons);

      const { data: progress, error: progressError } = await supabase
        .from("lesson_progress")
        .select("lesson_id")
        .eq("student_id", student.id)
        .eq("course_id", courseId);
      if (!isCurrent) return;
      if (progressError) {
        setLoadError(progressError.message || learn.loadError);
        setLoading(false);
        return;
      }
      const done = new Set((progress || []).map((row) => row.lesson_id));
      for (const id of loadMissionLessonCompletions(courseId, student.id)) done.add(id);
      setCompletedLessonIds(done);

      const { data: feedbackRows, error: feedbackError } = await supabase
        .from("course_feedback")
        .select("stage")
        .eq("student_id", student.id)
        .eq("course_id", courseId);
      if (!isCurrent) return;
      if (feedbackError) {
        // Feedback is non-blocking — continue without stages rather than failing the whole course load.
        console.warn("[course] feedback load failed", feedbackError);
      } else {
        setSubmittedFeedbackStages(
          new Set(
            (feedbackRows || [])
              .map((row) => row.stage)
              .filter((stage): stage is FeedbackStage => stage === "mid" || stage === "end"),
          ),
        );
      }

      setLoading(false);
    };
    void fetchChapters();
    return () => {
      isCurrent = false;
    };
  }, [student, courseId, courses, loadRetryToken, learn.loadError]);

  const lessons = useMemo(
    () => injectSyntheticMissionLessons(chapters, dbLessons, locale),
    [chapters, dbLessons, locale],
  );

  const orderedLessons = useMemo(() => {
    const chapterOrder = new Map(chapters.map((chapter, index) => [chapter.id, index]));
    return [...lessons].sort((a, b) => {
      const chapterDiff = (chapterOrder.get(a.chapter_id) ?? 0) - (chapterOrder.get(b.chapter_id) ?? 0);
      if (chapterDiff !== 0) return chapterDiff;
      return a.order_index - b.order_index;
    });
  }, [chapters, lessons]);

  // Resolve / restore active lesson from URL
  useEffect(() => {
    if (!courseId || orderedLessons.length === 0) return;

    if (lessonId && orderedLessons.some((lesson) => lesson.id === lessonId)) {
      return;
    }

    const firstIncomplete = orderedLessons.find((lesson) => !completedLessonIds.has(lesson.id));
    const fallbackId = firstIncomplete?.id || orderedLessons[0]?.id;
    if (fallbackId) {
      selectLesson(fallbackId, { replace: true });
    }
  }, [courseId, lessonId, orderedLessons, completedLessonIds, selectLesson]);

  useEffect(() => {
    if (!lessonId) return;
    window.scrollTo({ top: 0 });
  }, [lessonId]);

  const issueCertificateIfDone = async (doneIds: Set<string>) => {
    if (!student || !courseId) return null;
    if (orderedLessons.length === 0) return null;
    // Mission lessons are localStorage-only: require all video lessons, and only count
    // mission lessons that the student has already marked complete on this device.
    const requiredLessons = orderedLessons.filter(
      (lesson) => !isMissionLessonId(lesson.id) || doneIds.has(lesson.id),
    );
    if (requiredLessons.length === 0) return null;
    if (!requiredLessons.every((lesson) => doneIds.has(lesson.id))) return null;

    const courseTitle = courses.find((c) => c.course_id === courseId)?.course_title || learn.course;

    // Always use the latest saved profile name from DB (not a stale session value).
    const { data: profile } = await supabase
      .from("course_students")
      .select("full_name, email")
      .eq("id", student.id)
      .maybeSingle();

    const studentName = (profile?.full_name || student.fullName || profile?.email || student.email).trim();
    if (profile?.full_name && profile.full_name !== student.fullName) {
      const synced = { ...student, fullName: profile.full_name };
      writeStudentSession(synced);
      setStudent(synced);
    }

    const { data: existing } = await supabase
      .from("course_certificates")
      .select("id, student_name, course_title, certificate_code, issued_at")
      .eq("student_id", student.id)
      .eq("course_id", courseId)
      .maybeSingle();

    if (existing) {
      if (existing.student_name !== studentName) {
        await supabase.from("course_certificates").update({ student_name: studentName }).eq("id", existing.id);
      }
      return {
        studentName,
        courseTitle: existing.course_title,
        certificateCode: existing.certificate_code,
        issuedAt: existing.issued_at,
      } satisfies CertificateView;
    }

    const payload = {
      student_id: student.id,
      course_id: courseId,
      student_name: studentName,
      course_title: courseTitle,
      certificate_code: makeCertificateCode(),
    };

    const { data, error } = await supabase
      .from("course_certificates")
      .insert(payload)
      .select("student_name, course_title, certificate_code, issued_at")
      .single();
    if (error || !data) {
      toast({ title: learn.certificateIssueFailed, description: error?.message, variant: "destructive" });
      return null;
    }

    return {
      studentName: data.student_name,
      courseTitle: data.course_title,
      certificateCode: data.certificate_code,
      issuedAt: data.issued_at,
    } satisfies CertificateView;
  };

  const shouldAskFeedback = (stage: FeedbackStage) => {
    if (!courseId) return false;
    if (submittedFeedbackStages.has(stage)) return false;
    try {
      if (sessionStorage.getItem(feedbackDismissKey(courseId, stage))) return false;
    } catch {
      // ignore
    }
    return true;
  };

  const afterProgressChange = async (nextDone: Set<string>, options?: { previousDoneCount?: number }) => {
    const videoLessons = orderedLessons.filter((lesson) => !isMissionLessonId(lesson.id));
    const total = videoLessons.length || orderedLessons.length;
    const doneCount = videoLessons.filter((lesson) => nextDone.has(lesson.id)).length;
    const previousDoneCount = options?.previousDoneCount ?? doneCount;
    const crossedMidpoint = total > 0 && doneCount / total >= 0.5 && previousDoneCount / total < 0.5;
    const required = orderedLessons.filter(
      (lesson) => !isMissionLessonId(lesson.id) || nextDone.has(lesson.id),
    );
    const courseComplete =
      required.length > 0 && required.every((lesson) => nextDone.has(lesson.id));

    if (crossedMidpoint && shouldAskFeedback("mid")) {
      setFeedbackPrompt("mid");
    }

    if (!courseComplete) return;

    const cert = await issueCertificateIfDone(nextDone);
    if (shouldAskFeedback("end")) {
      setPendingCertificate(cert);
      setFeedbackPrompt("end");
      return;
    }

    if (cert) {
      setCertificate(cert);
      setShowCertificate(true);
      toast({ title: learn.congratulations, description: learn.courseCompleted });
    }
  };

  const toggleComplete = async () => {
    if (!student || !courseId || !lessonId) return;
    setCompleting(true);

    const alreadyDone = completedLessonIds.has(lessonId);
    const previousDoneCount = orderedLessons
      .filter((lesson) => !isMissionLessonId(lesson.id))
      .filter((lesson) => completedLessonIds.has(lesson.id)).length;

    if (isMissionLessonId(lessonId)) {
      setMissionLessonComplete(courseId, student.id, lessonId, !alreadyDone);
      const nextDone = new Set(completedLessonIds);
      if (alreadyDone) nextDone.delete(lessonId);
      else nextDone.add(lessonId);
      setCompletedLessonIds(nextDone);
      setCompleting(false);
      if (!alreadyDone) await afterProgressChange(nextDone, { previousDoneCount });
      return;
    }

    if (alreadyDone) {
      const { error } = await supabase
        .from("lesson_progress")
        .delete()
        .eq("student_id", student.id)
        .eq("course_id", courseId)
        .eq("lesson_id", lessonId);
      if (error) {
        toast({ title: learn.progressUpdateFailed, description: error.message, variant: "destructive" });
        setCompleting(false);
        return;
      }
      const nextDone = new Set(completedLessonIds);
      nextDone.delete(lessonId);
      setCompletedLessonIds(nextDone);
      setCompleting(false);
      return;
    }

    const { error } = await supabase.from("lesson_progress").insert({
      student_id: student.id,
      course_id: courseId,
      lesson_id: lessonId,
    });
    if (error && !/duplicate|unique/i.test(error.message)) {
      toast({ title: learn.progressSaveFailed, description: error.message, variant: "destructive" });
      setCompleting(false);
      return;
    }

    const nextDone = new Set(completedLessonIds).add(lessonId);
    setCompletedLessonIds(nextDone);
    setCompleting(false);
    await afterProgressChange(nextDone, { previousDoneCount });
  };

  const markLessonComplete = async (targetLessonId: string) => {
    if (!student || !courseId) return;
    if (completedLessonIds.has(targetLessonId)) return;

    const previousDoneCount = orderedLessons
      .filter((lesson) => !isMissionLessonId(lesson.id))
      .filter((lesson) => completedLessonIds.has(lesson.id)).length;
    const { error } = await supabase.from("lesson_progress").insert({
      student_id: student.id,
      course_id: courseId,
      lesson_id: targetLessonId,
    });
    if (error && !/duplicate|unique/i.test(error.message)) {
      toast({ title: learn.progressSaveFailed, description: error.message, variant: "destructive" });
      return;
    }

    const nextDone = new Set(completedLessonIds).add(targetLessonId);
    setCompletedLessonIds(nextDone);
    await afterProgressChange(nextDone, { previousDoneCount });
  };

  const goPrev = () => {
    if (!lessonId) return;
    const currentIndex = orderedLessons.findIndex((lesson) => lesson.id === lessonId);
    const prevLesson = currentIndex > 0 ? orderedLessons[currentIndex - 1] : undefined;
    if (prevLesson) selectLesson(prevLesson.id);
  };

  const goNext = () => {
    if (!lessonId) return;
    const currentIndex = orderedLessons.findIndex((lesson) => lesson.id === lessonId);
    const nextLesson = currentIndex >= 0 ? orderedLessons[currentIndex + 1] : undefined;
    if (!nextLesson) return;

    const leavingIncomplete = !completedLessonIds.has(lessonId);
    selectLesson(nextLesson.id);

    if (leavingIncomplete) {
      const leftLessonId = lessonId;
      toast({
        title: learn.skippedIncomplete,
        description: learn.skippedIncompleteBody,
        action: (
          <ToastAction altText={learn.markPreviousComplete} onClick={() => void markLessonComplete(leftLessonId)}>
            {learn.markComplete}
          </ToastAction>
        ),
      });
    }
  };

  const revealCertificateIfReady = (cert: CertificateView | null) => {
    if (!cert) return;
    setCertificate(cert);
    setShowCertificate(true);
    setPendingCertificate(null);
    toast({ title: learn.congratulations, description: learn.courseCompleted });
  };

  const handleFeedbackClose = () => {
    if (feedbackPrompt && courseId) {
      try {
        sessionStorage.setItem(feedbackDismissKey(courseId, feedbackPrompt), "1");
      } catch {
        // ignore
      }
    }
    const stage = feedbackPrompt;
    setFeedbackPrompt(null);
    if (stage === "end") revealCertificateIfReady(pendingCertificate);
  };

  const handleFeedbackSubmitted = (stage: FeedbackStage) => {
    setSubmittedFeedbackStages((current) => new Set(current).add(stage));
    setFeedbackPrompt(null);
    if (stage === "end") revealCertificateIfReady(pendingCertificate);
  };

  if (!student) {
    return <DeviceGate onAccess={handleAccess} />;
  }

  const activeLesson = lessons.find((lesson) => lesson.id === lessonId);
  const chaptersWithLessons = chapters.map((chapter) => ({
    ...chapter,
    lessons: lessons.filter((lesson) => lesson.chapter_id === chapter.id),
  }));
  const currentCourse = courses.find((c) => c.course_id === courseId);
  const hasCourseAccess = !courseId || courses.some((course) => course.course_id === courseId);
  const activeIndex = orderedLessons.findIndex((lesson) => lesson.id === lessonId);
  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex >= 0 && activeIndex < orderedLessons.length - 1;
  const activeChapter = activeLesson ? chapters.find((chapter) => chapter.id === activeLesson.chapter_id) : undefined;
  const activeChapterIndex = activeChapter ? chapters.findIndex((chapter) => chapter.id === activeChapter.id) : -1;
  const chapterLabel =
    activeChapter && activeChapterIndex >= 0
      ? learn.chapterLabel
          .replace("{number}", String(activeChapterIndex + 1))
          .replace("{title}", activeChapter.title)
      : "";
  const BackIcon = dir === "rtl" ? ArrowRight : ArrowLeft;

  if (!courseId && courses.length > 0) {
    return (
      <div className="min-h-screen bg-background">
        <nav className="border-b border-border/50 px-6 py-4">
          <div className="container mx-auto flex items-center justify-between">
            <Link to="/" className="flex min-h-10 items-center gap-2 px-2 text-muted-foreground transition-colors hover:text-foreground">
              <BackIcon className="h-4 w-4" />
              {learn.back}
            </Link>
            <Button asChild variant="outline" size="sm">
              <Link to="/course/profile">
                <User className="me-1 h-4 w-4" />
                {learn.profile}
              </Link>
            </Button>
          </div>
        </nav>
        <div className="container mx-auto max-w-2xl px-6 py-16">
          <h1 className="mb-2 text-3xl font-bold">{learn.yourCourses}</h1>
          <p className="mb-8 text-muted-foreground">{learn.selectCourse}</p>
          <div className="grid gap-4">
            {courses.map((c) => (
              <Button
                variant="ghost"
                key={c.course_id}
                onClick={() => navigate(`/course/learn/${c.course_id}`)}
                className="glass h-auto justify-start gap-4 rounded-xl p-6 text-start"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                  <BookOpen className="h-6 w-6 text-primary" />
                </div>
                <span className="min-w-0 whitespace-normal text-lg font-semibold">{c.course_title}</span>
              </Button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const totalLessonCount = lessons.length;
  const completedCount = [...completedLessonIds].filter((id) => lessons.some((lesson) => lesson.id === id)).length;
  const nextLessonTitle = hasNext ? orderedLessons[activeIndex + 1]?.title : null;
  const activeQuiz =
    activeLesson && !isMissionLessonId(activeLesson.id)
      ? getQuizForLesson(activeChapter?.title, activeLesson.title, locale)
      : null;
  const activeMission = activeLesson
    ? getSection11MissionByLessonId(activeLesson.id) ??
      getSection8MissionByLessonId(activeLesson.id) ??
      getSection7MissionByLessonId(activeLesson.id) ??
      getSection6MissionByLessonId(activeLesson.id) ??
      getSection4MissionByLessonId(activeLesson.id) ??
      getSection3MissionByLessonId(activeLesson.id) ??
      getSection2MissionByLessonId(activeLesson.id) ??
      getMissionByLessonId(activeLesson.id, locale) ??
      getMissionForLesson(activeChapter?.title, activeLesson.title, locale)
    : null;
  const isMissionLesson = Boolean(activeLesson && isMissionLessonId(activeLesson.id) && activeMission);

  return (
    <div className="min-h-screen bg-background" style={{ ["--nav-h" as string]: "3rem" }}>
      <nav className="sticky top-0 z-30 h-12 border-b border-border/50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85 phoneLandscape:z-[70]">
        <div className="container mx-auto flex h-full items-center gap-2 px-4 sm:px-6">
          <Link
            to={courses.length > 1 ? "/course/learn" : "/"}
            className="flex min-h-10 shrink-0 items-center gap-1.5 px-2 text-muted-foreground transition-colors hover:text-foreground"
            aria-label={courses.length > 1 ? learn.myCourses : learn.back}
          >
            <BackIcon className="h-4 w-4" />
            <span className="hidden text-sm sm:inline">{courses.length > 1 ? learn.myCourses : learn.back}</span>
          </Link>
          <div className="flex min-w-0 flex-1 items-center justify-center gap-2 px-1 text-primary">
            <BookOpen className="hidden h-4 w-4 shrink-0 sm:block" />
            <span className="truncate text-sm font-semibold">{currentCourse?.course_title || learn.course}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-10 shrink-0 px-3.5 text-xs font-semibold"
            onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
            aria-label={locale === "ar" ? learn.switchToEnglish : learn.switchToArabic}
          >
            {locale === "ar" ? "EN" : "ع"}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-10 w-10 shrink-0" aria-label={learn.accountMenu}>
                <User className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem asChild>
                <Link to="/course/profile">
                  <User className="me-2 h-4 w-4" />
                  {learn.profile}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  clearStudentSession();
                  setStudent(null);
                }}
              >
                <LogOut className="me-2 h-4 w-4" />
                {learn.signOut}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </nav>

      {loading ? (
        <div className="flex items-center justify-center py-32">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : loadError ? (
        <div className="space-y-4 py-32 text-center text-muted-foreground" dir={dir}>
          <BookOpen className="mx-auto mb-4 h-12 w-12 opacity-50" />
          <p className="font-medium text-foreground">{learn.loadError}</p>
          <p className="mx-auto max-w-md text-sm break-words">{loadError}</p>
          <Button type="button" onClick={() => setLoadRetryToken((n) => n + 1)}>
            {learn.retry}
          </Button>
        </div>
      ) : (!courseId && courses.length === 0) || !hasCourseAccess ? (
        <div className="py-32 text-center text-muted-foreground">
          <BookOpen className="mx-auto mb-4 h-12 w-12 opacity-50" />
          <p>{learn.noCourseAccess}</p>
        </div>
      ) : chapters.length === 0 ? (
        <div className="py-32 text-center text-muted-foreground">
          <BookOpen className="mx-auto mb-4 h-12 w-12 opacity-50" />
          <p>{learn.noChapters}</p>
        </div>
      ) : lessons.length === 0 ? (
        <div className="py-32 text-center text-muted-foreground">
          <BookOpen className="mx-auto mb-4 h-12 w-12 opacity-50" />
          <p>{learn.noLessons}</p>
        </div>
      ) : (
        <div className="container mx-auto px-4 py-3 sm:px-6 lg:flex lg:gap-8 lg:py-8 phoneLandscape:px-0 phoneLandscape:py-0">
          {/* Mobile: compact progress chip that opens outline */}
          <div className="mb-3 lg:hidden phoneLandscape:hidden">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 w-full justify-between gap-3 rounded-lg px-3"
              onClick={() => setCurriculumOpen(true)}
            >
              <span className="inline-flex items-center gap-2 text-sm font-semibold">
                <ListVideo className="h-3.5 w-3.5 text-primary" />
                {learn.courseContent}
              </span>
              <span className="text-xs font-semibold text-primary">
                {completedCount}/{totalLessonCount}
              </span>
            </Button>
          </div>

          {/* Desktop sidebar */}
          <div className="hidden lg:block">
            <ChapterSidebar
              chapters={chaptersWithLessons}
              activeLessonId={lessonId || null}
              completedLessonIds={completedLessonIds}
              onSelect={selectLesson}
            />
          </div>

          {activeLesson && isMissionLesson && activeMission && student?.id && courseId ? (
            <MissionLessonView
              mission={activeMission}
              studentId={student.id}
              courseId={courseId}
              title={activeLesson.title}
              completed={completedLessonIds.has(activeLesson.id)}
              hasPrev={hasPrev}
              hasNext={hasNext}
              completing={completing}
              position={{
                index: activeIndex + 1,
                total: orderedLessons.length,
                chapterLabel,
                nextTitle: nextLessonTitle,
              }}
              returnFocus={missionReturnFocus && missionReturn?.missionLessonId === activeLesson.id}
              onPrev={goPrev}
              onNext={goNext}
              onToggleComplete={() => void toggleComplete()}
              onOpenOutline={() => setCurriculumOpen(true)}
              onReviewRequest={(payload) => {
                if (!activeChapter) return;
                const target = orderedLessons.find(
                  (lesson) =>
                    lesson.chapter_id === activeChapter.id &&
                    lesson.title.trim() === payload.lessonTitle.trim() &&
                    !isMissionLessonId(lesson.id),
                );
                if (!target) {
                  toast({
                    title: learn.lessonNotFound,
                    description: payload.lessonTitle,
                    variant: "destructive",
                  });
                  return;
                }
                setMissionReturn({
                  missionLessonId: activeLesson.id,
                  range: payload.displayRange,
                });
                setMissionReturnFocus(false);
                selectLesson(target.id);
              }}
            />
          ) : null}

          {activeLesson && !isMissionLesson ? (
            <LessonViewer
              lessonId={activeLesson.id}
              title={activeLesson.title}
              description={activeLesson.description}
              videoUrl={activeLesson.video_url}
              completed={completedLessonIds.has(activeLesson.id)}
              hasPrev={hasPrev}
              hasNext={hasNext}
              completing={completing}
              position={{
                index: activeIndex + 1,
                total: orderedLessons.length,
                chapterLabel,
                nextTitle: nextLessonTitle,
              }}
              onPrev={goPrev}
              onNext={goNext}
              onToggleComplete={() => void toggleComplete()}
              onOpenOutline={() => setCurriculumOpen(true)}
              isLastLesson={!hasNext}
              onAskQuestion={() => {
                setAskQuestionScope("lesson");
                setAskQuestionOpen(true);
              }}
              onAskGeneralQuestion={() => {
                setAskQuestionScope("general");
                setAskQuestionOpen(true);
              }}
              quiz={activeQuiz}
              studentId={student?.id}
              courseId={courseId}
              missionReturnRange={
                missionReturn && missionReturn.missionLessonId !== activeLesson.id
                  ? missionReturn.range
                  : null
              }
              onBackToMission={
                missionReturn && missionReturn.missionLessonId !== activeLesson.id
                  ? () => {
                      const targetId = missionReturn.missionLessonId;
                      setMissionReturn(null);
                      setMissionReturnFocus(true);
                      selectLesson(targetId);
                    }
                  : undefined
              }
            />
          ) : null}

          <Sheet open={curriculumOpen} onOpenChange={setCurriculumOpen}>
            <SheetContent
              side="bottom"
              className="flex h-[85dvh] flex-col gap-0 p-0 pb-[env(safe-area-inset-bottom)] sm:max-w-none"
            >
              <SheetHeader className="border-b border-border px-4 py-3 text-start">
                <SheetTitle>{learn.courseContent}</SheetTitle>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-hidden p-3">
                <ChapterSidebar
                  fillHeight
                  chapters={chaptersWithLessons}
                  activeLessonId={lessonId || null}
                  completedLessonIds={completedLessonIds}
                  onSelect={(id) => {
                    selectLesson(id);
                    setCurriculumOpen(false);
                  }}
                />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      )}

      <Dialog open={showCertificate} onOpenChange={setShowCertificate}>
        <DialogContent className="max-h-[95dvh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Award className="h-5 w-5 text-primary" />
              {learn.yourCertificate}
            </DialogTitle>
          </DialogHeader>
          {certificate && <CertificateActions certificate={certificate} showProfileLink />}
        </DialogContent>
      </Dialog>

      {student && courseId && feedbackPrompt && (
        <CourseFeedbackDialog
          open={Boolean(feedbackPrompt)}
          stage={feedbackPrompt}
          studentId={student.id}
          studentName={student.fullName.trim() || student.email}
          studentEmail={student.email}
          courseId={courseId}
          courseTitle={currentCourse?.course_title || learn.course}
          onClose={handleFeedbackClose}
          onSubmitted={handleFeedbackSubmitted}
        />
      )}

      {student && courseId && activeLesson && !isMissionLessonId(activeLesson.id) && (
        <AskQuestionSheet
          open={askQuestionOpen}
          onOpenChange={setAskQuestionOpen}
          defaultScope={askQuestionScope}
          studentId={student.id}
          studentName={student.fullName.trim() || student.email}
          studentEmail={student.email}
          courseId={courseId}
          courseTitle={currentCourse?.course_title || learn.course}
          lessonId={activeLesson.id}
          lessonTitle={activeLesson.title}
        />
      )}
    </div>
  );
};

export default CourseLearn;
