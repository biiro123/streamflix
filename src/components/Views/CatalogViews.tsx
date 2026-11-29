import React, { useMemo, useState } from 'react';
import { Lock, Play, Search, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { NavPage, TitleItem } from '../../types';
import { PagePager } from '../PagePager';
import { TitleCard } from '../TitleCard';

const FilterBar: React.FC<{
  titles: TitleItem[];
  year: string;
  setYear: (y: string) => void;
  vj: string;
  setVj: (v: string) => void;
  tag: string;
  setTag: (t: string) => void;
  query: string;
  setQuery: (q: string) => void;
}> = ({ titles, year, setYear, vj, setVj, tag, setTag, query, setQuery }) => {
  const { t } = useApp();

  const years = useMemo(
    () => Array.from(new Set(titles.map((x) => String(x.year)))).sort((a, b) => Number(b) - Number(a)),
    [titles]
  );
  const vjs = useMemo(() => Array.from(new Set(titles.map((x) => x.vjName))).sort(), [titles]);
  const tags = useMemo(
    () => Array.from(new Set(titles.flatMap((x) => x.tags))).sort(),
    [titles]
  );

  return (
    <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 flex flex-col lg:flex-row lg:items-center gap-3">
      <div className="relative flex-1 min-w-[200px]">
        <Search className="w-4 h-4 text-[var(--sf-text-muted)] absolute left-3 top-3" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('searchPlaceholder')}
          className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[#E50914]"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <select
          value={year}
          onChange={(e) => setYear(e.target.value)}
          className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs font-medium min-h-[40px]"
          aria-label="Filter by Year"
        >
          <option value="">{t('allYears')}</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        <select
          value={vj}
          onChange={(e) => setVj(e.target.value)}
          className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs font-medium min-h-[40px]"
          aria-label="Filter by VJ"
        >
          <option value="">{t('allVjs')}</option>
          {vjs.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>

        <select
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs font-medium min-h-[40px]"
          aria-label="Filter by Category"
        >
          <option value="">{t('allTags')}</option>
          {tags.map((tg) => (
            <option key={tg} value={tg}>
              {tg}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => {
            setYear('');
            setVj('');
            setTag('');
            setQuery('');
          }}
          className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-white/30 px-3 py-2 text-xs font-semibold min-h-[40px]"
        >
          {t('clearFilters')}
        </button>
      </div>
    </div>
  );
};

function useFilteredTitles(baseList: TitleItem[], initialQuery = '') {
  const [year, setYear] = useState('');
  const [vj, setVj] = useState('');
  const [tag, setTag] = useState('');
  const [query, setQuery] = useState(initialQuery);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return baseList.filter((item) => {
      if (year && String(item.year) !== year) return false;
      if (vj && item.vjName !== vj) return false;
      if (tag && !item.tags.includes(tag)) return false;
      if (q) {
        const hay = `${item.title} ${item.titleFr} ${item.vjName} ${item.year} ${item.tags.join(' ')} ${item.cast.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [baseList, year, vj, tag, query]);

  return { filtered, year, setYear, vj, setVj, tag, setTag, query, setQuery };
}

export const ExploreView: React.FC = () => {
  const { titles, t } = useApp();
  const state = useFilteredTitles(titles);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2.5">
        <SlidersHorizontal className="w-5 h-5 text-[#E50914]" />
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('nav_explore')}</h1>
      </div>
      <FilterBar titles={titles} {...state} />
      {state.filtered.length === 0 ? (
        <p className="text-sm text-[var(--sf-text-muted)] py-12 text-center">{t('noResults')}</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {state.filtered.map((item) => (
            <TitleCard key={item.id} title={item} />
          ))}
        </div>
      )}
      <PagePager current="explore" />
    </div>
  );
};

export const MoviesView: React.FC = () => {
  const { titles, t } = useApp();
  const moviesOnly = useMemo(() => titles.filter((item) => item.type === 'movie'), [titles]);
  const state = useFilteredTitles(moviesOnly);

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('nav_movies')}</h1>
      <FilterBar titles={moviesOnly} {...state} />
      {state.filtered.length === 0 ? (
        <p className="text-sm text-[var(--sf-text-muted)] py-12 text-center">{t('noResults')}</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {state.filtered.map((item) => (
            <TitleCard key={item.id} title={item} />
          ))}
        </div>
      )}
      <PagePager current="movies" />
    </div>
  );
};

export const SeriesView: React.FC = () => {
  const { titles, lang, t, openWatch, setSelectedTitle, hasActiveSubscription } = useApp();
  const seriesOnly = useMemo(() => titles.filter((item) => item.type === 'series'), [titles]);
  const state = useFilteredTitles(seriesOnly);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('nav_series')}</h1>
        <p className="text-xs sm:text-sm text-[var(--sf-text-muted)] mt-1">
          {lang === 'fr'
            ? 'Titre, année et VJ affichés. Cliquez pour vérifier votre abonnement et lancer la lecture ou le téléchargement.'
            : 'Showing title, year, and VJs. Tap any series to check subscription status or play directly.'}
        </p>
      </div>
      <FilterBar titles={seriesOnly} {...state} />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {state.filtered.map((item) => {
          const titleText = lang === 'fr' && item.titleFr ? item.titleFr : item.title;
          return (
            <div
              key={item.id}
              className="flex gap-4 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4"
            >
              <button
                type="button"
                onClick={() => openWatch(item, item.seasons?.[0]?.episodes?.[0], 1)}
                className="w-24 sm:w-28 aspect-[3/4] rounded-lg overflow-hidden shrink-0 bg-[#141414]"
              >
                <img
                  src={item.posterUrl}
                  alt={titleText}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>
              <div className="flex flex-col justify-between min-w-0 flex-1">
                <div>
                  <div className="text-xs font-semibold text-[#E50914]">
                    {item.isFree ? t('freeBadge') : t('paidBadge')} · {item.year}
                  </div>
                  <h3 className="font-display text-base font-bold truncate mt-0.5">{titleText}</h3>
                  <div className="text-xs text-[var(--sf-text-muted)] mt-1">
                    {item.vjName} · {item.duration}
                  </div>
                  <div className="text-xs text-[var(--sf-text-muted)] mt-1 truncate">
                    {item.tags.join(' · ')}
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-3">
                  <button
                    type="button"
                    onClick={() => openWatch(item, item.seasons?.[0]?.episodes?.[0], 1)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-3 py-2 text-xs font-semibold text-white min-h-[38px]"
                  >
                    {item.isFree || hasActiveSubscription ? (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Lock className="w-3.5 h-3.5" />
                    )}
                    <span>{t('watchNow')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTitle(item)}
                    className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs font-semibold min-h-[38px]"
                  >
                    {t('seasons')}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <PagePager current="series" />
    </div>
  );
};

export const CategoriesVJsView: React.FC = () => {
  const { titles, t } = useApp();
  const [activeTag, setActiveTag] = useState<string>('');
  const [activeVj, setActiveVj] = useState<string>('');

  const allTags = useMemo(() => Array.from(new Set(titles.flatMap((x) => x.tags))).sort(), [titles]);
  const allVjs = useMemo(() => Array.from(new Set(titles.map((x) => x.vjName))).sort(), [titles]);

  const filtered = titles.filter((item) => {
    if (activeTag && !item.tags.includes(activeTag)) return false;
    if (activeVj && item.vjName !== activeVj) return false;
    return true;
  });

  return (
    <div className="space-y-8">
      <h1 className="font-display text-2xl sm:text-3xl font-bold">{t('nav_categories')}</h1>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--sf-text-muted)]">{t('browseByGenre')}</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTag('')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold min-h-[40px] ${
              activeTag === ''
                ? 'bg-[#E50914] text-white'
                : 'border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text-muted)]'
            }`}
          >
            {t('allTags')}
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setActiveTag(tag)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold min-h-[40px] ${
                activeTag === tag
                  ? 'bg-[#E50914] text-white'
                  : 'border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text-muted)]'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--sf-text-muted)]">{t('browseByVj')}</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveVj('')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold min-h-[40px] ${
              activeVj === ''
                ? 'bg-[#E50914] text-white'
                : 'border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text-muted)]'
            }`}
          >
            {t('allVjs')}
          </button>
          {allVjs.map((vj) => (
            <button
              key={vj}
              type="button"
              onClick={() => setActiveVj(vj)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold min-h-[40px] ${
                activeVj === vj
                  ? 'bg-[#E50914] text-white'
                  : 'border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text-muted)]'
              }`}
            >
              {vj}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
        {filtered.map((item) => (
          <TitleCard key={item.id} title={item} />
        ))}
      </div>

      <PagePager current="categories" />
    </div>
  );
};

export const SimpleCatalogListView: React.FC<{ mode: Extract<NavPage, 'latest' | 'free' | 'search'> }> = ({
  mode,
}) => {
  const { titles, t, searchQuery } = useApp();

  const baseList = useMemo(() => {
    if (mode === 'free') return titles.filter((item) => item.isFree);
    if (mode === 'latest') {
      return [...titles].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return titles;
  }, [titles, mode]);

  const state = useFilteredTitles(baseList, mode === 'search' ? searchQuery : '');

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl sm:text-3xl font-bold">{t(`nav_${mode}`)}</h1>
      <FilterBar titles={baseList} {...state} />
      {state.filtered.length === 0 ? (
        <p className="text-sm text-[var(--sf-text-muted)] py-12 text-center">{t('noResults')}</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {state.filtered.map((item) => (
            <TitleCard key={item.id} title={item} />
          ))}
        </div>
      )}
      <PagePager current={mode} />
    </div>
  );
};
