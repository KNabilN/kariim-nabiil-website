import { Link } from "react-router-dom";
import { GraduationCap, Radio, FileQuestion, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CatalogCourse } from "@/data/courses";
import { useLanguage } from "@/i18n/LanguageProvider";
import { getBrand } from "@/lib/brand";
import {
  buildFinancialAidWhatsAppMessage,
  buildWhatsAppUrl,
  rememberWhatsAppMessage,
} from "@/lib/whatsapp";

interface StickyEnrollCardProps {
  course: CatalogCourse;
  lectureCount?: number;
  quizCount?: number;
  liveLabel?: string;
  priceLoading?: boolean;
}

function formatPrice(price: number, currency: string, locale: string) {
  try {
    return new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-EG", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(price);
  } catch {
    return `${price} ${currency}`;
  }
}

export default function StickyEnrollCard({
  course,
  lectureCount = 0,
  quizCount = 0,
  liveLabel,
  priceLoading = false,
}: StickyEnrollCardProps) {
  const { t, locale } = useLanguage();
  const brand = getBrand(locale);
  const showPrice = !priceLoading && typeof course.price === "number" && course.price > 0;
  const showIntlPrice = typeof course.priceIntl === "number" && course.priceIntl > 0;
  const egyptPriceLabel = showPrice ? formatPrice(course.price!, course.currency || "EGP", locale) : undefined;
  const intlPriceLabel = showIntlPrice
    ? formatPrice(course.priceIntl!, course.currencyIntl || "USD", locale)
    : undefined;
  const priceLabel = [egyptPriceLabel, intlPriceLabel].filter(Boolean).join(" · ") || undefined;
  const aidMessage = buildFinancialAidWhatsAppMessage({
    courseTitle: course.title,
    priceLabel,
    locale,
  });
  const aidWhatsApp = buildWhatsAppUrl({
    phone: brand.phone,
    whatsappUrl: brand.whatsappUrl,
    text: aidMessage,
  });

  return (
    <aside className="overflow-hidden rounded-md border border-border bg-card shadow-lg">
      <div className="aspect-video overflow-hidden bg-secondary">
        <img src={course.image} alt="" className="h-full w-full object-cover" />
      </div>

      <div className="space-y-4 p-5">
        {(showPrice || showIntlPrice || priceLoading) && (
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{t.course.priceLabel}</p>
            {priceLoading ? (
              <div className="space-y-2" aria-busy="true">
                <div className="h-3 w-20 animate-pulse rounded bg-muted" />
                <div className="h-8 w-32 animate-pulse rounded bg-muted" />
              </div>
            ) : (
              <>
                {showPrice && (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">{t.course.priceInEgypt}</p>
                    <p className="mt-0.5 text-3xl font-bold leading-none text-navy">
                      {formatPrice(course.price!, course.currency || "EGP", locale)}
                    </p>
                  </div>
                )}
                {showIntlPrice && (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">{t.course.priceOutsideEgypt}</p>
                    <p className="mt-0.5 text-2xl font-bold leading-none text-navy">
                      {formatPrice(course.priceIntl!, course.currencyIntl || "USD", locale)}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <p className="inline-flex items-center gap-1.5 rounded-md bg-primary/5 px-2.5 py-1.5 text-sm font-semibold text-primary">
          <GraduationCap className="h-4 w-4 shrink-0" />
          {t.course.studentDiscountBadge}
        </p>

        <div className="space-y-1 text-sm text-muted-foreground">
          <p>{course.level}</p>
          <p>{course.language}</p>
          <p className="font-semibold text-navy">{brand.studentsLabel}</p>
        </div>

        {(lectureCount > 0 || quizCount > 0 || liveLabel) && (
          <ul className="space-y-2 border-t border-border pt-3 text-sm text-muted-foreground">
            {lectureCount > 0 && (
              <li className="flex items-center gap-2">
                <PlayCircle className="h-4 w-4 shrink-0 text-navy" />
                <span>
                  {lectureCount} {lectureCount === 1 ? t.course.lecture : t.course.lectures}
                </span>
              </li>
            )}
            {quizCount > 0 && (
              <li className="flex items-center gap-2">
                <FileQuestion className="h-4 w-4 shrink-0 text-navy" />
                <span>
                  {quizCount} {quizCount === 1 ? t.course.quiz : t.course.quizzes}
                </span>
              </li>
            )}
            {liveLabel && (
              <li className="flex items-center gap-2">
                <Radio className="h-4 w-4 shrink-0 text-navy" />
                <span>{liveLabel}</span>
              </li>
            )}
          </ul>
        )}

        <div className="space-y-2">
          <Button asChild className="w-full" size="lg">
            <Link to="/enroll">{t.course.enrollNow}</Link>
          </Button>
          <Button asChild variant="outline" className="w-full" size="lg">
            <a
              href={aidWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => rememberWhatsAppMessage(aidMessage)}
            >
              {t.course.requestFinancialAid}
            </a>
          </Button>
        </div>

        <ul className="space-y-1.5 border-t border-border pt-3 text-sm text-muted-foreground">
          <li>
            {t.course.instructorLabel} {course.instructor}
          </li>
          <li>
            {t.course.categoryLabel} {course.category}
          </li>
        </ul>
      </div>
    </aside>
  );
}
