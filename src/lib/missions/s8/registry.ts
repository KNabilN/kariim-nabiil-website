import section8Raw from "@/data/missions/section-8.bilingual.json";
import { parseSection8Mission, type Section8Mission } from "./schema";

export type ResolvedSection8Mission = Section8Mission & {
  kind: "section8";
};

let cached: ResolvedSection8Mission | null | undefined;
let loadError: string | null = null;

function load(): ResolvedSection8Mission | null {
  if (cached !== undefined) return cached;
  try {
    cached = { ...parseSection8Mission(section8Raw), kind: "section8" };
    loadError = null;
  } catch (error) {
    loadError = error instanceof Error ? error.message : String(error);
    console.error("[missions/s8] Failed to validate section-8.bilingual.json:", loadError);
    cached = null;
  }
  return cached;
}

export function getSection8Mission(): ResolvedSection8Mission | null {
  return load();
}

export function getSection8MissionValidationError(): string | null {
  load();
  return loadError;
}

/** DEV-only preview after RAG Coding - Part 4 until approval. */
export function shouldExposeSection8MissionPreview(): boolean {
  const mission = getSection8Mission();
  if (!mission) return false;
  if (mission.placement.publish) return true;
  return Boolean(import.meta.env.DEV);
}

export function getSection8MissionByLessonId(lessonId: string | null | undefined) {
  const mission = getSection8Mission();
  if (!mission || !lessonId) return null;
  if (lessonId === `mission:${mission.id}`) return mission;
  return null;
}
