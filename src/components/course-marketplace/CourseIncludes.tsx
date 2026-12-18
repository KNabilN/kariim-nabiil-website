import { Check, Infinity } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageProvider";

interface CourseIncludesProps {
  items: string[];
}

export default function CourseIncludes({ items }: CourseIncludesProps) {
  const { t } = useLanguage();
  if (!items.length) return null;

  return (
    <section className="rounded-md border border-border bg-card p-6 md:p-8">
      <h2 className="text-xl font-bold text-navy md:text-2xl">{t.course.courseIncludes}</h2>
      <ul className="mt-5 space-y-3">
        {items.map((item, index) => {
          const isLifetime = /lifetime|مدى الحياة/i.test(item);
          return (
            <li key={`${index}-${item}`} className="flex items-start gap-2.5 text-sm text-foreground md:text-base">
              {isLifetime ? (
                <Infinity className="mt-0.5 h-4 w-4 shrink-0 text-navy" aria-hidden />
              ) : (
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-navy" aria-hidden />
              )}
              <span className={isLifetime ? "font-semibold text-navy" : undefined}>{item}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
