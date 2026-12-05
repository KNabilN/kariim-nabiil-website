import { isMissionLessonId } from "./syntheticLesson";

function key(courseId: string, studentId: string) {
  return `mission-lesson-complete:${courseId}:${studentId}`;
}

export function loadMissionLessonCompletions(courseId: string, studentId: string): Set<string> {
  try {
    if (typeof window === "undefined") return new Set();
    const raw = window.localStorage.getItem(key(courseId, studentId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === "string" && isMissionLessonId(id)));
  } catch {
    return new Set();
  }
}

export function saveMissionLessonCompletions(courseId: string, studentId: string, ids: Set<string>) {
  try {
    if (typeof window === "undefined") return;
    const filtered = [...ids].filter(isMissionLessonId);
    window.localStorage.setItem(key(courseId, studentId), JSON.stringify(filtered));
  } catch {
    // ignore quota / private mode
  }
}

export function setMissionLessonComplete(
  courseId: string,
  studentId: string,
  lessonId: string,
  complete: boolean,
): Set<string> {
  const current = loadMissionLessonCompletions(courseId, studentId);
  if (complete) current.add(lessonId);
  else current.delete(lessonId);
  saveMissionLessonCompletions(courseId, studentId, current);
  return current;
}
