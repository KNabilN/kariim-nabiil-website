const memoryStore = new Map<string, unknown>();

export type MissionStorageResult = {
  state: unknown;
  persisted: boolean;
  notice: "ok" | "unavailable" | "invalid";
};

function storageKey(params: {
  missionId: string;
  version: string;
  courseId: string;
  studentId: string;
}) {
  return `mission:${params.missionId}:${params.version}:${params.courseId}:${params.studentId}`;
}

function canUseLocalStorage(): boolean {
  try {
    if (typeof window === "undefined" || !window.localStorage) return false;
    const probe = "__mission_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

export function loadMissionState(params: {
  missionId: string;
  version: string;
  courseId: string;
  studentId: string;
}): MissionStorageResult {
  const key = storageKey(params);
  if (!canUseLocalStorage()) {
    return { state: memoryStore.get(key) ?? null, persisted: false, notice: "unavailable" };
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return { state: memoryStore.get(key) ?? null, persisted: true, notice: "ok" };
    return { state: JSON.parse(raw), persisted: true, notice: "ok" };
  } catch {
    return { state: null, persisted: true, notice: "invalid" };
  }
}

export function saveMissionState(
  params: {
    missionId: string;
    version: string;
    courseId: string;
    studentId: string;
  },
  state: unknown,
): { persisted: boolean; notice: "ok" | "unavailable" } {
  const key = storageKey(params);
  memoryStore.set(key, state);
  if (!canUseLocalStorage()) {
    return { persisted: false, notice: "unavailable" };
  }
  try {
    // Engine state only — never token/email/fingerprint.
    window.localStorage.setItem(key, JSON.stringify(state));
    return { persisted: true, notice: "ok" };
  } catch {
    return { persisted: false, notice: "unavailable" };
  }
}

export function clearMissionState(params: {
  missionId: string;
  version: string;
  courseId: string;
  studentId: string;
}) {
  const key = storageKey(params);
  memoryStore.delete(key);
  try {
    if (canUseLocalStorage()) window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}
