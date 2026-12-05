import section3Raw from "@/data/missions/section-3.bilingual.json";
import { parseSection3Mission, type Section3Mission } from "./schema";

export type ResolvedSection3Mission = Section3Mission & {
  kind: "section3";
};

let cached: ResolvedSection3Mission | null | undefined;
let loadError: string | null = null;

function load(): ResolvedSection3Mission | null {
  if (cached !== undefined) return cached;
  try {
    cached = { ...parseSection3Mission(section3Raw), kind: "section3" };
    loadError = null;
  } catch (error) {
    loadError = error instanceof Error ? error.message : String(error);
    console.error("[missions/s3] Failed to validate section-3.bilingual.json:", loadError);
    cached = null;
  }
  return cached;
}

export function getSection3Mission(): ResolvedSection3Mission | null {
  return load();
}

export function getSection3MissionValidationError(): string | null {
  load();
  return loadError;
}

/** DEV-only preview after 3.4 until instructor approval. */
export function shouldExposeSection3MissionPreview(): boolean {
  const mission = getSection3Mission();
  if (!mission) return false;
  if (mission.placement.publish) return true;
  return Boolean(import.meta.env.DEV);
}

export function getSection3MissionByLessonId(lessonId: string | null | undefined) {
  const mission = getSection3Mission();
  if (!mission || !lessonId) return null;
  if (lessonId === `mission:${mission.id}`) return mission;
  return null;
}
