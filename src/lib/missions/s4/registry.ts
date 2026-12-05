import section4Raw from "@/data/missions/section-4.bilingual.json";
import { parseSection4Mission, type Section4Mission } from "./schema";

export type ResolvedSection4Mission = Section4Mission & {
  kind: "section4";
};

let cached: ResolvedSection4Mission | null | undefined;
let loadError: string | null = null;

function load(): ResolvedSection4Mission | null {
  if (cached !== undefined) return cached;
  try {
    cached = { ...parseSection4Mission(section4Raw), kind: "section4" };
    loadError = null;
  } catch (error) {
    loadError = error instanceof Error ? error.message : String(error);
    console.error("[missions/s4] Failed to validate section-4.bilingual.json:", loadError);
    cached = null;
  }
  return cached;
}

export function getSection4Mission(): ResolvedSection4Mission | null {
  return load();
}

export function getSection4MissionValidationError(): string | null {
  load();
  return loadError;
}

/** DEV-only preview after Practice until instructor approval. */
export function shouldExposeSection4MissionPreview(): boolean {
  const mission = getSection4Mission();
  if (!mission) return false;
  if (mission.placement.publish) return true;
  return Boolean(import.meta.env.DEV);
}

export function getSection4MissionByLessonId(lessonId: string | null | undefined) {
  const mission = getSection4Mission();
  if (!mission || !lessonId) return null;
  if (lessonId === `mission:${mission.id}`) return mission;
  return null;
}
