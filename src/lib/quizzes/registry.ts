import lecture1ArRaw from "@/data/quizzes/lecture-1.ar.json";
import lecture1EnRaw from "@/data/quizzes/lecture-1.en.json";
import section2ArRaw from "@/data/quizzes/section-2.ar.json";
import section2EnRaw from "@/data/quizzes/section-2.en.json";
import section3ArRaw from "@/data/quizzes/section-3.ar.json";
import section3EnRaw from "@/data/quizzes/section-3.en.json";
import section4ArRaw from "@/data/quizzes/section-4.ar.json";
import section4EnRaw from "@/data/quizzes/section-4.en.json";
import section6ArRaw from "@/data/quizzes/section-6.ar.json";
import section6EnRaw from "@/data/quizzes/section-6.en.json";
import section7ArRaw from "@/data/quizzes/section-7.ar.json";
import section7EnRaw from "@/data/quizzes/section-7.en.json";
import section8ArRaw from "@/data/quizzes/section-8.ar.json";
import section8EnRaw from "@/data/quizzes/section-8.en.json";
import section11ArRaw from "@/data/quizzes/section-11.ar.json";
import section11EnRaw from "@/data/quizzes/section-11.en.json";
import { parseQuizPack, type LessonQuiz, type QuizPack } from "./schema";

export type ResolvedLessonQuiz = LessonQuiz & {
  contentVersion: string;
  language: string;
  direction: "rtl" | "ltr";
};

type PackEntry = {
  locale: "ar" | "en";
  label: string;
  pack: QuizPack | null;
  error: string | null;
};

function loadPack(raw: unknown, label: string, locale: "ar" | "en"): PackEntry {
  try {
    return { locale, label, pack: parseQuizPack(raw), error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[quizzes] Failed to validate ${label}:`, message);
    return { locale, label, pack: null, error: message };
  }
}

const packs: PackEntry[] = [
  loadPack(lecture1ArRaw, "lecture-1.ar.json", "ar"),
  loadPack(lecture1EnRaw, "lecture-1.en.json", "en"),
  loadPack(section2ArRaw, "section-2.ar.json", "ar"),
  loadPack(section2EnRaw, "section-2.en.json", "en"),
  loadPack(section3ArRaw, "section-3.ar.json", "ar"),
  loadPack(section3EnRaw, "section-3.en.json", "en"),
  loadPack(section4ArRaw, "section-4.ar.json", "ar"),
  loadPack(section4EnRaw, "section-4.en.json", "en"),
  loadPack(section6ArRaw, "section-6.ar.json", "ar"),
  loadPack(section6EnRaw, "section-6.en.json", "en"),
  loadPack(section7ArRaw, "section-7.ar.json", "ar"),
  loadPack(section7EnRaw, "section-7.en.json", "en"),
  loadPack(section8ArRaw, "section-8.ar.json", "ar"),
  loadPack(section8EnRaw, "section-8.en.json", "en"),
  loadPack(section11ArRaw, "section-11.ar.json", "ar"),
  loadPack(section11EnRaw, "section-11.en.json", "en"),
];

function packsForLocale(locale: string | null | undefined): PackEntry[] {
  const wanted = locale === "en" ? "en" : "ar";
  const preferred = packs.filter((p) => p.locale === wanted && p.pack);
  if (preferred.length) return preferred;
  return packs.filter((p) => p.locale === "ar" && p.pack);
}

/**
 * Match quiz by exact chapter title + exact lesson title across all packs.
 * Never uses display numbers or list position (Section Introduction is duplicated across chapters).
 */
export function getQuizForLesson(
  chapterTitle: string | null | undefined,
  lessonTitle: string | null | undefined,
  locale: string | null | undefined = "ar",
): ResolvedLessonQuiz | null {
  if (!chapterTitle?.trim() || !lessonTitle?.trim()) return null;

  const matches: Array<{ lesson: LessonQuiz; pack: QuizPack }> = [];
  for (const entry of packsForLocale(locale)) {
    if (!entry.pack) continue;
    for (const lesson of entry.pack.lessons) {
      if (!lesson.enabled) continue;
      if (!lesson.sectionTitle?.trim()) continue;
      if (lesson.sectionTitle === chapterTitle.trim() && lesson.title === lessonTitle.trim()) {
        matches.push({ lesson, pack: entry.pack });
      }
    }
  }

  if (matches.length === 0) return null;

  if (matches.length > 1) {
    console.warn(
      `[quizzes] Ambiguous mapping for chapter="${chapterTitle}" lesson="${lessonTitle}" ` +
        `(${matches.map((m) => m.lesson.quizId).join(", ")}). Skipping quiz.`,
    );
    return null;
  }

  const { lesson, pack } = matches[0];
  return {
    ...lesson,
    contentVersion: pack.contentVersion,
    language: pack.language,
    direction: pack.direction,
  };
}

/** Test helpers */
export function getEnabledQuizIds(locale: "ar" | "en" = "ar"): string[] {
  const ids: string[] = [];
  for (const entry of packsForLocale(locale)) {
    if (!entry.pack) continue;
    for (const lesson of entry.pack.lessons) {
      if (lesson.enabled) ids.push(lesson.quizId);
    }
  }
  return ids;
}

export function getUnassignedQuizIds(locale: "ar" | "en" = "ar"): string[] {
  const ids: string[] = [];
  for (const entry of packsForLocale(locale)) {
    if (!entry.pack?.unassignedSources) continue;
    for (const src of entry.pack.unassignedSources) ids.push(src.quizId);
  }
  return ids;
}

export function getPackValidationErrors(): string[] {
  return packs.map((p) => p.error).filter((e): e is string => Boolean(e));
}

/** First pack for locale (Section 1) — kept for older tests. Prefer getPacks. */
export function getPack(locale: "ar" | "en"): QuizPack | null {
  return packsForLocale(locale)[0]?.pack ?? null;
}

export function getPacks(locale: "ar" | "en"): QuizPack[] {
  return packsForLocale(locale).map((p) => p.pack).filter((p): p is QuizPack => Boolean(p));
}

export function getPackByContentVersion(
  locale: "ar" | "en",
  contentVersion: string,
): QuizPack | null {
  return (
    packsForLocale(locale).find((p) => p.pack?.contentVersion === contentVersion)?.pack ?? null
  );
}
