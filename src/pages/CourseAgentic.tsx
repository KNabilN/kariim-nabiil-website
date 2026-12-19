import CourseCurriculum from "@/components/course-marketplace/CourseCurriculum";
import CourseGuests from "@/components/course-marketplace/CourseGuests";
import CourseIncludes from "@/components/course-marketplace/CourseIncludes";
import CourseReviews from "@/components/course-marketplace/CourseReviews";
import StickyEnrollCard from "@/components/course-marketplace/StickyEnrollCard";
import WhatYouLearn from "@/components/course-marketplace/WhatYouLearn";
import { getCourseById } from "@/data/courses";
import { usePublicCourseCurriculum } from "@/hooks/usePublicCourseCurriculum";
import { useCmsBrand, useCmsCatalog } from "@/hooks/useSiteCms";
import { useLanguage } from "@/i18n/LanguageProvider";
import { getBrand } from "@/lib/brand";
import { getEnabledQuizIds } from "@/lib/quizzes/registry";

const COURSE_SLUG = "agentic-ai-engineering";

export default function CourseAgentic() {
  const { t, locale } = useLanguage();
  const { data: brandCms } = useCmsBrand(locale);
  const { data: catalogCms } = useCmsCatalog(locale);
  const { data: curriculum, isPending: curriculumPending } = usePublicCourseCurriculum(COURSE_SLUG, locale);
  const brand = brandCms || getBrand(locale);
  const staticCourse = getCourseById(COURSE_SLUG, locale);
  const cmsCourse = catalogCms?.find((item) => item.id === COURSE_SLUG);
  const catalogCourse = cmsCourse || staticCourse;

  if (!catalogCourse) return null;

  const modules = curriculum?.modules?.length ? curriculum.modules : catalogCourse.modules || [];
  const lectureCount = modules.reduce((sum, module) => sum + (module.lectures?.length || 0), 0);
  const quizCount = getEnabledQuizIds(locale === "en" ? "en" : "ar").length;
  const liveLabel = catalogCourse.liveLabel?.trim() || undefined;

  // Prefer LMS curriculum price. While loading, only show EGP if CMS already merged LMS prices —
  // never flash the hardcoded static catalog fallback.
  const hasCmsPricing = Boolean(cmsCourse);
  const egyptPriceReady = !curriculumPending || hasCmsPricing;
  const egyptPrice = !curriculumPending
    ? curriculum?.price ?? (curriculum?.fromLms ? undefined : catalogCourse.price)
    : hasCmsPricing
      ? catalogCourse.price
      : undefined;
  const egyptCurrency =
    (!curriculumPending ? curriculum?.currency : undefined) || catalogCourse.currency || "EGP";

  const course = {
    ...catalogCourse,
    price: egyptPrice,
    currency: egyptCurrency,
  };

  const stats = [
    lectureCount > 0
      ? `${lectureCount} ${lectureCount === 1 ? t.course.lecture : t.course.lectures}`
      : null,
    quizCount > 0 ? `${quizCount} ${quizCount === 1 ? t.course.quiz : t.course.quizzes}` : null,
    liveLabel || null,
  ].filter(Boolean) as string[];

  return (
    <div className="section-container grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <header className="relative isolate py-10 text-white md:py-12">
          <div
            aria-hidden
            className="absolute inset-y-0 left-1/2 -z-10 w-screen -translate-x-1/2 bg-[#1c1d1f]"
          />
          <p className="text-sm font-semibold text-blue-300">{course.category}</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white md:text-4xl">{course.title}</h1>
          <p className="mt-4 text-base leading-7 text-white/80 md:text-lg">{course.description}</p>
          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm text-white/70">
            <span>
              {t.course.createdBy} <span className="font-semibold text-blue-300">{course.instructor}</span>
            </span>
            <span>{course.level}</span>
            <span>{course.language}</span>
            <span className="font-semibold text-white">{brand.studentsLabel}</span>
            {egyptPriceReady && typeof course.price === "number" && course.price > 0 && (
              <span className="font-bold text-white">
                {t.course.priceInEgypt}: {course.price.toLocaleString(locale === "ar" ? "ar-EG" : "en-EG")}{" "}
                {course.currency || "EGP"}
              </span>
            )}
            {!egyptPriceReady && (
              <span className="inline-block h-4 w-24 animate-pulse rounded bg-white/20" aria-hidden />
            )}
            {typeof course.priceIntl === "number" && course.priceIntl > 0 && (
              <span className="font-bold text-white">
                {t.course.priceOutsideEgypt}: {course.priceIntl.toLocaleString(locale === "ar" ? "ar-EG" : "en-US")}{" "}
                {course.currencyIntl || "USD"}
              </span>
            )}
          </div>
          {stats.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {stats.map((label) => (
                <span
                  key={label}
                  className="inline-flex rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/90"
                >
                  {label}
                </span>
              ))}
            </div>
          )}
          <p className="mt-4 inline-flex rounded-full bg-blue-500/20 px-3 py-1 text-sm font-semibold text-blue-200">
            {t.course.studentDiscountBadge}
          </p>
          <p className="mt-4 text-sm font-medium text-white/85">{brand.philosophy}</p>
        </header>

        <div className="space-y-8 py-10">
          <div className="lg:hidden">
            <StickyEnrollCard
              course={course}
              lectureCount={lectureCount}
              quizCount={quizCount}
              liveLabel={liveLabel}
              priceLoading={!egyptPriceReady}
            />
          </div>

          {course.learnings && <WhatYouLearn items={course.learnings} />}

          {course.includes && course.includes.length > 0 && <CourseIncludes items={course.includes} />}

          <CourseGuests />

          {modules.length > 0 && <CourseCurriculum modules={modules} />}

          <CourseReviews />
        </div>
      </div>

      <aside className="sticky top-24 z-20 hidden self-start pt-10 lg:block">
        <StickyEnrollCard
          course={course}
          lectureCount={lectureCount}
          quizCount={quizCount}
          liveLabel={liveLabel}
          priceLoading={!egyptPriceReady}
        />
      </aside>
    </div>
  );
}
