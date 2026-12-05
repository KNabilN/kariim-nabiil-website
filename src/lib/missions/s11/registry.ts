import section11Raw from "@/data/missions/section-11.bilingual.json";
import { parseSection11Mission, type Section11Mission } from "./schema";

export type ResolvedSection11Mission = Section11Mission & {
  kind: "section11";
};

let cached: ResolvedSection11Mission | null | undefined;
let loadError: string | null = null;

function load(): ResolvedSection11Mission | null {
  if (cached !== undefined) return cached;
  try {
    cached = { ...parseSection11Mission(section11Raw), kind: "section11" };
    loadError = null;
  } catch (error) {
    loadError = error instanceof Error ? error.message : String(error);
    console.error("[missions/s11] Failed to validate section-11.bilingual.json:", loadError);
    cached = null;
  }
  return cached;
}

export function getSection11Mission(): ResolvedSection11Mission | null {
  return load();
}

export function getSection11MissionValidationError(): string | null {
  load();
  return loadError;
}

/** DEV-only preview after Memory until approval. */
export function shouldExposeSection11MissionPreview(): boolean {
  const mission = getSection11Mission();
  if (!mission) return false;
  if (mission.placement.publish) return true;
  return Boolean(import.meta.env.DEV);
}

export function getSection11MissionByLessonId(lessonId: string | null | undefined) {
  const mission = getSection11Mission();
  if (!mission || !lessonId) return null;
  if (lessonId === `mission:${mission.id}`) return mission;
  return null;
}
