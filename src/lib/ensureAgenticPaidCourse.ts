import { supabase } from "@/integrations/supabase/client";

export const AGENTIC_COURSE_SLUG = "agentic-ai-engineering";
export const AGENTIC_COURSE_TITLE = "Agentic AI Engineering: From Zero to Job-Ready";
export const AGENTIC_COURSE_PRICE = 3500;
export const AGENTIC_COURSE_CURRENCY = "EGP";

export type EnsuredPaidCourse = {
  id: string;
  title: string;
  price: number | null;
  currency: string | null;
  slug: string | null;
};

/**
 * Ensures the public Agentic course exists as an LMS paid_courses row
 * so it appears in Admin → Course Content.
 * Resolves by slug only (never by title) to avoid duplicate course rows.
 */
export async function ensureAgenticPaidCourse(): Promise<EnsuredPaidCourse | null> {
  const bySlug = await supabase
    .from("paid_courses")
    .select("id, title, price, currency, slug")
    .eq("slug", AGENTIC_COURSE_SLUG)
    .maybeSingle();

  if (!bySlug.error && bySlug.data) {
    return bySlug.data;
  }

  if (bySlug.error && !/slug/i.test(bySlug.error.message || "")) {
    console.warn("ensureAgenticPaidCourse lookup:", bySlug.error.message);
    return null;
  }

  // No slug match (or slug column missing): create once. Unique slug index
  // prevents racing inserts from creating duplicates once the migration is applied.
  const { data: created, error: insertError } = await supabase
    .from("paid_courses")
    .insert({
      title: AGENTIC_COURSE_TITLE,
      price: AGENTIC_COURSE_PRICE,
      currency: AGENTIC_COURSE_CURRENCY,
      is_active: true,
      slug: AGENTIC_COURSE_SLUG,
    })
    .select("id, title, price, currency, slug")
    .single();

  if (insertError || !created) {
    // Likely unique-slug race: re-read by slug.
    const retry = await supabase
      .from("paid_courses")
      .select("id, title, price, currency, slug")
      .eq("slug", AGENTIC_COURSE_SLUG)
      .maybeSingle();
    if (retry.data) return retry.data;
    console.warn("ensureAgenticPaidCourse insert:", insertError?.message);
    return null;
  }

  return created;
}
