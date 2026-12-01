import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Download,
  KeyRound,
  Lock,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  Shield,
  Tag,
  Ticket,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  persistBannerToFirestore,
  persistDiscountCodeToFirestore,
  persistTicketToFirestore,
} from '../../firebase';
import type {
  AdminOverviewData,
  CannedReply,
  ChatMessage,
  DiscountCode,
  MarketingBanner,
  MarketingCampaign,
  StaffRole,
  StaffUser,
  SupportTicket,
} from '../../types';

// ==================== 1. ANALYTICS & REPORTS MODULE ====================
export const AnalyticsModule: React.FC<{
  overview: AdminOverviewData;
  onExportCsv: () => void;
}> = ({ overview, onExportCsv }) => {
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const multiplier = range === '7d' ? 0.35 : range === '90d' ? 2.4 : 1;

  const watchHours = Math.round(overview.analytics.totalWatchHours * multiplier);
  const bandwidthGb = Math.max(10, Math.round(overview.analytics.bandwidthUsedGb * multiplier));
  const trend = overview.analytics.subscriberTrend;
  const maxTrend = Math.max(...trend.map((t) => t.count), 10);

  // Build SVG polyline points for Subscriber Trend area chart
  const svgWidth = 420;
  const svgHeight = 148;
  const points = trend.map((pt, i) => {
    const x = trend.length > 1 ? 20 + (i / (trend.length - 1)) * (svgWidth - 40) : svgWidth / 2;
    const y = svgHeight - 24 - (pt.count / maxTrend) * (svgHeight - 44);
    return { x, y, label: pt.label, count: pt.count };
  });
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${svgHeight - 18} L ${points[0].x.toFixed(1)} ${svgHeight - 18} Z`
      : '';

  const breakdown = overview.analytics.deviceBandwidthBreakdown;
  let cumulative = 0;
  const donutRadius = 42;
  const circumference = 2 * Math.PI * donutRadius;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-xl font-bold">Analytics &amp; Reports</h2>
            <span className="inline-flex items-center gap-1.5 rounded bg-[#22C55E]/15 px-2 py-0.5 text-[11px] font-semibold text-[#22C55E]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
              Live Active
            </span>
          </div>
          <p className="text-xs text-[var(--sf-text-muted)]">
            Real-time viewing trends, completion rates, subscriber growth, and device bandwidth.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as '7d' | '30d' | '90d')}
            className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2 text-xs font-semibold"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
          </select>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] hover:border-[#E50914] px-3 py-2 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5 text-[#E50914]" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Total Watch Time</div>
          <div className="flex items-baseline justify-between mt-1.5">
            <span className="font-mono-num text-2xl font-bold">{watchHours.toLocaleString()}h</span>
            <span className="text-[11px] font-semibold text-[#22C55E]">Live +12%</span>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Avg. Completion Rate</div>
          <div className="flex items-baseline justify-between mt-1.5">
            <span className="font-mono-num text-2xl font-bold">{overview.analytics.avgCompletionRate}%</span>
            <span className="text-[11px] font-semibold text-[#22C55E]">+5 pp</span>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Active Streams Now</div>
          <div className="flex items-baseline justify-between mt-1.5">
            <span className="font-mono-num text-2xl font-bold text-[#38BDF8]">
              {overview.metrics.concurrentStreams}
            </span>
            <span className="text-[11px] font-semibold text-[#F59E0B]">
              {overview.analytics.atRiskChurnCount} Churn Risk
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Bandwidth Used</div>
          <div className="flex items-baseline justify-between mt-1.5">
            <span className="font-mono-num text-2xl font-bold">{bandwidthGb} GB</span>
            <span className="text-[11px] font-semibold text-[#38BDF8]">CDN Active</span>
          </div>
        </div>
      </div>

      {/* Middle Row: Most Watched + Completion by Type */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
          <h3 className="font-display text-sm font-bold">Most Watched Titles (by views)</h3>
          <div className="space-y-2.5">
            {overview.topTitles.slice(0, 5).map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono-num text-[var(--sf-text-muted)] w-4">{idx + 1}</span>
                  {item.posterUrl && (
                    <img
                      src={item.posterUrl}
                      alt={item.title}
                      className="w-7 h-9 rounded object-cover shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{item.title}</div>
                    <div className="text-[11px] text-[var(--sf-text-muted)] truncate">
                      {item.vjName} · {item.type.toUpperCase()}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num font-bold shrink-0">
                  {Math.round(item.views * multiplier).toLocaleString()} views
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-4">
          <h3 className="font-display text-sm font-bold">Completion Rate by Content Type</h3>
          <div className="space-y-3.5">
            {overview.analytics.completionByType.map((row) => (
              <div key={row.label} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span>{row.label}</span>
                  <span className="font-mono-num font-semibold">{row.percent}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-[var(--sf-bg)] overflow-hidden border border-[var(--sf-border)]">
                  <div className="h-full bg-[#E50914] rounded-full transition-all duration-300" style={{ width: `${row.percent}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Interactive Subscriber Trend Area Chart + Device Donut Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold">Subscriber Trend (Live)</h3>
            <span className="font-mono-num text-xs font-semibold text-[#22C55E]">
              {hoveredIdx !== null && points[hoveredIdx]
                ? `${points[hoveredIdx].label}: ${points[hoveredIdx].count} active`
                : `Now: ${points[points.length - 1]?.count ?? 0} active`}
            </span>
          </div>
          <div className="w-full overflow-hidden">
            <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-40">
              <defs>
                <linearGradient id="sfTrendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E50914" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#E50914" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {areaPath && <path d={areaPath} fill="url(#sfTrendGrad)" />}
              {linePath && <path d={linePath} fill="none" stroke="#E50914" strokeWidth="2.5" />}
              {points.map((p, idx) => (
                <g
                  key={p.label}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={hoveredIdx === idx ? '5.5' : '3.5'}
                    fill={hoveredIdx === idx ? '#22C55E' : '#E50914'}
                    stroke="#fff"
                    strokeWidth="1.2"
                  />
                  <text
                    x={p.x}
                    y={Math.max(12, p.y - 8)}
                    textAnchor="middle"
                    fill={hoveredIdx === idx ? '#FFFFFF' : '#9CA3AF'}
                    fontSize="10"
                    fontWeight={hoveredIdx === idx ? '700' : '500'}
                  >
                    {p.count}
                  </text>
                  <text
                    x={p.x}
                    y={svgHeight - 3}
                    textAnchor="middle"
                    fill="#9CA3AF"
                    fontSize="10"
                  >
                    {p.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
          <h3 className="font-display text-sm font-bold">Device &amp; Bandwidth Usage</h3>
          <div className="flex flex-wrap items-center gap-6 pt-2">
            <div className="relative w-32 h-32 shrink-0">
              <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
                {breakdown.map((slice) => {
                  const dash = (slice.percent / 100) * circumference;
                  const offset = -((cumulative / 100) * circumference);
                  cumulative += slice.percent;
                  return (
                    <circle
                      key={slice.label}
                      cx="55"
                      cy="55"
                      r={donutRadius}
                      fill="transparent"
                      stroke={slice.color}
                      strokeWidth="12"
                      strokeDasharray={`${dash} ${circumference}`}
                      strokeDashoffset={offset}
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono-num text-sm font-bold">{bandwidthGb} GB</span>
                <span className="text-[10px] text-[var(--sf-text-muted)]">Live</span>
              </div>
            </div>

            <div className="flex-1 min-w-[160px] space-y-2 text-xs">
              {breakdown.map((slice) => (
                <div key={slice.label} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: slice.color }} />
                    <span>{slice.label}</span>
                  </div>
                  <span className="font-mono-num font-semibold">{slice.percent}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==================== 2. MARKETING & PROMOTIONS MODULE ====================
export const MarketingModule: React.FC<{
  adminToken: string;
  banners: MarketingBanner[];
  discountCodes: DiscountCode[];
  campaigns: MarketingCampaign[];
  onRefresh: () => Promise<void>;
  onRefreshPublic: () => Promise<void>;
  showToast: (msg: string) => void;
}> = ({ adminToken, banners, discountCodes, campaigns, onRefresh, onRefreshPublic, showToast }) => {
  const [subTab, setSubTab] = useState<'overview' | 'banners' | 'discounts' | 'notifications' | 'campaigns'>(
    'overview'
  );
  const [notifAudience, setNotifAudience] = useState('All Active Subscribers');
  const [notifTitle, setNotifTitle] = useState('New VJ Releases Now Streaming');
  const [notifMsg, setNotifMsg] = useState('Watch the latest French & English VJ movies on StreamFlix!');
  const [showPreview, setShowPreview] = useState(false);

  // Create Banner form
  const [banTitle, setBanTitle] = useState('');
  const [banSubtitle, setBanSubtitle] = useState('');
  const [banImage, setBanImage] = useState('/src/assets/images/hero_showcase_banner_1795980291676.jpg');

  // Create Discount form
  const [discCode, setDiscCode] = useState('');
  const [discPct, setDiscPct] = useState(15);
  const [discMax, setDiscMax] = useState(500);
  const [discExpires, setDiscExpires] = useState('2027-06-30');

  // Create Campaign modal/form
  const [showCampaignForm, setShowCampaignForm] = useState(false);
  const [cmpName, setCmpName] = useState('');
  const [cmpChannel, setCmpChannel] = useState('In-App Banner + Push');

  const totalDiscountsUsed = discountCodes.reduce((a, b) => a + b.usageCount, 0);
  const totalReach = campaigns.reduce((a, b) => a + b.reach, 0);
  const totalConversions = campaigns.reduce((a, b) => a + b.conversions, 0);
  const activeBanner = banners.find((b) => b.active) || banners[0];

  const sendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        title: notifTitle,
        message: notifMsg,
        audience: notifAudience,
        type: 'promo',
      }),
    });
    if (res.ok) {
      showToast(`Notification sent to ${notifAudience}!`);
      await onRefreshPublic();
    }
  };

  const createBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/marketing/banners', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ title: banTitle, subtitle: banSubtitle, imageUrl: banImage, active: true }),
    });
    const data = await res.json();
    if (res.ok && data.banner) {
      persistBannerToFirestore(data.banner).catch(() => {});
      setBanTitle('');
      setBanSubtitle('');
      showToast('Promotional banner added!');
      await Promise.all([onRefresh(), onRefreshPublic()]);
    }
  };

  const toggleBanner = async (banner: MarketingBanner) => {
    const res = await fetch(`/api/admin/marketing/banners/${banner.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ active: !banner.active }),
    });
    const data = await res.json();
    if (res.ok && data.banner) {
      persistBannerToFirestore(data.banner).catch(() => {});
      await Promise.all([onRefresh(), onRefreshPublic()]);
    }
  };

  const createDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/marketing/discounts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        code: discCode,
        discountPercent: discPct,
        maxUses: discMax,
        expiresAt: discExpires,
      }),
    });
    const data = await res.json();
    if (res.ok && data.discount) {
      persistDiscountCodeToFirestore(data.discount).catch(() => {});
      setDiscCode('');
      showToast(`Discount code ${data.discount.code} created!`);
      await onRefresh();
    } else {
      showToast(data.error || 'Could not create discount code.');
    }
  };

  const toggleDiscount = async (d: DiscountCode) => {
    const res = await fetch(`/api/admin/marketing/discounts/${d.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ active: !d.active }),
    });
    const data = await res.json();
    if (res.ok && data.discount) {
      persistDiscountCodeToFirestore(data.discount).catch(() => {});
      await onRefresh();
    }
  };

  const createCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/marketing/campaigns', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ name: cmpName, channel: cmpChannel }),
    });
    if (res.ok) {
      setCmpName('');
      setShowCampaignForm(false);
      showToast('Campaign launched!');
      await onRefresh();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Marketing &amp; Promotions</h2>
          <p className="text-xs text-[var(--sf-text-muted)]">
            Create campaigns, manage storefront banners, discount codes, and targeted notifications.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCampaignForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-3.5 py-2 text-xs font-semibold text-white min-h-[38px]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create Campaign</span>
        </button>
      </div>

      {/* Sub-navigation pills */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--sf-border)] pb-3">
        {(
          [
            ['overview', 'Overview'],
            ['banners', 'Banners'],
            ['discounts', 'Discount Codes'],
            ['notifications', 'Notifications'],
            ['campaigns', 'Campaigns'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              subTab === id
                ? 'bg-[#E50914] text-white'
                : 'border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text-muted)] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {showCampaignForm && (
        <form
          onSubmit={createCampaign}
          className="rounded-xl border border-[#E50914]/40 bg-[var(--sf-surface)] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div>
            <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Campaign Name</label>
            <input
              type="text"
              required
              value={cmpName}
              onChange={(e) => setCmpName(e.target.value)}
              placeholder="VJ Weekend Premiere"
              className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Channel</label>
            <input
              type="text"
              value={cmpChannel}
              onChange={(e) => setCmpChannel(e.target.value)}
              className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-[#E50914] px-4 py-2 text-xs font-semibold text-white min-h-[38px]"
          >
            Launch Campaign
          </button>
        </form>
      )}

      {/* 4 Marketing KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Active Campaigns</div>
          <div className="font-mono-num text-2xl font-bold mt-1">
            {campaigns.filter((c) => c.status === 'active').length}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Total Discounts Used</div>
          <div className="font-mono-num text-2xl font-bold mt-1">{totalDiscountsUsed.toLocaleString()}</div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Conversions</div>
          <div className="flex items-baseline justify-between mt-1">
            <span className="font-mono-num text-2xl font-bold text-[#22C55E]">{totalConversions}</span>
            <span className="text-[11px] font-semibold text-[#22C55E]">12.6%</span>
          </div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Customer Reach</div>
          <div className="font-mono-num text-2xl font-bold mt-1">{totalReach.toLocaleString()}</div>
        </div>
      </div>

      {(subTab === 'overview' || subTab === 'banners') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Active Banners */}
          <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">Active Banners</h3>
              <button
                type="button"
                onClick={() => setSubTab('banners')}
                className="text-xs text-[#E50914] font-semibold hover:underline"
              >
                Manage All ({banners.length})
              </button>
            </div>
            {activeBanner && (
              <div className="relative h-40 rounded-xl overflow-hidden border border-[var(--sf-border)]">
                <img
                  src={activeBanner.imageUrl}
                  alt={activeBanner.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-4 flex flex-col justify-end">
                  <div className="font-display font-bold text-base text-white">{activeBanner.title}</div>
                  <div className="text-xs text-[#D4D4D4]">{activeBanner.subtitle}</div>
                </div>
              </div>
            )}
            {subTab === 'banners' && (
              <div className="space-y-3 pt-2">
                {banners.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{b.title}</div>
                      <div className="text-[11px] text-[var(--sf-text-muted)] truncate">{b.subtitle}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleBanner(b)}
                      className={`rounded px-2.5 py-1 font-semibold ${
                        b.active ? 'bg-[#22C55E] text-black' : 'border border-[var(--sf-border)]'
                      }`}
                    >
                      {b.active ? 'Active' : 'Paused'}
                    </button>
                  </div>
                ))}
                <form onSubmit={createBanner} className="space-y-2 pt-2 border-t border-[var(--sf-border)]">
                  <input
                    type="text"
                    required
                    value={banTitle}
                    onChange={(e) => setBanTitle(e.target.value)}
                    placeholder="New Banner Title"
                    className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={banSubtitle}
                    onChange={(e) => setBanSubtitle(e.target.value)}
                    placeholder="Banner Subtitle"
                    className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={banImage}
                    onChange={(e) => setBanImage(e.target.value)}
                    placeholder="Banner Image URL"
                    className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#E50914] px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    + Add Promotional Banner
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Discount Codes */}
          <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold flex items-center gap-1.5">
                <Tag className="w-4 h-4 text-[#E50914]" />
                <span>Discount Codes</span>
              </h3>
              <button
                type="button"
                onClick={() => setSubTab('discounts')}
                className="text-xs text-[#E50914] font-semibold hover:underline"
              >
                View All ({discountCodes.length})
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--sf-border)] text-[var(--sf-text-muted)]">
                  <tr>
                    <th className="py-2 pr-2">Code</th>
                    <th className="py-2 pr-2">Discount</th>
                    <th className="py-2 pr-2">Usage</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sf-border)]">
                  {discountCodes.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2 pr-2 font-mono-num font-bold">{d.code}</td>
                      <td className="py-2 pr-2">{d.discountPercent}% off</td>
                      <td className="py-2 pr-2 font-mono-num">
                        {d.usageCount} / {d.maxUses}
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          onClick={() => toggleDiscount(d)}
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            d.active ? 'bg-[#22C55E]/20 text-[#22C55E]' : 'bg-white/10 text-[var(--sf-text-muted)]'
                          }`}
                        >
                          {d.active ? 'Active' : 'Disabled'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'discounts' && (
        <form
          onSubmit={createDiscount}
          className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Promo Code</label>
            <input
              type="text"
              required
              value={discCode}
              onChange={(e) => setDiscCode(e.target.value.toUpperCase())}
              placeholder="VIP30"
              className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm uppercase font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Discount %</label>
            <input
              type="number"
              min={1}
              max={95}
              value={discPct}
              onChange={(e) => setDiscPct(Number(e.target.value))}
              className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Max Uses</label>
            <input
              type="number"
              min={1}
              value={discMax}
              onChange={(e) => setDiscMax(Number(e.target.value))}
              className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Expires</label>
            <input
              type="date"
              value={discExpires}
              onChange={(e) => setDiscExpires(e.target.value)}
              className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-[#E50914] px-4 py-2 text-xs font-semibold text-white min-h-[38px]"
          >
            + Add Code
          </button>
        </form>
      )}

      {subTab === 'campaigns' && (
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--sf-border)] text-[var(--sf-text-muted)]">
              <tr>
                <th className="p-3">Campaign</th>
                <th className="p-3">Channel</th>
                <th className="p-3">Status</th>
                <th className="p-3">Reach</th>
                <th className="p-3">Conversions</th>
                <th className="p-3">Window</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sf-border)]">
              {campaigns.map((c) => (
                <tr key={c.id}>
                  <td className="p-3 font-semibold">{c.name}</td>
                  <td className="p-3 text-[var(--sf-text-muted)]">{c.channel}</td>
                  <td className="p-3 capitalize text-[#22C55E] font-semibold">{c.status}</td>
                  <td className="p-3 font-mono-num">{c.reach.toLocaleString()}</td>
                  <td className="p-3 font-mono-num">{c.conversions}</td>
                  <td className="p-3 font-mono-num text-[var(--sf-text-muted)]">
                    {c.startDate} → {c.endDate}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Targeted Send Notifications Box */}
      {(subTab === 'overview' || subTab === 'notifications') && (
        <form
          onSubmit={sendNotification}
          className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#E50914]" />
            <h3 className="font-display text-sm font-bold">Send Notifications</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Audience</label>
              <select
                value={notifAudience}
                onChange={(e) => setNotifAudience(e.target.value)}
                className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
              >
                <option value="All Active Subscribers">All Active Subscribers</option>
                <option value="Expired / Churn Risk">Expired / Churn Risk</option>
                <option value="Free Tier Users">Free Tier Users</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Notification Title</label>
              <input
                type="text"
                required
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-2 flex gap-2 items-end">
              <div className="flex-1">
                <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Message</label>
                <input
                  type="text"
                  required
                  value={notifMsg}
                  onChange={(e) => setNotifMsg(e.target.value)}
                  className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs font-semibold min-h-[34px]"
              >
                Preview
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-3.5 py-2 text-xs font-semibold text-white min-h-[34px]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </div>
          </div>
          {showPreview && (
            <div className="rounded-lg border border-[#E50914]/40 bg-[var(--sf-bg)] p-3 text-xs space-y-1">
              <div className="text-[11px] text-[var(--sf-text-muted)]">Preview for: {notifAudience}</div>
              <div className="font-bold">{notifTitle}</div>
              <div className="text-[var(--sf-text-muted)]">{notifMsg}</div>
            </div>
          )}
        </form>
      )}
    </div>
  );
};

// ==================== 3. CUSTOMER SUPPORT MODULE ====================
export const SupportModule: React.FC<{
  adminToken: string;
  tickets: SupportTicket[];
  cannedReplies: CannedReply[];
  chatMessages: ChatMessage[];
  subscribers?: Array<{ id: string; fullName: string; email: string; username?: string }>;
  initialChatTargetUserId?: string | null;
  onSelectChatTarget?: (userId: string | null) => void;
  onRefresh: () => Promise<void>;
  onSendChatReply: (text: string, recipientUserId?: string | null) => Promise<void>;
  showToast: (msg: string) => void;
}> = ({
  adminToken,
  tickets,
  cannedReplies,
  chatMessages,
  subscribers = [],
  initialChatTargetUserId = null,
  onSelectChatTarget,
  onRefresh,
  onSendChatReply,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<'tickets' | 'sla' | 'canned' | 'chat'>(
    initialChatTargetUserId ? 'chat' : 'tickets'
  );
  const [selectedSubId, setSelectedSubId] = useState<string | null>(initialChatTargetUserId);
  const [chatSubFilter, setChatSubFilter] = useState('');

  React.useEffect(() => {
    if (initialChatTargetUserId) {
      setSelectedSubId(initialChatTargetUserId);
      setSubTab('chat');
    }
  }, [initialChatTargetUserId]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'sla'>('newest');

  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState<SupportTicket['status']>('in_progress');

  const [showNewTicket, setShowNewTicket] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newCat, setNewCat] = useState<SupportTicket['category']>('Streaming');

  const [chatText, setChatText] = useState('');

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...tickets]
      .filter((t) => {
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (catFilter !== 'all' && t.category !== catFilter) return false;
        if (q) {
          return (
            t.ticketNumber.toLowerCase().includes(q) ||
            t.customerName.toLowerCase().includes(q) ||
            t.customerEmail.toLowerCase().includes(q) ||
            t.subject.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) =>
        sortBy === 'sla'
          ? a.slaHoursLeft - b.slaHoursLeft
          : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }, [tickets, search, statusFilter, catFilter, sortBy]);

  const openCount = tickets.filter((t) => t.status === 'open').length;
  const inProgressCount = tickets.filter((t) => t.status === 'in_progress').length;
  const waitingCount = tickets.filter((t) => t.status === 'waiting').length;
  const resolvedCount = tickets.filter((t) => t.status === 'resolved').length;

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/support/tickets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        customerName: newName,
        customerEmail: newEmail,
        subject: newSubject,
        category: newCat,
      }),
    });
    const data = await res.json();
    if (res.ok && data.ticket) {
      persistTicketToFirestore(data.ticket).catch(() => {});
      setNewName('');
      setNewEmail('');
      setNewSubject('');
      setShowNewTicket(false);
      showToast(`Ticket ${data.ticket.ticketNumber} created.`);
      await onRefresh();
    }
  };

  const updateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket) return;
    const res = await fetch(`/api/admin/support/tickets/${selectedTicket.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: replyStatus, replyText }),
    });
    const data = await res.json();
    if (res.ok && data.ticket) {
      persistTicketToFirestore(data.ticket).catch(() => {});
      setSelectedTicket(data.ticket);
      setReplyText('');
      showToast(`Ticket ${data.ticket.ticketNumber} updated.`);
      await onRefresh();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Customer Support</h2>
          <p className="text-xs text-[var(--sf-text-muted)]">
            Manage customer enquiries, password reset requests, SLA timers, and live support chat.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewTicket((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-3.5 py-2 text-xs font-semibold text-white min-h-[38px]"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Ticket</span>
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--sf-border)] pb-3">
        {(
          [
            ['tickets', 'Tickets'],
            ['sla', 'SLA & Performance'],
            ['canned', 'Canned Replies'],
            ['chat', 'Live Chat Inbox'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              subTab === id
                ? 'bg-[#E50914] text-white'
                : 'border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text-muted)] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {showNewTicket && (
        <form
          onSubmit={createTicket}
          className="rounded-xl border border-[#E50914]/40 bg-[var(--sf-surface)] p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Customer Name</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Email</label>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Subject</label>
            <input
              type="text"
              required
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Category</label>
            <select
              value={newCat}
              onChange={(e) => setNewCat(e.target.value as SupportTicket['category'])}
              className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
            >
              <option value="Streaming">Streaming</option>
              <option value="Downloads">Downloads</option>
              <option value="Payments">Payments</option>
              <option value="Account & Devices">Account &amp; Devices</option>
              <option value="Password Reset">Password Reset</option>
            </select>
          </div>
          <button type="submit" className="rounded-lg bg-[#E50914] px-4 py-2 text-xs font-semibold text-white">
            Create Ticket
          </button>
        </form>
      )}

      {/* 5 Support KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3.5">
          <div className="text-[11px] text-[var(--sf-text-muted)]">Open Tickets</div>
          <div className="font-mono-num text-xl font-bold text-[#E50914] mt-1">{openCount}</div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3.5">
          <div className="text-[11px] text-[var(--sf-text-muted)]">In Progress</div>
          <div className="font-mono-num text-xl font-bold text-[#38BDF8] mt-1">{inProgressCount}</div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3.5">
          <div className="text-[11px] text-[var(--sf-text-muted)]">Waiting on Customer</div>
          <div className="font-mono-num text-xl font-bold text-[#F59E0B] mt-1">{waitingCount}</div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3.5">
          <div className="text-[11px] text-[var(--sf-text-muted)]">Resolved</div>
          <div className="font-mono-num text-xl font-bold text-[#22C55E] mt-1">{resolvedCount}</div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-3.5">
          <div className="text-[11px] text-[var(--sf-text-muted)]">Avg. Response Time</div>
          <div className="font-mono-num text-xl font-bold mt-1">2h 18m</div>
        </div>
      </div>

      {subTab === 'tickets' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tickets (name, email, #)..."
              className="sm:col-span-2 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2 text-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting">Waiting</option>
              <option value="resolved">Resolved</option>
            </select>
            <div className="flex gap-2">
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="flex-1 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2 text-xs"
              >
                <option value="all">All Categories</option>
                <option value="Downloads">Downloads</option>
                <option value="Payments">Payments</option>
                <option value="Account & Devices">Account &amp; Devices</option>
                <option value="Streaming">Streaming</option>
                <option value="Password Reset">Password Reset</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'newest' | 'sla')}
                className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-2.5 py-2 text-xs"
              >
                <option value="newest">Newest</option>
                <option value="sla">SLA Urgent</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--sf-border)] text-[var(--sf-text-muted)]">
                <tr>
                  <th className="p-3">#</th>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Subject</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">SLA</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--sf-border)]">
                {filteredTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-white/5">
                    <td className="p-3 font-mono-num font-bold">{t.ticketNumber}</td>
                    <td className="p-3">
                      <div className="font-semibold">{t.customerName}</div>
                      <div className="text-[11px] text-[var(--sf-text-muted)]">{t.customerEmail}</div>
                    </td>
                    <td className="p-3 max-w-xs truncate">{t.subject}</td>
                    <td className="p-3 text-[var(--sf-text-muted)]">{t.category}</td>
                    <td className="p-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold capitalize ${
                          t.status === 'resolved'
                            ? 'bg-[#22C55E]/20 text-[#22C55E]'
                            : t.status === 'open'
                            ? 'bg-[#E50914]/20 text-[#E50914]'
                            : t.status === 'in_progress'
                            ? 'bg-[#38BDF8]/20 text-[#38BDF8]'
                            : 'bg-[#F59E0B]/20 text-[#F59E0B]'
                        }`}
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-3 font-mono-num">
                      {t.status === 'resolved' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                      ) : (
                        <span className={t.slaHoursLeft <= 4 ? 'text-[#E50914] font-semibold' : 'text-[var(--sf-text-muted)]'}>
                          {t.slaHoursLeft}h left
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTicket(t);
                          setReplyStatus(t.status);
                          setReplyText('');
                        }}
                        className="rounded border border-[var(--sf-border)] hover:border-[#E50914] px-2.5 py-1 text-[11px] font-semibold"
                      >
                        Reply / Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selectedTicket && (
            <form
              onSubmit={updateTicket}
              className="rounded-xl border border-[#E50914]/40 bg-[var(--sf-surface)] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-sm">
                    {selectedTicket.ticketNumber} · {selectedTicket.subject}
                  </h3>
                  <div className="text-xs text-[var(--sf-text-muted)]">
                    {selectedTicket.customerName} ({selectedTicket.customerEmail})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTicket(null)}
                  className="text-xs text-[var(--sf-text-muted)] hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] p-3 space-y-2 text-xs">
                {selectedTicket.messages.map((m) => (
                  <div key={m.id}>
                    <strong className={m.senderRole === 'admin' ? 'text-[#22C55E]' : 'text-[#E50914]'}>
                      {m.senderName}:
                    </strong>{' '}
                    <span>{m.text}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {cannedReplies.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setReplyText(c.text)}
                    className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-[#E50914] px-2.5 py-1 text-[11px]"
                  >
                    + {c.title}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type reply to customer..."
                    className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <select
                    value={replyStatus}
                    onChange={(e) => setReplyStatus(e.target.value as SupportTicket['status'])}
                    className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-2.5 py-2 text-xs"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="waiting">Waiting</option>
                    <option value="resolved">Resolved</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#E50914] px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    Save
                  </button>
                </div>
              </div>
            </form>
          )}
        </>
      )}

      {subTab === 'sla' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#E50914]" />
              <span>SLA Compliance Targets</span>
            </h3>
            <div className="text-xs space-y-2 text-[var(--sf-text-muted)]">
              <div className="flex justify-between">
                <span>Password Resets &amp; Account Lockouts</span>
                <strong className="text-[#22C55E]">Under 2 hours (98% met)</strong>
              </div>
              <div className="flex justify-between">
                <span>Mobile Money &amp; Card Payments</span>
                <strong className="text-[#22C55E]">Under 4 hours (95% met)</strong>
              </div>
              <div className="flex justify-between">
                <span>Offline Downloads &amp; Streaming Quality</span>
                <strong className="text-[#38BDF8]">Under 6 hours (94% met)</strong>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#F59E0B]" />
              <span>Support Coverage Schedule</span>
            </h3>
            <p className="text-xs text-[var(--sf-text-muted)] leading-relaxed">
              Monday – Saturday live agent response within 24 hours on business days. Automated 6-digit password reset codes are logged directly into the Tickets table above for immediate verification.
            </p>
          </div>
        </div>
      )}

      {subTab === 'canned' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {cannedReplies.map((c) => (
            <div key={c.id} className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-sm">{c.title}</span>
                <span className="text-[11px] text-[#E50914] font-semibold">{c.category}</span>
              </div>
              <p className="text-xs text-[var(--sf-text-muted)]">{c.text}</p>
            </div>
          ))}
        </div>
      )}

      {subTab === 'chat' && (() => {
        const activeTargetSub = selectedSubId
          ? subscribers.find((s) => s.id === selectedSubId) || null
          : null;
        const activeThreadId = selectedSubId ? `user-${selectedSubId}` : 'public-support';
        const threadMessages = chatMessages.filter((m) =>
          selectedSubId
            ? m.sessionId === activeThreadId ||
              m.recipientUserId === selectedSubId ||
              m.senderUserId === selectedSubId
            : m.sessionId === 'public-support'
        );
        const filteredChatSubs = subscribers.filter((s) => {
          const q = chatSubFilter.trim().toLowerCase();
          if (!q) return true;
          return (
            s.fullName.toLowerCase().includes(q) ||
            s.email.toLowerCase().includes(q) ||
            (s.username && s.username.toLowerCase().includes(q))
          );
        });
        const selectTarget = async (subId: string | null) => {
          setSelectedSubId(subId);
          onSelectChatTarget?.(subId);
          try {
            await fetch('/api/chat/read', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${adminToken}`,
              },
              body: JSON.stringify({ sessionId: subId ? `user-${subId}` : 'public-support' }),
            });
          } catch {
            // ignore
          }
        };

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Intended Subscriber Selector */}
            <div className="lg:col-span-4 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xs font-bold uppercase tracking-wide text-[var(--sf-text-muted)]">
                  Select Recipient
                </h3>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#22C55E]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                  Live
                </span>
              </div>
              <input
                type="text"
                value={chatSubFilter}
                onChange={(e) => setChatSubFilter(e.target.value)}
                placeholder="Search subscriber..."
                className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-1.5 text-xs"
              />
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                <button
                  type="button"
                  onClick={() => selectTarget(null)}
                  className={`w-full text-left rounded-lg border px-3 py-2 text-xs transition-colors ${
                    !selectedSubId
                      ? 'border-[#E50914] bg-[#E50914]/15 font-semibold'
                      : 'border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-white/30'
                  }`}
                >
                  <div>Public Support Channel</div>
                  <div className="text-[11px] text-[var(--sf-text-muted)]">Broadcast &amp; visitor inquiries</div>
                </button>
                {filteredChatSubs.map((sub) => {
                  const subThreadId = `user-${sub.id}`;
                  const subUnread = chatMessages.filter(
                    (m) => m.senderRole === 'customer' && !m.read && m.sessionId === subThreadId
                  ).length;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => selectTarget(sub.id)}
                      className={`w-full text-left rounded-lg border px-3 py-2 text-xs transition-colors flex items-center justify-between gap-2 ${
                        selectedSubId === sub.id
                          ? 'border-[#E50914] bg-[#E50914]/15 font-semibold'
                          : 'border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-white/30'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate">{sub.fullName}</div>
                        <div className="text-[11px] text-[var(--sf-text-muted)] truncate">
                          {sub.username ? `@${sub.username} · ` : ''}
                          {sub.email}
                        </div>
                      </div>
                      {subUnread > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#E50914] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {subUnread}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active 2-Way Live Conversation */}
            <div className="lg:col-span-8 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#E50914]" />
                  <span>
                    {activeTargetSub
                      ? `Direct Chat: ${activeTargetSub.fullName} (${activeTargetSub.email})`
                      : 'Public Live Chat Inbox'}
                  </span>
                </h3>
                <span className="text-[11px] text-[#22C55E] font-semibold">
                  2-Way Instant Delivery
                </span>
              </div>
              <div className="h-56 overflow-y-auto rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] p-3 space-y-2 text-xs">
                {threadMessages.length === 0 ? (
                  <div className="text-[var(--sf-text-muted)] text-center py-12">
                    {activeTargetSub
                      ? `No messages with ${activeTargetSub.fullName} yet. Send the first direct message below.`
                      : 'No public messages yet.'}
                  </div>
                ) : (
                  threadMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${m.senderRole === 'admin' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-lg px-3 py-2 ${
                          m.senderRole === 'admin'
                            ? 'bg-[#E50914] text-white'
                            : 'bg-[var(--sf-surface)] border border-[var(--sf-border)]'
                        }`}
                      >
                        <div className="text-[10px] font-semibold opacity-80 mb-0.5">
                          {m.senderName} · {new Date(m.createdAt).toLocaleTimeString()}
                        </div>
                        <div>{m.text}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!chatText.trim()) return;
                  await onSendChatReply(chatText, selectedSubId);
                  setChatText('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder={
                    activeTargetSub
                      ? `Send direct message to ${activeTargetSub.fullName}...`
                      : 'Message public support channel as StreamFlix Admin...'
                  }
                  className="flex-1 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                />
                <button type="submit" className="rounded-lg bg-[#E50914] px-4 py-2 text-xs font-semibold text-white">
                  Send
                </button>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

// ==================== 4. ADMINISTRATION & SECURITY MODULE (3 FULL-ACCESS PERSONNEL) ====================
export const AdministrationSecurityModule: React.FC<{
  adminToken: string;
  staffUsers: StaffUser[];
  rolePermissions: Record<string, string[]>;
  allPermissions: string[];
  fullAccessCount: number;
  maxFullAccess: number;
  auditLogs: AdminOverviewData['auditLogs'];
  onRefreshStaff: () => Promise<void>;
  onRegenerateRecoveryKey: () => Promise<string | null>;
  settingsSection: React.ReactNode;
  credentialsSection: React.ReactNode;
  showToast: (msg: string) => void;
}> = ({
  adminToken,
  staffUsers,
  rolePermissions,
  allPermissions,
  fullAccessCount,
  maxFullAccess,
  auditLogs,
  onRefreshStaff,
  onRegenerateRecoveryKey,
  settingsSection,
  credentialsSection,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<'users' | 'security' | 'audit' | 'platform'>('users');
  const [selectedRole, setSelectedRole] = useState<StaffRole>('Content Manager');
  const [showAddStaff, setShowAddStaff] = useState(false);

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newUser, setNewUser] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('Owner');
  const [newFullAccess, setNewFullAccess] = useState(true);

  const [resetStaffTarget, setResetStaffTarget] = useState<StaffUser | null>(null);
  const [resetStaffPass, setResetStaffPass] = useState('');
  const [generatedRecKey, setGeneratedRecKey] = useState<string | null>(null);

  const fullAccessSlots = staffUsers.filter((s) => s.fullAccess && s.active).slice(0, maxFullAccess);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/staff', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: newName,
        email: newEmail,
        username: newUser,
        password: newPass,
        role: newRole,
        fullAccess: newFullAccess,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Could not add staff user.');
      return;
    }
    setNewName('');
    setNewEmail('');
    setNewUser('');
    setNewPass('');
    setShowAddStaff(false);
    showToast(`Added ${data.staff.name} (${data.staff.fullAccess ? 'Full-Access Slot' : data.staff.role})`);
    await onRefreshStaff();
  };

  const toggleFullAccess = async (staff: StaffUser) => {
    const res = await fetch(`/api/admin/staff/${staff.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ fullAccess: !staff.fullAccess }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Could not update full-access privilege.');
      return;
    }
    showToast(
      data.staff.fullAccess
        ? `${staff.name} assigned a Full-Access Admin slot!`
        : `Full-Access removed from ${staff.name}.`
    );
    await onRefreshStaff();
  };

  const deleteStaff = async (staff: StaffUser) => {
    const res = await fetch(`/api/admin/staff/${staff.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Cannot delete staff member.');
      return;
    }
    showToast(`Removed ${staff.name}.`);
    await onRefreshStaff();
  };

  const handleResetStaffPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetStaffTarget) return;
    const res = await fetch(`/api/admin/staff/${resetStaffTarget.id}/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ newPassword: resetStaffPass }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Failed to reset staff password.');
      return;
    }
    showToast(`Password reset for ${resetStaffTarget.name}!`);
    setResetStaffTarget(null);
    setResetStaffPass('');
  };

  const togglePermission = async (perm: string) => {
    const current = rolePermissions[selectedRole] || [];
    const next = current.includes(perm) ? current.filter((p) => p !== perm) : [...current, perm];
    const res = await fetch('/api/admin/role-permissions', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ role: selectedRole, permissions: next }),
    });
    if (res.ok) {
      showToast(`Permissions updated for ${selectedRole}`);
      await onRefreshStaff();
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-xl font-bold">Administration &amp; Security</h2>
        <p className="text-xs text-[var(--sf-text-muted)]">
          Manage the 3 Full-Access Admin Personnel slots, staff roles, password resets, security logs, and platform settings.
        </p>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--sf-border)] pb-3">
        {(
          [
            ['users', 'Users & Roles'],
            ['security', 'Security & Recovery'],
            ['audit', 'Audit Log'],
            ['platform', 'Platform Settings'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              subTab === id
                ? 'bg-[#E50914] text-white'
                : 'border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text-muted)] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Admin &amp; Staff Users</div>
          <div className="font-mono-num text-2xl font-bold mt-1">{staffUsers.length}</div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Full-Access Personnel</div>
          <div className="font-mono-num text-2xl font-bold text-[#22C55E] mt-1">
            {fullAccessCount} / {maxFullAccess}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Two-Factor Auth</div>
          <div className="font-mono-num text-2xl font-bold text-[#22C55E] mt-1">100% Enabled</div>
        </div>
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
          <div className="text-xs text-[var(--sf-text-muted)]">Recent Admin Actions</div>
          <div className="font-mono-num text-2xl font-bold mt-1">{auditLogs.length}</div>
        </div>
      </div>

      {subTab === 'users' && (
        <div className="space-y-5">
          {/* 3 Full-Access Admin Personnel Slots Showcase */}
          <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#E50914]" />
                  <span>Full-Access Admin Personnel ({fullAccessCount} of 3 Slots Assigned)</span>
                </h3>
                <p className="text-xs text-[var(--sf-text-muted)]">
                  Select up to 3 trusted administrators who can sign in via Google or Password with full system access and free catalog streaming.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddStaff((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>+ Add User</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[0, 1, 2].map((slotIdx) => {
                const holder = fullAccessSlots[slotIdx];
                return (
                  <div
                    key={slotIdx}
                    className={`rounded-xl border p-3.5 ${
                      holder
                        ? 'border-[#22C55E]/40 bg-[var(--sf-bg)]'
                        : 'border-dashed border-[var(--sf-border)] bg-[var(--sf-bg)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="text-[#E50914]">Full-Access Slot #{slotIdx + 1}</span>
                      <span className={holder ? 'text-[#22C55E]' : 'text-[var(--sf-text-muted)]'}>
                        {holder ? 'Active' : 'Open Slot'}
                      </span>
                    </div>
                    {holder ? (
                      <div className="mt-2 space-y-0.5">
                        <div className="font-display font-bold text-sm truncate">{holder.name}</div>
                        <div className="text-xs text-[var(--sf-text-muted)] truncate">{holder.email}</div>
                        <div className="text-[11px] text-[var(--sf-text-muted)]">Username: {holder.username}</div>
                      </div>
                    ) : (
                      <div className="mt-2 space-y-2">
                        <div className="text-xs text-[var(--sf-text-muted)]">
                          Assign an existing staff user below or click + Add User.
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setNewRole('Owner');
                            setNewFullAccess(true);
                            setShowAddStaff(true);
                          }}
                          className="rounded border border-[var(--sf-border)] hover:border-[#E50914] px-2.5 py-1 text-[11px] font-semibold"
                        >
                          Assign Slot #{slotIdx + 1}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {showAddStaff && (
            <form
              onSubmit={handleAddStaff}
              className="rounded-xl border border-[#E50914]/40 bg-[var(--sf-surface)] p-4 space-y-3"
            >
              <div className="font-display font-bold text-sm">Add Staff / Full-Access Personnel</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Full Name"
                  className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                />
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Google / Staff Email"
                  className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  minLength={3}
                  value={newUser}
                  onChange={(e) => setNewUser(e.target.value)}
                  placeholder="Admin Username"
                  className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                />
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as StaffRole)}
                  className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                >
                  <option value="Owner">Owner (Full Access)</option>
                  <option value="Content Manager">Content Manager</option>
                  <option value="Support Agent">Support Agent</option>
                  <option value="Marketing Manager">Marketing Manager</option>
                  <option value="Finance Manager">Finance Manager</option>
                </select>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newFullAccess}
                    onChange={(e) => setNewFullAccess(e.target.checked)}
                    className="accent-[#E50914]"
                  />
                  <span>Grant Full-Access Slot (max 3)</span>
                </label>
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#E50914] px-4 py-2 text-xs font-semibold text-white"
              >
                Create Staff Account
              </button>
            </form>
          )}

          {/* Staff Users + Role Permissions Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 overflow-x-auto space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#E50914]" />
                  <span>Staff Users</span>
                </h3>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--sf-border)] text-[var(--sf-text-muted)]">
                  <tr>
                    <th className="py-2 pr-2">Name / Email</th>
                    <th className="py-2 pr-2">Role</th>
                    <th className="py-2 pr-2">Full Access</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sf-border)]">
                  {staffUsers.map((st) => (
                    <tr key={st.id}>
                      <td className="py-2.5 pr-2">
                        <div className="font-semibold">{st.name}</div>
                        <div className="text-[11px] text-[var(--sf-text-muted)]">{st.email}</div>
                      </td>
                      <td className="py-2.5 pr-2">{st.role}</td>
                      <td className="py-2.5 pr-2">
                        <button
                          type="button"
                          onClick={() => toggleFullAccess(st)}
                          className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                            st.fullAccess
                              ? 'bg-[#22C55E]/20 text-[#22C55E]'
                              : 'border border-[var(--sf-border)] text-[var(--sf-text-muted)]'
                          }`}
                        >
                          {st.fullAccess ? 'Full Access' : 'Select Slot'}
                        </button>
                      </td>
                      <td className="py-2.5 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setResetStaffTarget(st);
                            setResetStaffPass('');
                          }}
                          className="rounded border border-[var(--sf-border)] hover:border-[#E50914] px-2 py-1 text-[11px]"
                          title="Reset Password"
                        >
                          <KeyRound className="w-3 h-3 inline mr-1" />
                          Reset PW
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteStaff(st)}
                          className="rounded border border-[#E50914]/40 text-[#E50914] p-1 hover:bg-[#E50914] hover:text-white"
                          aria-label={`Remove ${st.name}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {resetStaffTarget && (
                <form
                  onSubmit={handleResetStaffPassword}
                  className="rounded-lg border border-[#E50914]/40 bg-[var(--sf-bg)] p-3 flex flex-wrap items-center gap-2"
                >
                  <span className="text-xs font-semibold">Reset password for {resetStaffTarget.name}:</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={resetStaffPass}
                    onChange={(e) => setResetStaffPass(e.target.value)}
                    placeholder="New password (min 6)"
                    className="flex-1 min-w-[160px] rounded border border-[var(--sf-border)] bg-[var(--sf-surface)] px-2.5 py-1.5 text-xs"
                  />
                  <button type="submit" className="rounded bg-[#E50914] px-3 py-1.5 text-xs font-semibold text-white">
                    Update
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetStaffTarget(null)}
                    className="text-xs text-[var(--sf-text-muted)] px-2"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>

            <div className="lg:col-span-5 rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 space-y-3">
              <h3 className="font-display text-sm font-bold">Role Permissions</h3>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as StaffRole)}
                className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs font-semibold"
              >
                <option value="Owner">Owner</option>
                <option value="Content Manager">Content Manager</option>
                <option value="Support Agent">Support Agent</option>
                <option value="Marketing Manager">Marketing Manager</option>
                <option value="Finance Manager">Finance Manager</option>
              </select>
              <div className="space-y-2 pt-1">
                {allPermissions.map((perm) => {
                  const checked = (rolePermissions[selectedRole] || []).includes(perm);
                  return (
                    <label key={perm} className="flex items-center gap-2.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePermission(perm)}
                        className="accent-[#E50914] w-4 h-4"
                      />
                      <span>{perm}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {(subTab === 'users' || subTab === 'audit') && (
        <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 overflow-x-auto space-y-3">
          <h3 className="font-display text-sm font-bold">Recent Audit Log</h3>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--sf-border)] text-[var(--sf-text-muted)]">
              <tr>
                <th className="py-2 pr-3">Date &amp; Time</th>
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Details</th>
                <th className="py-2">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sf-border)]">
              {auditLogs.slice(0, subTab === 'audit' ? 40 : 6).map((log) => (
                <tr key={log.id}>
                  <td className="py-2 pr-3 font-mono-num text-[var(--sf-text-muted)] whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2 pr-3 font-semibold">{log.actor}</td>
                  <td className="py-2 pr-3">{log.action}</td>
                  <td className="py-2 pr-3 text-[var(--sf-text-muted)]">{log.details || log.target}</td>
                  <td className="py-2 font-mono-num text-[var(--sf-text-muted)]">{log.ipAddress || '127.0.0.1'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'security' && (
        <div className="space-y-5">
          {credentialsSection}
          <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-3">
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#E50914]" />
              <span>Offline Admin Recovery Key</span>
            </h3>
            <p className="text-xs text-[var(--sf-text-muted)]">
              Save a backup recovery key in case you forget your primary admin password and cannot use Google Sign-In.
            </p>
            <button
              type="button"
              onClick={async () => {
                const key = await onRegenerateRecoveryKey();
                if (key) setGeneratedRecKey(key);
              }}
              className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-[#E50914] px-4 py-2 text-xs font-semibold"
            >
              Generate New Recovery Key
            </button>
            {generatedRecKey && (
              <div className="rounded-lg border border-[#22C55E]/40 bg-[#22C55E]/10 p-3 text-xs space-y-1">
                <div className="font-semibold text-[#22C55E]">Save this Recovery Key safely (shown once):</div>
                <div className="font-mono-num text-sm font-bold tracking-wider">{generatedRecKey}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'platform' && settingsSection}
    </div>
  );
};
