import { getMissionPack } from "./registry";
import { getSection2Mission, shouldExposeSection2MissionPreview } from "./s2/registry";
import { getSection3Mission, shouldExposeSection3MissionPreview } from "./s3/registry";
import { getSection4Mission, shouldExposeSection4MissionPreview } from "./s4/registry";
import { getSection6Mission, shouldExposeSection6MissionPreview } from "./s6/registry";
import { getSection7Mission, shouldExposeSection7MissionPreview } from "./s7/registry";
import { getSection8Mission, shouldExposeSection8MissionPreview } from "./s8/registry";
import { getSection11Mission, shouldExposeSection11MissionPreview } from "./s11/registry";

export const MISSION_LESSON_ID_PREFIX = "mission:";

export type SyntheticLesson = {
  id: string;
  chapter_id: string;
  title: string;
  description: string | null;
  video_url: string | null;
  order_index: number;
  is_published: boolean;
  kind: "mission";
};

export function isMissionLessonId(id: string | null | undefined): boolean {
  return Boolean(id?.startsWith(MISSION_LESSON_ID_PREFIX));
}

export function missionLessonId(missionId: string): string {
  return `${MISSION_LESSON_ID_PREFIX}${missionId}`;
}

export function syntheticMissionTitle(locale: string | null | undefined): string {
  return locale === "en" ? "Mission" : "المهمة";
}

type LessonLike = {
  id: string;
  chapter_id: string;
  title: string;
  description: string | null;
  video_url: string | null;
  order_index: number;
  is_published: boolean;
};

type ChapterLike = {
  id: string;
  title: string;
  order_index: number;
};

function injectOne<T extends LessonLike>(
  chapters: ChapterLike[],
  lessons: Array<T | SyntheticLesson>,
  params: {
    chapterTitle: string;
    afterLessonTitle: string;
    missionId: string;
    description: string | null;
    locale: string | null | undefined;
  },
): Array<T | SyntheticLesson> {
  const chapter = chapters.find((c) => c.title.trim() === params.chapterTitle.trim());
  if (!chapter) return lessons;

  const chapterLessons = lessons
    .filter((l) => l.chapter_id === chapter.id && !isMissionLessonId(l.id))
    .sort((a, b) => a.order_index - b.order_index);
  const afterLesson = chapterLessons.find((l) => l.title.trim() === params.afterLessonTitle.trim());
  if (!afterLesson) return lessons;

  const syntheticId = missionLessonId(params.missionId);
  if (lessons.some((l) => l.id === syntheticId)) return lessons;

  const synthetic: SyntheticLesson = {
    id: syntheticId,
    chapter_id: chapter.id,
    title: syntheticMissionTitle(params.locale),
    description: params.description,
    video_url: null,
    order_index: afterLesson.order_index + 0.5,
    is_published: true,
    kind: "mission",
  };

  return [...lessons, synthetic];
}

/**
 * Inject virtual mission lessons after configured video lessons.
 * Does not write to the database.
 */
export function injectSyntheticMissionLessons<T extends LessonLike>(
  chapters: ChapterLike[],
  lessons: T[],
  locale: string | null | undefined,
): Array<T | SyntheticLesson> {
  let next: Array<T | SyntheticLesson> = [...lessons];

  const s1 = getMissionPack(locale === "en" ? "en" : "ar");
  if (s1) {
    next = injectOne(chapters, next, {
      chapterTitle: s1.placement.chapterTitle,
      afterLessonTitle: s1.placement.afterLessonTitle,
      missionId: s1.id,
      description: s1.subtitle,
      locale,
    });
  }

  const s2 = getSection2Mission();
  if (s2 && shouldExposeSection2MissionPreview()) {
    // Draft preview after 2.7 until 2.8 transcript/approval; never publish when placement.publish=false in prod.
    const afterTitle = s2.placement.publish
      ? s2.placement.afterLesson.replace(/^\d+\.\d+\s+/, "").trim()
      : "AI Generated Code";
    next = injectOne(chapters, next, {
      chapterTitle: "Programming Basics",
      afterLessonTitle: afterTitle,
      missionId: s2.id,
      description: locale === "en" ? s2.title.en : s2.title.ar,
      locale,
    });
  }

  const s3 = getSection3Mission();
  if (s3 && shouldExposeSection3MissionPreview()) {
    next = injectOne(chapters, next, {
      chapterTitle: "Agentic System",
      afterLessonTitle: s3.placement.afterLesson.replace(/^\d+\.\d+\s+/, "").trim(),
      missionId: s3.id,
      description: locale === "en" ? s3.title.en : s3.title.ar,
      locale,
    });
  }

  const s4 = getSection4Mission();
  if (s4 && shouldExposeSection4MissionPreview()) {
    next = injectOne(chapters, next, {
      chapterTitle: "Agentic Design Patterns",
      afterLessonTitle: s4.placement.afterLesson.replace(/^\d+\.\d+\s+/, "").trim(),
      missionId: s4.id,
      description: locale === "en" ? s4.title.en : s4.title.ar,
      locale,
    });
  }

  const s6 = getSection6Mission();
  if (s6 && shouldExposeSection6MissionPreview()) {
    next = injectOne(chapters, next, {
      chapterTitle: "Agent Tools",
      afterLessonTitle: s6.placement.afterLesson.replace(/^\d+\.\d+\s+/, "").trim(),
      missionId: s6.id,
      description: locale === "en" ? s6.title.en : s6.title.ar,
      locale,
    });
  }

  const s7 = getSection7Mission();
  if (s7 && shouldExposeSection7MissionPreview()) {
    next = injectOne(chapters, next, {
      chapterTitle: "RAG",
      afterLessonTitle: s7.placement.afterLesson.replace(/^\d+\.\d+\s+/, "").trim(),
      missionId: s7.id,
      description: locale === "en" ? s7.title.en : s7.title.ar,
      locale,
    });
  }

  const s8 = getSection8Mission();
  if (s8 && shouldExposeSection8MissionPreview()) {
    next = injectOne(chapters, next, {
      chapterTitle: "RAG in Code",
      afterLessonTitle: s8.placement.afterLesson.replace(/^\d+\.\d+\s+/, "").trim(),
      missionId: s8.id,
      description: locale === "en" ? s8.title.en : s8.title.ar,
      locale,
    });
  }

  const s11 = getSection11Mission();
  if (s11 && shouldExposeSection11MissionPreview()) {
    next = injectOne(chapters, next, {
      chapterTitle: "CrewAI",
      afterLessonTitle: s11.placement.afterLesson.replace(/^\d+\.\d+\s+/, "").trim(),
      missionId: s11.id,
      description: locale === "en" ? s11.title.en : s11.title.ar,
      locale,
    });
  }

  return next;
}
