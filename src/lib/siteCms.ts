import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

export type SiteContentKey =
  | "home"
  | "brand"
  | "catalog"
  | "projects"
  | "cv"
  | "gallery"
  | "course_reviews"
  | "course_guests";

export async function getSiteContent<T>(key: SiteContentKey): Promise<T | null> {
  const { data, error } = await supabase.from("site_content").select("value").eq("key", key).maybeSingle();
  if (error || !data) return null;
  return data.value as T;
}

export function siteCmsErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === "object") {
    const row = error as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    if (typeof row.message === "string" && row.message.trim()) {
      const parts = [row.message];
      if (typeof row.details === "string" && row.details.trim()) parts.push(row.details);
      if (typeof row.hint === "string" && row.hint.trim()) parts.push(row.hint);
      if (typeof row.code === "string" && row.code.trim()) parts.push(`(${row.code})`);
      return parts.join(" — ");
    }
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

export async function setSiteContent(key: SiteContentKey, value: unknown) {
  const { error } = await supabase.from("site_content").upsert(
    {
      key,
      value: value as Json,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" },
  );
  if (error) throw new Error(siteCmsErrorMessage(error));
}

export async function uploadSiteMedia(file: File, folder = "uploads") {
  const ext = file.name.split(".").pop() || "bin";
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error } = await supabase.storage.from("site-media").upload(path, file);
  if (error) throw error;
  const { data } = supabase.storage.from("site-media").getPublicUrl(path);
  return data.publicUrl;
}
