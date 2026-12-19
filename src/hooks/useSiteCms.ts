import { useQuery } from "@tanstack/react-query";
import type { Locale } from "@/i18n/translations";
import { getCatalogCourses, type CatalogCourse } from "@/data/courses";
import { getCv, type CvContent } from "@/data/cv";
import { getGalleryItems } from "@/data/gallery";
import { getProjects, type Project } from "@/data/projects";
import { getBrand } from "@/lib/brand";
import { getSiteContent } from "@/lib/siteCms";
import { agenticCourseReviews, normalizeCourseReviews } from "@/data/courseReviews";
import { defaultCourseGuests, normalizeCourseGuests } from "@/data/courseGuests";
import {
  defaultBrandCms,
  defaultCatalogCms,
  defaultCourseGuestsCms,
  defaultCourseReviewsCms,
  defaultCvCms,
  defaultGalleryCms,
  defaultHomeCms,
  defaultProjectsCms,
} from "@/lib/siteCmsDefaults";
import { fetchPaidCoursePricesBySlug } from "@/lib/paidCoursePricing";

type Localized<T> = { en: T; ar: T };

function pickLocale<T>(value: Localized<T> | undefined, locale: Locale, fallback: T): T {
  if (!value) return fallback;
  return value[locale] ?? value.en ?? fallback;
}

export function useCmsBrand(locale: Locale) {
  return useQuery({
    queryKey: ["cms", "brand", locale],
    queryFn: async () => {
      const defaults = defaultBrandCms();
      const remote = (await getSiteContent<ReturnType<typeof defaultBrandCms>>("brand")) || defaults;
      const localized = remote[locale] || remote.en || defaults[locale];
      const base = getBrand(locale);
      return {
        ...base,
        ...localized,
        // Team WhatsApp inbox is owned by brand.ts so lead messages never go to the visitor's number / stale CMS.
        phone: base.phone,
        youtube: remote.youtube || base.youtube,
        linkedin: remote.linkedin || base.linkedin,
        x: remote.x || base.x,
        tiktok: remote.tiktok || base.tiktok,
        instagram: remote.instagram || base.instagram,
        whatsappUrl: base.whatsappUrl,
        coursePath: remote.coursePath || base.coursePath,
        salesCourseUrl: remote.salesCourseUrl || base.salesCourseUrl,
        n8nPlaylistUrl: remote.n8nPlaylistUrl || base.n8nPlaylistUrl,
        advancedN8nPlaylistUrl: remote.advancedN8nPlaylistUrl || base.advancedN8nPlaylistUrl,
      };
    },
    staleTime: 60_000,
  });
}

export function useCmsHome(locale: Locale) {
  return useQuery({
    queryKey: ["cms", "home", locale],
    queryFn: async () => {
      const remote = (await getSiteContent<ReturnType<typeof defaultHomeCms>>("home")) || defaultHomeCms();
      return pickLocale(remote, locale, defaultHomeCms()[locale]);
    },
    staleTime: 60_000,
  });
}

export function useCmsCatalog(locale: Locale) {
  return useQuery({
    queryKey: ["cms", "catalog", locale],
    queryFn: async () => {
      const fallback = getCatalogCourses(locale);
      const [remote, lmsPrices] = await Promise.all([
        getSiteContent<ReturnType<typeof defaultCatalogCms>>("catalog"),
        fetchPaidCoursePricesBySlug(),
      ]);

      const mergePrice = (courseId: string, staticCourse?: CatalogCourse) => {
        const lms = lmsPrices.get(courseId);
        if (lms) {
          return { price: lms.price, currency: lms.currency || "EGP" };
        }
        return {
          price: staticCourse?.price,
          currency: staticCourse?.currency,
        };
      };

      if (!remote || !Array.isArray(remote) || remote.length === 0) {
        return fallback.map((course) => {
          const priced = mergePrice(course.id, course);
          return { ...course, ...priced };
        });
      }

      return remote.map((item): CatalogCourse => {
        const staticCourse = fallback.find((c) => c.id === item.id);
        const brand = getBrand(locale);
        const priced = mergePrice(item.id, staticCourse);
        const cmsPriceIntl =
          typeof item.priceIntl === "number" && item.priceIntl > 0 ? item.priceIntl : undefined;
        return {
          id: item.id,
          categoryId: item.categoryId || staticCourse?.categoryId || "All",
          category: staticCourse?.category || item.categoryId || "",
          title: item.title?.[locale] || item.title?.en || staticCourse?.title || "",
          description: item.description?.[locale] || item.description?.en || staticCourse?.description || "",
          href: item.href || staticCourse?.href || "#",
          external: item.external ?? staticCourse?.external,
          free: item.free ?? staticCourse?.free,
          featured: item.featured ?? staticCourse?.featured,
          price: priced.price,
          currency: priced.currency,
          priceIntl: cmsPriceIntl ?? staticCourse?.priceIntl,
          currencyIntl: item.currencyIntl || staticCourse?.currencyIntl || "USD",
          instructor: brand.name,
          level: item.level?.[locale] || item.level?.en || staticCourse?.level || "",
          language: locale === "ar" ? "العربية" : "Arabic",
          image: item.imageUrl || staticCourse?.image || "",
          highlights: item.highlights?.[locale] || item.highlights?.en || staticCourse?.highlights,
          learnings: item.learnings?.[locale] || item.learnings?.en || staticCourse?.learnings,
          includes: item.includes?.[locale] || item.includes?.en || staticCourse?.includes,
          liveLabel:
            item.liveLabel?.[locale] ||
            item.liveLabel?.en ||
            staticCourse?.liveLabel ||
            undefined,
          modules: item.modules?.[locale] || item.modules?.en || staticCourse?.modules,
        };
      });
    },
    staleTime: 60_000,
  });
}

export function useCmsProjects(locale: Locale) {
  return useQuery({
    queryKey: ["cms", "projects", locale],
    queryFn: async () => {
      const fallback = getProjects(locale);
      const remote = await getSiteContent<ReturnType<typeof defaultProjectsCms>>("projects");
      if (!remote) return fallback;
      return (pickLocale(remote, locale, fallback) as Project[]) || fallback;
    },
    staleTime: 60_000,
  });
}

export function useCmsCv(locale: Locale) {
  return useQuery({
    queryKey: ["cms", "cv", locale],
    queryFn: async () => {
      const fallback = getCv(locale);
      const remote = await getSiteContent<ReturnType<typeof defaultCvCms>>("cv");
      if (!remote) return fallback;
      return pickLocale(remote, locale, fallback) as CvContent;
    },
    staleTime: 60_000,
  });
}

export function useCmsGallery(locale: Locale) {
  return useQuery({
    queryKey: ["cms", "gallery", locale],
    queryFn: async () => {
      const fallback = getGalleryItems(locale);
      const remote = await getSiteContent<ReturnType<typeof defaultGalleryCms>>("gallery");
      if (!remote || !Array.isArray(remote) || remote.length === 0) return fallback;

      const mappedRemote = [...remote]
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((item) => {
          const staticItem = fallback.find((f) => f.id === item.id);
          return {
            id: item.id,
            src: item.imageUrl || item.src || staticItem?.src || "",
            alt: item.alt?.[locale] || item.alt?.en || staticItem?.alt || "",
            caption: item.caption?.[locale] || item.caption?.en || staticItem?.caption || "",
            tag: item.tag?.[locale] || item.tag?.en || staticItem?.tag || "",
            objectPosition: item.objectPosition || staticItem?.objectPosition,
          };
        })
        .filter((item) => !!item.src);

      const remoteIds = new Set(mappedRemote.map((item) => item.id));
      const missingDefaults = fallback.filter((item) => !remoteIds.has(item.id));
      return [...missingDefaults, ...mappedRemote];
    },
    staleTime: 60_000,
  });
}

export function useCmsCourseGuests() {
  return useQuery({
    queryKey: ["cms", "course_guests"],
    queryFn: async () => {
      const remote = await getSiteContent<ReturnType<typeof defaultCourseGuestsCms>>("course_guests");
      if (remote == null) return defaultCourseGuests;
      if (!Array.isArray(remote)) return defaultCourseGuests;
      return normalizeCourseGuests(remote);
    },
    staleTime: 60_000,
  });
}

export function useCmsCourseReviews() {
  return useQuery({
    queryKey: ["cms", "course_reviews"],
    queryFn: async () => {
      const remote = await getSiteContent<ReturnType<typeof defaultCourseReviewsCms>>("course_reviews");
      const normalized = normalizeCourseReviews(remote);
      if (normalized.length === 0) return agenticCourseReviews;
      return normalized;
    },
    staleTime: 60_000,
  });
}
