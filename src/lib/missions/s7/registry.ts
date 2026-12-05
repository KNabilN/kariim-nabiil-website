import section7Raw from "@/data/missions/section-7.bilingual.json";
import { parseSection7Mission, type Section7Mission } from "./schema";

export type ResolvedSection7Mission = Section7Mission & {
  kind: "section7";
};

let cached: ResolvedSection7Mission | null | undefined;
let loadError: string | null = null;

function load(): ResolvedSection7Mission | null {
  if (cached !== undefined) return cached;
  try {
    cached = { ...parseSection7Mission(section7Raw), kind: "section7" };
    loadError = null;
  } catch (error) {
    loadError = error instanceof Error ? error.message : String(error);
    console.error("[missions/s7] Failed to validate section-7.bilingual.json:", loadError);
    cached = null;
  }
  return cached;
}

export function getSection7Mission(): ResolvedSection7Mission | null {
  return load();
}

export function getSection7MissionValidationError(): string | null {
  load();
  return loadError;
}

/** DEV-only preview after How Vector Database Works until approval. */
export function shouldExposeSection7MissionPreview(): boolean {
  const mission = getSection7Mission();
  if (!mission) return false;
  if (mission.placement.publish) return true;
  return Boolean(import.meta.env.DEV);
}

export function getSection7MissionByLessonId(lessonId: string | null | undefined) {
  const mission = getSection7Mission();
  if (!mission || !lessonId) return null;
  if (lessonId === `mission:${mission.id}`) return mission;
  return null;
}
