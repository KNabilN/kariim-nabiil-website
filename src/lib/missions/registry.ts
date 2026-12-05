import lecture1ArRaw from "@/data/missions/lecture-1.ar.json";
import lecture1EnRaw from "@/data/missions/lecture-1.en.json";
import { parseMissionPack, type MissionPack } from "./schema";
import { isMissionLessonId, missionLessonId, syntheticMissionTitle } from "./syntheticLesson";

export type ResolvedMission = MissionPack & {
  locale: "ar" | "en";
};

type PackEntry = {
  locale: "ar" | "en";
  pack: MissionPack | null;
  error: string | null;
};

function loadPack(raw: unknown, label: string, locale: "ar" | "en"): PackEntry {
  try {
    return { locale, pack: parseMissionPack(raw), error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[missions] Failed to validate ${label}:`, message);
    return { locale, pack: null, error: message };
  }
}

const packs: PackEntry[] = [
  loadPack(lecture1ArRaw, "lecture-1.ar.json", "ar"),
  loadPack(lecture1EnRaw, "lecture-1.en.json", "en"),
];

function packForLocale(locale: string | null | undefined): PackEntry | null {
  const wanted = locale === "en" ? "en" : "ar";
  const preferred = packs.find((p) => p.locale === wanted && p.pack);
  if (preferred) return preferred;
  return packs.find((p) => p.locale === "ar" && p.pack) ?? null;
}

function resolveEntry(locale: string | null | undefined): ResolvedMission | null {
  const entry = packForLocale(locale);
  if (!entry?.pack) return null;
  return { ...entry.pack, locale: entry.locale };
}

/** Match the synthetic curriculum lesson (1.6 المهمة / Mission). */
export function getMissionForLesson(
  chapterTitle: string | null | undefined,
  lessonTitle: string | null | undefined,
  locale: string | null | undefined = "ar",
): ResolvedMission | null {
  if (!chapterTitle?.trim() || !lessonTitle?.trim()) return null;

  const entry = packForLocale(locale);
  if (!entry?.pack) return null;

  const { placement } = entry.pack;
  if (placement.chapterTitle !== chapterTitle.trim()) return null;

  const title = lessonTitle.trim();
  const syntheticTitles = new Set([syntheticMissionTitle("ar"), syntheticMissionTitle("en"), entry.pack.title]);
  if (!syntheticTitles.has(title)) return null;

  return { ...entry.pack, locale: entry.locale };
}

export function getMissionByLessonId(
  lessonId: string | null | undefined,
  locale: string | null | undefined = "ar",
): ResolvedMission | null {
  if (!isMissionLessonId(lessonId)) return null;
  const resolved = resolveEntry(locale);
  if (!resolved) return null;
  if (lessonId !== missionLessonId(resolved.id)) return null;
  return resolved;
}

export function getMissionPack(locale: "ar" | "en"): MissionPack | null {
  return packForLocale(locale)?.pack ?? null;
}

export function getMissionValidationErrors(): string[] {
  return packs.map((p) => p.error).filter((e): e is string => Boolean(e));
}
