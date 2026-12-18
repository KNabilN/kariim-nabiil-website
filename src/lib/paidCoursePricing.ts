import { supabase } from "@/integrations/supabase/client";

export type PaidCoursePriceRow = {
  slug: string;
  price: number;
  currency: string;
};

/** Fetch active LMS prices keyed by catalog slug (paid_courses.slug). */
export async function fetchPaidCoursePricesBySlug(): Promise<Map<string, PaidCoursePriceRow>> {
  const map = new Map<string, PaidCoursePriceRow>();
  const { data, error } = await supabase
    .from("paid_courses")
    .select("slug, price, currency, is_active")
    .eq("is_active", true);

  if (error || !data) return map;

  for (const row of data) {
    if (!row.slug) continue;
    map.set(row.slug, {
      slug: row.slug,
      price: typeof row.price === "number" ? Number(row.price) : Number(row.price) || 0,
      currency: row.currency || "EGP",
    });
  }
  return map;
}

/** React Query keys that show public course pricing. */
export const PUBLIC_COURSE_PRICE_QUERY_KEYS = [
  ["public-course-curriculum"] as const,
  ["cms", "catalog"] as const,
];
