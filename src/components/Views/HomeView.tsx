import React from 'react';
import { ChevronRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { HeroCarousel } from '../HeroCarousel';
import { PagePager } from '../PagePager';
import { TitleCard } from '../TitleCard';

export const HomeView: React.FC = () => {
  const { titles, banners, history, navigate, setShowSubModal, t } = useApp();

  const activeBanner = banners.find((b) => b.active);

  const latestUploads = [...titles]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6);

  const seriesList = titles.filter((item) => item.type === 'series');
  const freeList = titles.filter((item) => item.isFree);
  const continueItems = history
    .map((h) => titles.find((item) => item.id === h.titleId))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .slice(0, 4);

  const vjs = Array.from(new Set(titles.map((item) => item.vjName)));

  return (
    <div className="space-y-10">
      <HeroCarousel />

      {activeBanner && (
        <div className="relative overflow-hidden rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)]">
          <div className="grid grid-cols-1 md:grid-cols-12 items-center">
            <div className="md:col-span-4 h-36 md:h-40 relative">
              <img
                src={activeBanner.imageUrl}
                alt={activeBanner.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[var(--sf-surface)] hidden md:block" />
            </div>
            <div className="md:col-span-8 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#E50914]">
                  StreamFlix Featured Promo
                </div>
                <h3 className="font-display text-lg sm:text-xl font-bold mt-0.5">{activeBanner.title}</h3>
                <p className="text-xs sm:text-sm text-[var(--sf-text-muted)] mt-1">{activeBanner.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowSubModal(true)}
                className="rounded-lg bg-[#E50914] hover:bg-[#f41824] px-4 py-2 text-xs font-semibold text-white min-h-[40px] shrink-0"
              >
                {t('subscribeNow')}
              </button>
            </div>
          </div>
        </div>
      )}

      {continueItems.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl sm:text-2xl font-bold">{t('continueWatching')}</h2>
            <button
              type="button"
              onClick={() => navigate('history')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#E50914] hover:underline"
            >
              <span>{t('nav_history')}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {continueItems.map((item) => (
              <TitleCard key={item.id} title={item} />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl sm:text-2xl font-bold">{t('latestUploads')}</h2>
          <button
            type="button"
            onClick={() => navigate('latest')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E50914] hover:underline"
          >
            <span>{t('nav_latest')}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {latestUploads.map((item) => (
            <TitleCard key={item.id} title={item} />
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl sm:text-2xl font-bold">{t('trendingSeries')}</h2>
          <button
            type="button"
            onClick={() => navigate('series')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E50914] hover:underline"
          >
            <span>{t('nav_series')}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {seriesList.map((item) => (
            <TitleCard key={item.id} title={item} />
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl sm:text-2xl font-bold">{t('freeToWatch')}</h2>
          <button
            type="button"
            onClick={() => navigate('free')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E50914] hover:underline"
          >
            <span>{t('nav_free')}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {freeList.map((item) => (
            <TitleCard key={item.id} title={item} />
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl sm:text-2xl font-bold">{t('browseByVj')}</h2>
          <button
            type="button"
            onClick={() => navigate('categories')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#E50914] hover:underline"
          >
            <span>{t('nav_categories')}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {vjs.map((vj) => (
            <button
              key={vj}
              type="button"
              onClick={() => navigate('categories')}
              className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] hover:border-[#E50914] px-4 py-2.5 text-sm font-semibold transition-colors min-h-[44px]"
            >
              {vj}
            </button>
          ))}
        </div>
      </section>

      <PagePager current="home" />
    </div>
  );
};
