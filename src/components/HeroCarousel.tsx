import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Info, Play } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const HeroCarousel: React.FC = () => {
  const { titles, lang, t, openWatch, triggerDownload, setSelectedTitle, hasActiveSubscription, setShowSubModal } = useApp();
  const featured = titles.filter((item) => item.isFeatured);
  const slides = featured.length > 0 ? featured : titles.slice(0, 3);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [slides.length]);

  if (slides.length === 0) return null;
  const current = slides[index % slides.length];
  const titleText = lang === 'fr' && current.titleFr ? current.titleFr : current.title;
  const synopsisText = lang === 'fr' && current.synopsisFr ? current.synopsisFr : current.synopsis;

  return (
    <section className="relative w-full overflow-hidden rounded-2xl border border-[var(--sf-border)] bg-[#0D0D0D]">
      <div className="relative min-h-[380px] sm:min-h-[440px] lg:min-h-[500px] flex items-end">
        <img
          src={current.backdropUrl || current.posterUrl}
          alt={titleText}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D0D] via-[#0D0D0D]/55 to-black/25" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0D0D0D]/90 via-[#0D0D0D]/40 to-transparent" />

        <div className="relative z-10 w-full max-w-3xl p-6 sm:p-8 lg:p-12">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#B3B3B3] mb-3">
            <span className="font-semibold text-[#E50914]">
              {current.isFree ? t('freeBadge') : 'StreamFlix Original'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{current.year}</span>
            <span aria-hidden="true">·</span>
            <span>{current.vjName}</span>
            <span aria-hidden="true">·</span>
            <span>{current.duration}</span>
            <span aria-hidden="true">·</span>
            <span>{current.tags.slice(0, 3).join(' / ')}</span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight text-balance">
            {titleText}
          </h1>

          <p className="mt-3 text-sm sm:text-base text-[#E2E2E2] line-clamp-3 max-w-2xl leading-relaxed">
            {synopsisText}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => openWatch(current)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-5 py-3 text-sm sm:text-base font-semibold text-white transition-colors min-h-[44px]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t('watchNow')}</span>
            </button>

            <button
              type="button"
              onClick={() => triggerDownload(current, 1)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-black/60 hover:bg-black/80 px-4 py-3 text-sm font-semibold text-white transition-colors min-h-[44px]"
            >
              <Download className="w-4 h-4" />
              <span>{t('downloadNow')}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedTitle(current)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-black/60 hover:bg-black/80 px-4 py-3 text-sm font-semibold text-white transition-colors min-h-[44px]"
            >
              <Info className="w-4 h-4" />
              <span>Details</span>
            </button>

            {!hasActiveSubscription && (
              <button
                type="button"
                onClick={() => setShowSubModal(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E50914]/60 bg-[#E50914]/15 hover:bg-[#E50914]/25 px-4 py-3 text-sm font-semibold text-white transition-colors min-h-[44px]"
              >
                <span>{t('subscribeNow')} · $10/mo</span>
              </button>
            )}
          </div>
        </div>

        {slides.length > 1 && (
          <div className="absolute bottom-6 right-6 z-10 hidden sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIndex((prev) => (prev - 1 + slides.length) % slides.length)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-black/60 hover:bg-black/80 border border-white/15 text-white"
              aria-label="Previous slide"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIndex((prev) => (prev + 1) % slides.length)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-black/60 hover:bg-black/80 border border-white/15 text-white"
              aria-label="Next slide"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
