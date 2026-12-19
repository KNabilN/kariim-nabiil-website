import { useEffect, useState } from "react";
import { Linkedin } from "lucide-react";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  type CarouselApi,
} from "@/components/ui/carousel";
import { guestInitials, type CourseGuest } from "@/data/courseGuests";
import { useCmsCourseGuests } from "@/hooks/useSiteCms";
import { useLanguage } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

function GuestCard({ guest, role, linkedInLabel }: { guest: CourseGuest; role: string; linkedInLabel: string }) {
  const href = guest.linkedinUrl || undefined;
  const photo = (
    <div className="h-24 w-[4.5rem] shrink-0 overflow-hidden rounded-lg bg-secondary sm:h-28 sm:w-[5.25rem]">
      {guest.photoUrl ? (
        <img src={guest.photoUrl} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full items-center justify-center text-base font-bold text-navy">
          {guestInitials(guest.name)}
        </div>
      )}
    </div>
  );

  return (
    <article className="flex h-full items-start gap-4 rounded-md border border-border bg-background p-4 md:p-5">
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="shrink-0">
          {photo}
        </a>
      ) : (
        photo
      )}
      <div className="min-w-0 flex-1">
        <h3 className="text-base font-bold leading-snug text-navy">
          {href ? (
            <a href={href} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {guest.name}
            </a>
          ) : (
            guest.name
          )}
        </h3>
        {role ? <p className="mt-1 text-sm leading-6 text-muted-foreground">{role}</p> : null}
        {guest.companies.length > 0 ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {guest.companies.slice(0, 3).map((company) =>
              company.logoUrl ? (
                <img
                  key={company.name}
                  src={company.logoUrl}
                  alt={company.name}
                  className="h-5 max-w-[72px] object-contain"
                />
              ) : (
                <span
                  key={company.name}
                  className="rounded bg-secondary px-2 py-0.5 text-xs font-bold tracking-wide text-navy"
                >
                  {company.name}
                </span>
              ),
            )}
          </div>
        ) : null}
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2.5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            <Linkedin className="h-4 w-4" />
            {linkedInLabel}
          </a>
        ) : null}
      </div>
    </article>
  );
}

export default function CourseGuests() {
  const { t, locale } = useLanguage();
  const { data } = useCmsCourseGuests();
  const guests = data ?? [];
  const isRtlUi = locale === "ar";
  const [api, setApi] = useState<CarouselApi>();
  const [selected, setSelected] = useState(0);
  const [snaps, setSnaps] = useState<number[]>([]);

  useEffect(() => {
    if (!api) return;
    const sync = () => {
      setSelected(api.selectedScrollSnap());
      setSnaps(api.scrollSnapList());
    };
    sync();
    api.on("select", sync);
    api.on("reInit", sync);
    return () => {
      api.off("select", sync);
      api.off("reInit", sync);
    };
  }, [api]);

  if (guests.length === 0) return null;

  const cards = guests.map((guest) => (
    <GuestCard
      key={guest.id}
      guest={guest}
      role={guest.role[locale] || guest.role.en}
      linkedInLabel={t.course.guestLinkedIn}
    />
  ));

  return (
    <section id="guests" className="rounded-md border border-border bg-card p-6 md:p-8">
      <h2 className="text-xl font-bold text-navy md:text-2xl">{t.course.guestsSessions}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{t.course.guestsSessionsSubtitle}</p>

      {guests.length <= 2 ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">{cards}</div>
      ) : (
        <Carousel
          setApi={setApi}
          opts={{ align: "start", loop: false, direction: isRtlUi ? "rtl" : "ltr" }}
          className="mt-5"
          dir={isRtlUi ? "rtl" : "ltr"}
        >
          <CarouselContent className="-ml-3 md:-ml-4">
            {guests.map((guest) => (
              <CarouselItem
                key={guest.id}
                className="basis-[88%] pl-3 sm:basis-[48%] md:pl-4 lg:basis-[46%]"
              >
                <GuestCard
                  guest={guest}
                  role={guest.role[locale] || guest.role.en}
                  linkedInLabel={t.course.guestLinkedIn}
                />
              </CarouselItem>
            ))}
          </CarouselContent>
          <div className="mt-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {snaps.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`${index + 1}`}
                  className={cn(
                    "h-2 w-2 rounded-full",
                    index === selected ? "bg-navy" : "bg-muted-foreground/30",
                  )}
                  onClick={() => api?.scrollTo(index)}
                />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <CarouselPrevious className="static h-9 w-9 translate-y-0 rounded-full" />
              <CarouselNext className="static h-9 w-9 translate-y-0 rounded-full" />
            </div>
          </div>
        </Carousel>
      )}
    </section>
  );
}
