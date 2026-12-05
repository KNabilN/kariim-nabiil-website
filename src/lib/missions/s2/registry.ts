import section2Raw from "@/data/missions/section-2.bilingual.json";
import { parseSection2Mission, type Section2Mission } from "./schema";

export type ResolvedSection2Mission = Section2Mission & {
  kind: "section2";
};

let cached: ResolvedSection2Mission | null | undefined;
let loadError: string | null = null;

function load(): ResolvedSection2Mission | null {
  if (cached !== undefined) return cached;
  try {
    cached = { ...parseSection2Mission(section2Raw), kind: "section2" };
    loadError = null;
  } catch (error) {
    loadError = error instanceof Error ? error.message : String(error);
    console.error("[missions/s2] Failed to validate section-2.bilingual.json:", loadError);
    cached = null;
  }
  return cached;
}

export function getSection2Mission(): ResolvedSection2Mission | null {
  return load();
}

export function getSection2MissionValidationError(): string | null {
  load();
  return loadError;
}

/** DEV-only preview after 2.7 until 2.8 is approved. */
export function shouldExposeSection2MissionPreview(): boolean {
  const mission = getSection2Mission();
  if (!mission) return false;
  if (mission.placement.publish) return true;
  return Boolean(import.meta.env.DEV);
}

export function getSection2MissionByLessonId(lessonId: string | null | undefined) {
  const mission = getSection2Mission();
  if (!mission || !lessonId) return null;
  if (lessonId === `mission:${mission.id}`) return mission;
  return null;
}
