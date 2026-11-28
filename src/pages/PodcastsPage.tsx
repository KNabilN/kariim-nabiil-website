import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Headphones, Mic2, Play } from "lucide-react";
import PageHero from "@/components/layout/PageHero";
import { Button } from "@/components/ui/button";
import {
  podcastEmbedUrl,
  podcastPlaylistUrl,
  podcastShows,
  podcastThumbnail,
  totalPodcastEpisodes,
  type PodcastEpisode,
  type PodcastShow,
} from "@/data/podcasts";
import { useLanguage } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

export default function PodcastsPage() {
  const { t, locale } = useLanguage();
  const copy = t.podcasts;
  const playerRef = useRef<HTMLDivElement>(null);

  const [activeShowId, setActiveShowId] = useState(podcastShows[0]?.id ?? "");
  const activeShow = useMemo(
    () => podcastShows.find((show) => show.id === activeShowId) ?? podcastShows[0],
    [activeShowId],
  );

  const [activeEpisode, setActiveEpisode] = useState<PodcastEpisode | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    setActiveEpisode(null);
    setIsPlaying(false);
  }, [activeShowId]);

  const playEpisode = (episode: PodcastEpisode, scroll = false) => {
    setActiveEpisode(episode);
    setIsPlaying(true);
    if (scroll && playerRef.current) {
      playerRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const selectShow = (show: PodcastShow) => {
    setActiveShowId(show.id);
  };

  const coverEpisode = activeShow?.episodes[0];
  const nowPlaying = activeEpisode ?? coverEpisode;
  const totalEpisodes = totalPodcastEpisodes();

  if (!activeShow || !coverEpisode || !nowPlaying) {
    return null;
  }

  return (
    <>
      <PageHero
        eyebrow={copy.eyebrow}
        title={copy.title}
        description={copy.description}
      />

      <section className="border-b border-border bg-card">
        <div className="section-container flex flex-wrap gap-6 py-5 text-sm">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Mic2 className="h-4 w-4 text-primary" />
            <span>
              <strong className="font-bold text-navy">{podcastShows.length}</strong> {copy.showsLabel}
            </span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Headphones className="h-4 w-4 text-primary" />
            <span>
              <strong className="font-bold text-navy">{totalEpisodes}</strong> {copy.episodesLabel}
            </span>
          </div>
        </div>
      </section>

      <section className="section-shell">
        <div className="section-container space-y-10">
          <div className="grid gap-5 md:grid-cols-2">
            {podcastShows.map((show) => {
              const selected = show.id === activeShow.id;
              const thumb = podcastThumbnail(show.episodes[0]?.videoId ?? "");
              return (
                <button
                  key={show.id}
                  type="button"
                  onClick={() => selectShow(show)}
                  className={cn(
                    "group relative overflow-hidden rounded-xl border text-start transition-all duration-300",
                    selected
                      ? "border-primary shadow-md ring-2 ring-primary/20"
                      : "border-border hover:border-primary/40 hover:shadow-sm",
                  )}
                >
                  <div className="relative aspect-[16/9] overflow-hidden bg-navy">
                    <img
                      src={thumb}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
                      style={{
                        backgroundImage: `linear-gradient(to top, hsl(222 47% 11% / 0.92), hsl(222 47% 11% / 0.35), transparent), linear-gradient(135deg, ${show.accent}55, transparent 55%)`,
                      }}
                    />
                    <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">
                        {show.episodes.length} {copy.episodesLabel}
                      </p>
                      <h2 className="mt-1 text-xl font-bold md:text-2xl">{show.title[locale]}</h2>
                      <p className="mt-2 line-clamp-2 text-sm text-white/75">{show.description[locale]}</p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div
            ref={playerRef}
            className="scroll-mt-24 overflow-hidden rounded-xl border border-border bg-card shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{copy.nowPlaying}</p>
                <h3 className="mt-1 truncate text-base font-bold text-navy md:text-lg">
                  {nowPlaying.title}
                </h3>
                <p className="mt-0.5 text-sm text-muted-foreground">{activeShow.title[locale]}</p>
              </div>
              <Button asChild variant="outline" size="sm">
                <a
                  href={podcastPlaylistUrl(activeShow.playlistId)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {copy.openOnYoutube}
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            </div>

            <div className="relative aspect-video bg-[#0f1115]">
              {isPlaying && activeEpisode ? (
                <iframe
                  key={activeEpisode.videoId}
                  src={podcastEmbedUrl(activeEpisode.videoId, activeShow.playlistId)}
                  title={activeEpisode.title}
                  className="absolute inset-0 h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  loading="lazy"
                />
              ) : (
                <button
                  type="button"
                  className="group absolute inset-0"
                  onClick={() => playEpisode(nowPlaying)}
                  aria-label={copy.play}
                >
                  <img
                    src={podcastThumbnail(nowPlaying.videoId)}
                    alt=""
                    className="h-full w-full object-cover opacity-80 transition-opacity group-hover:opacity-90"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-black/10" />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-white shadow-lg transition-transform duration-200 group-hover:scale-110 md:h-20 md:w-20">
                      <Play className="ms-1 h-7 w-7 fill-current md:h-8 md:w-8" />
                    </span>
                  </span>
                </button>
              )}
            </div>
          </div>

          <div>
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <h2 className="section-title">{copy.episodesHeading}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {activeShow.title[locale]} · {activeShow.episodes.length} {copy.episodesLabel}
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {activeShow.episodes.map((episode, index) => {
                const selected = activeEpisode?.videoId === episode.videoId && isPlaying;
                return (
                  <button
                    key={episode.videoId}
                    type="button"
                    onClick={() => playEpisode(episode, true)}
                    className={cn(
                      "group overflow-hidden rounded-xl border bg-card text-start transition-all duration-200",
                      selected
                        ? "border-primary shadow-md ring-2 ring-primary/15"
                        : "border-border hover:border-primary/40 hover:shadow-sm",
                    )}
                  >
                    <div className="relative aspect-video overflow-hidden bg-muted">
                      <img
                        src={podcastThumbnail(episode.videoId)}
                        alt=""
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/25" />
                      <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-white shadow">
                          <Play className="ms-0.5 h-5 w-5 fill-current" />
                        </span>
                      </span>
                      <span className="absolute start-3 top-3 rounded bg-black/65 px-2 py-0.5 text-[11px] font-bold text-white">
                        {copy.episode} {index + 1}
                      </span>
                    </div>
                    <div className="p-4">
                      <p
                        className={cn(
                          "line-clamp-2 text-sm font-semibold leading-snug",
                          selected ? "text-primary" : "text-navy",
                        )}
                      >
                        {episode.title}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
