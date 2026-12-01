import React, { useState } from 'react';
import { Bookmark, Download, Film, Play, Share2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { TitleItem } from '../types';

interface TitleCardProps {
  title: TitleItem;
}

export const TitleCard: React.FC<TitleCardProps> = ({ title }) => {
  const {
    lang,
    t,
    setSelectedTitle,
    setShareTarget,
    openWatch,
    triggerDownload,
    toggleWatchlist,
    watchlist,
    isAdminLoggedIn,
  } = useApp();
  const [imgError, setImgError] = useState(false);

  const displayTitle = lang === 'fr' && title.titleFr ? title.titleFr : title.title;
  const isSaved = watchlist.includes(title.id);

  return (
    <article className="group flex flex-col rounded-xl bg-[var(--sf-surface)] border border-[var(--sf-border)] overflow-hidden transition-transform duration-200 hover:-translate-y-0.5">
      <div
        onClick={() => setSelectedTitle(title)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedTitle(title);
          }
        }}
        className="relative aspect-[3/4] w-full overflow-hidden bg-[#141414] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E50914]"
      >
        {!imgError && title.posterUrl ? (
          <img
            src={title.posterUrl}
            alt={displayTitle}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center p-4 bg-gradient-to-br from-[#1f1215] via-[#121216] to-[#0D0D0D] text-center">
            <Film className="w-8 h-8 text-[#E50914] mb-2" />
            <span className="font-display font-bold text-sm text-white line-clamp-2">{displayTitle}</span>
            <span className="text-xs text-[#B3B3B3] mt-1">{title.vjName}</span>
          </div>
        )}

        {/* Measured scrim for quick action overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent opacity-80 group-hover:opacity-100 transition-opacity" />

        {/* Clean unboxed top access label */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-semibold">
          <span
            className={
              title.isFree || isAdminLoggedIn
                ? 'text-[#22C55E] bg-black/75 px-2 py-0.5 rounded'
                : 'text-white bg-[#E50914] px-2 py-0.5 rounded'
            }
          >
            {isAdminLoggedIn && !title.isFree ? 'Admin Free' : title.isFree ? t('freeBadge') : t('paidBadge')}
          </span>
          <span className="text-white/90 bg-black/75 px-2 py-0.5 rounded font-mono-num">
            {title.type === 'series' ? 'SERIES' : 'HD'}
          </span>
        </div>

        {/* Bottom quick action strip */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openWatch(title);
            }}
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-2 py-2 text-xs font-semibold text-white transition-colors min-h-[36px]"
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
            <span className="truncate">{t('watchNow')}</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              triggerDownload(title, 1);
            }}
            className="min-h-[36px] min-w-[34px] flex items-center justify-center rounded-lg bg-black/80 hover:bg-black text-white border border-white/15 transition-colors"
            title={t('downloadNow')}
            aria-label={t('downloadNow')}
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleWatchlist(title.id);
            }}
            className={`min-h-[36px] min-w-[34px] flex items-center justify-center rounded-lg border transition-colors ${
              isSaved
                ? 'bg-[#E50914]/25 border-[#E50914] text-white'
                : 'bg-black/80 hover:bg-black text-white border-white/15'
            }`}
            title={isSaved ? t('inWatchlist') : t('addToWatchlist')}
            aria-label={t('addToWatchlist')}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShareTarget(title);
            }}
            className="min-h-[36px] min-w-[34px] flex items-center justify-center rounded-lg bg-black/80 hover:bg-black text-white border border-white/15 transition-colors"
            title={t('shareMovie')}
            aria-label={t('shareMovie')}
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Clean unboxed metadata below poster */}
      <div className="p-3 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => setSelectedTitle(title)}
          className="text-left font-display text-sm font-semibold text-[var(--sf-text)] hover:text-[#E50914] transition-colors truncate"
        >
          {displayTitle}
        </button>
        <div className="flex items-center gap-1.5 text-xs text-[var(--sf-text-muted)] truncate">
          <span className="tabular-nums">{title.year}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{title.vjName}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{title.tags[0]}</span>
        </div>
      </div>
    </article>
  );
};
