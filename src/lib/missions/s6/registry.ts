import section6Raw from "@/data/missions/section-6.bilingual.json";
import { parseSection6Mission, type Section6Mission } from "./schema";

export type ResolvedSection6Mission = Section6Mission & {
  kind: "section6";
};

let cached: ResolvedSection6Mission | null | undefined;
let loadError: string | null = null;

function load(): ResolvedSection6Mission | null {
  if (cached !== undefined) return cached;
  try {
    cached = { ...parseSection6Mission(section6Raw), kind: "section6" };
    loadError = null;
  } catch (error) {
    loadError = error instanceof Error ? error.message : String(error);
    console.error("[missions/s6] Failed to validate section-6.bilingual.json:", loadError);
    cached = null;
  }
  return cached;
}

export function getSection6Mission(): ResolvedSection6Mission | null {
  return load();
}

export function getSection6MissionValidationError(): string | null {
  load();
  return loadError;
}

/** DEV-only preview after Push Notification Project until approval. */
export function shouldExposeSection6MissionPreview(): boolean {
  const mission = getSection6Mission();
  if (!mission) return false;
  if (mission.placement.publish) return true;
  return Boolean(import.meta.env.DEV);
}

export function getSection6MissionByLessonId(lessonId: string | null | undefined) {
  const mission = getSection6Mission();
  if (!mission || !lessonId) return null;
  if (lessonId === `mission:${mission.id}`) return mission;
  return null;
}
