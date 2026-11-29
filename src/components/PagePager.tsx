import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NAV_ORDER, RELATED_NAV } from '../i18n/translations';
import type { NavPage } from '../types';

export const PagePager: React.FC<{ current: NavPage }> = ({ current }) => {
  const { t, goBack, goNext, navigate } = useApp();
  const idx = NAV_ORDER.indexOf(current);
  const prevPage = idx >= 0 ? NAV_ORDER[(idx - 1 + NAV_ORDER.length) % NAV_ORDER.length] : 'home';
  const nextPage = idx >= 0 ? NAV_ORDER[(idx + 1) % NAV_ORDER.length] : 'explore';
  const related = RELATED_NAV[current] || ['home', 'explore', 'movies', 'help'];

  return (
    <section
      aria-label="Page Navigation"
      className="mt-12 border-t border-[var(--sf-border)] pt-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--sf-text)] hover:border-white/30 transition-colors min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('back')}: {t(`nav_${prevPage}`)}</span>
        </button>
        <button
          type="button"
          onClick={goNext}
          className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-4 py-2.5 text-sm font-semibold text-white transition-colors min-h-[44px]"
        >
          <span>{t('next')}: {t(`nav_${nextPage}`)}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-[var(--sf-text-muted)] mr-1">
          {t('relatedPages')}:
        </span>
        {related.map((rel) => (
          <button
            key={rel}
            type="button"
            onClick={() => navigate(rel)}
            className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2 text-xs font-medium text-[var(--sf-text-muted)] hover:text-[var(--sf-text)] hover:border-white/30 transition-colors min-h-[40px]"
          >
            {t(`nav_${rel}`)}
          </button>
        ))}
      </div>
    </section>
  );
};
