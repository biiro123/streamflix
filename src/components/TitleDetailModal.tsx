import React, { useState } from 'react';
import { Bookmark, Download, Lock, Play, Share2, Tv, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const TitleDetailModal: React.FC = () => {
  const {
    selectedTitle,
    setSelectedTitle,
    setShareTarget,
    titles,
    lang,
    t,
    openWatch,
    triggerDownload,
    toggleWatchlist,
    watchlist,
    hasActiveSubscription,
    isAdminLoggedIn,
  } = useApp();
  const [selectedSeasonIdx, setSelectedSeasonIdx] = useState(0);

  if (!selectedTitle) return null;

  const titleText = lang === 'fr' && selectedTitle.titleFr ? selectedTitle.titleFr : selectedTitle.title;
  const synopsisText = lang === 'fr' && selectedTitle.synopsisFr ? selectedTitle.synopsisFr : selectedTitle.synopsis;
  const isSaved = watchlist.includes(selectedTitle.id);

  const seasons = selectedTitle.seasons || [];
  const activeSeason = seasons[selectedSeasonIdx] || seasons[0];

  const related = titles
    .filter(
      (item) =>
        item.id !== selectedTitle.id &&
        (item.vjName === selectedTitle.vjName ||
          item.tags.some((tag) => selectedTitle.tags.includes(tag)))
    )
    .slice(0, 4);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative my-auto w-full max-w-4xl rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text)] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top Hero Image */}
        <div className="relative h-56 sm:h-72 shrink-0 bg-[#0D0D0D]">
          <img
            src={selectedTitle.backdropUrl || selectedTitle.posterUrl}
            alt={titleText}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--sf-surface)] via-black/45 to-black/20" />
          <button
            type="button"
            onClick={() => setSelectedTitle(null)}
            className="absolute top-4 right-4 min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full bg-black/70 hover:bg-black text-white border border-white/15"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="absolute bottom-4 left-6 right-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#E2E2E2] mb-1.5">
              <span
                className={
                  selectedTitle.isFree || isAdminLoggedIn
                    ? 'text-[#22C55E] font-semibold'
                    : 'text-[#E50914] font-semibold'
                }
              >
                {isAdminLoggedIn && !selectedTitle.isFree
                  ? t('adminFreeAccess')
                  : selectedTitle.isFree
                  ? t('freeBadge')
                  : t('paidBadge')}
              </span>
              <span>·</span>
              <span className="tabular-nums">{selectedTitle.year}</span>
              <span>·</span>
              <span>{selectedTitle.vjName}</span>
              <span>·</span>
              <span>{selectedTitle.duration}</span>
              <span>·</span>
              <span>{selectedTitle.ageRating}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">{titleText}</h2>
          </div>
        </div>

        {/* Scrollable Details */}
        <div className="p-6 overflow-y-auto space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                openWatch(
                  selectedTitle,
                  activeSeason?.episodes?.[0],
                  activeSeason?.seasonNumber
                )
              }
              className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-5 py-2.5 text-sm font-semibold text-white min-h-[44px]"
            >
              {selectedTitle.isFree || hasActiveSubscription || isAdminLoggedIn ? (
                <Play className="w-4 h-4 fill-current" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span>{t('watchNow')}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  selectedTitle,
                  selectedTitle.type === 'series' ? activeSeason?.seasonNumber || 1 : undefined
                )
              }
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-white/30 px-4 py-2.5 text-sm font-semibold min-h-[44px]"
            >
              <Download className="w-4 h-4 text-[#E50914]" />
              <span>
                {selectedTitle.type === 'series' && activeSeason
                  ? `${t('downloadNow')} (${t('season')} ${activeSeason.seasonNumber} · ${activeSeason.totalSizeMb} MB)`
                  : `${t('downloadNow')} (${selectedTitle.sizeMb} MB)`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => toggleWatchlist(selectedTitle.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold min-h-[44px] ${
                isSaved
                  ? 'border-[#E50914] bg-[#E50914]/15 text-[var(--sf-text)]'
                  : 'border-[var(--sf-border)] bg-[var(--sf-bg)] text-[var(--sf-text-muted)] hover:text-[var(--sf-text)]'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current text-[#E50914]' : ''}`} />
              <span>{isSaved ? t('inWatchlist') : t('addToWatchlist')}</span>
            </button>

            <button
              type="button"
              onClick={() => setShareTarget(selectedTitle)}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-[#E50914] px-4 py-2.5 text-sm font-semibold min-h-[44px]"
            >
              <Share2 className="w-4 h-4 text-[#E50914]" />
              <span>{t('shareMovie')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 space-y-3">
              <p className="text-sm sm:text-base text-[var(--sf-text)] leading-relaxed">{synopsisText}</p>
              <div className="text-xs text-[var(--sf-text-muted)] space-y-1 pt-2">
                <p>
                  <strong className="text-[var(--sf-text)]">Cast:</strong> {selectedTitle.cast.join(', ')}
                </p>
                <p>
                  <strong className="text-[var(--sf-text)]">Audio / VJ:</strong> {selectedTitle.language} · {selectedTitle.vjName}
                </p>
                <p>
                  <strong className="text-[var(--sf-text)]">{t('subtitles')}:</strong> {selectedTitle.subtitles.join(', ')}
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-bg)] p-4 text-xs space-y-2">
              <div className="font-semibold text-[var(--sf-text)]">Categories</div>
              <div className="text-[var(--sf-text-muted)]">{selectedTitle.tags.join(' · ')}</div>
              <div className="font-semibold text-[var(--sf-text)] pt-2">Views</div>
              <div className="font-mono-num text-[var(--sf-text-muted)]">{selectedTitle.views.toLocaleString()}</div>
            </div>
          </div>

          {/* Series Seasons & Episodes */}
          {selectedTitle.type === 'series' && seasons.length > 0 && (
            <div className="border-t border-[var(--sf-border)] pt-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-lg font-semibold flex items-center gap-2">
                  <Tv className="w-4 h-4 text-[#E50914]" />
                  <span>{t('seasons')} &amp; {t('episodes')}</span>
                </h3>
                <div className="flex items-center gap-2">
                  {seasons.map((s, idx) => (
                    <button
                      key={s.seasonNumber}
                      type="button"
                      onClick={() => setSelectedSeasonIdx(idx)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        selectedSeasonIdx === idx
                          ? 'bg-[#E50914] text-white'
                          : 'border border-[var(--sf-border)] bg-[var(--sf-bg)] text-[var(--sf-text-muted)]'
                      }`}
                    >
                      {t('season')} {s.seasonNumber}
                    </button>
                  ))}
                </div>
              </div>

              {activeSeason && (
                <div className="space-y-2">
                  {activeSeason.episodes.map((ep) => (
                    <div
                      key={ep.id}
                      className="flex items-center justify-between gap-4 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-bg)] p-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">
                          {t('episode')} {ep.episodeNumber}: {lang === 'fr' && ep.titleFr ? ep.titleFr : ep.title}
                        </div>
                        <div className="text-xs text-[var(--sf-text-muted)] tabular-nums">
                          {ep.duration} · {ep.sizeMb} MB
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openWatch(selectedTitle, ep, activeSeason.seasonNumber)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-3.5 py-2 text-xs font-semibold text-white shrink-0 min-h-[40px]"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{t('watchNow')}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Related Titles */}
          {related.length > 0 && (
            <div className="border-t border-[var(--sf-border)] pt-5">
              <h3 className="font-display text-base font-semibold mb-3">{t('relatedTitles')}</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {related.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => setSelectedTitle(rel)}
                    className="text-left rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] p-2 hover:border-[#E50914] transition-colors"
                  >
                    <div className="aspect-[3/4] rounded overflow-hidden mb-2 bg-[#141414]">
                      <img
                        src={rel.posterUrl}
                        alt={rel.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="text-xs font-semibold truncate">
                      {lang === 'fr' && rel.titleFr ? rel.titleFr : rel.title}
                    </div>
                    <div className="text-[11px] text-[var(--sf-text-muted)] truncate">
                      {rel.vjName} · {rel.year}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
