export type Language = 'en' | 'fr';

export type NavPage =
  | 'home'
  | 'explore'
  | 'movies'
  | 'series'
  | 'categories'
  | 'watchlist'
  | 'history'
  | 'requests'
  | 'help'
  | 'account'
  | 'latest'
  | 'search'
  | 'free'
  | 'notifications'
  | 'admin';

export type MediaType = 'movie' | 'series';
export type ContentStatus = 'published' | 'draft' | 'processing' | 'scheduled' | 'archived';

export interface Episode {
  id: string;
  episodeNumber: number;
  title: string;
  titleFr?: string;
  duration: string;
  videoUrl: string;
  sizeMb: number;
}

export interface Season {
  seasonNumber: number;
  title: string;
  episodes: Episode[];
  totalSizeMb: number;
}

export interface TitleItem {
  id: string;
  title: string;
  titleFr: string;
  type: MediaType;
  vjName: string;
  year: number;
  duration: string;
  ageRating: string;
  tags: string[];
  cast: string[];
  language: string;
  subtitles: string[];
  synopsis: string;
  synopsisFr: string;
  posterUrl: string;
  backdropUrl: string;
  videoUrl: string;
  trailerUrl?: string;
  isFree: boolean;
  isFeatured: boolean;
  status: ContentStatus;
  seasons?: Season[];
  views: number;
  sizeMb: number;
  createdAt: string;
  updatedAt: string;
}

export type PlanId = 'monthly' | 'weekly' | 'three_days' | 'daily';
export type PaymentMethod = 'mtn_momo' | 'airtel_money' | 'card';

export interface SubscriptionInfo {
  planId: PlanId | null;
  status: 'active' | 'cancelled' | 'expired' | 'none';
  startedAt: string | null;
  expiresAt: string | null;
  autoRenew: boolean;
  paymentMethod: PaymentMethod | null;
  cycleMovieDownloadsUsed: number;
  cycleSeasonDownloadsUsed: number;
  downloadedMovieIds: string[];
  downloadedSeasonKeys: string[];
}

export interface LinkedDevice {
  id: string;
  deviceName: string;
  platform: string;
  linkedAt: string;
  lastSeenAt: string;
  viaQr: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  username?: string;
  fullName: string;
  phone: string;
  language: Language;
  authProvider?: 'email' | 'google';
  privacyShowHistory: boolean;
  privacyMarketingConsent: boolean;
  linkedDevices?: LinkedDevice[];
  subscription: SubscriptionInfo;
  createdAt: string;
}

export interface ActiveStreamSession {
  sessionId: string;
  deviceName: string;
  platform: string;
  titleId: string;
  titleName: string;
  startedAt: string;
  lastHeartbeat: string;
}

export interface WatchHistoryItem {
  titleId: string;
  episodeId?: string;
  seasonNumber?: number;
  progressSeconds: number;
  durationSeconds: number;
  watchedAt: string;
}

export interface DownloadLedgerEntry {
  id: string;
  titleId: string;
  titleName: string;
  mediaType: MediaType;
  seasonNumber?: number;
  sizeMb: number;
  downloadedAt: string;
}

export interface MovieRequest {
  id: string;
  userId: string;
  userEmail: string;
  movieName: string;
  movieType: string;
  vjName: string;
  status: 'pending' | 'uploaded';
  adminMessage: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionRecord {
  id: string;
  reference: string;
  userId: string;
  userEmail: string;
  planId: PlanId;
  amountUsd: number;
  amountLocal: number;
  currency: string;
  paymentMethod: PaymentMethod;
  phoneOrLast4: string;
  promoCode?: string;
  discountPercent?: number;
  status: 'success' | 'pending' | 'failed' | 'refunded';
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  titleFr: string;
  message: string;
  messageFr: string;
  type: 'upload' | 'system' | 'promo' | 'account';
  audience?: string;
  relatedTitleId?: string;
  createdAt: string;
  read: boolean;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  senderRole: 'customer' | 'admin';
  senderName: string;
  senderEmail?: string;
  senderUserId?: string;
  recipientUserId?: string;
  read?: boolean;
  text: string;
  createdAt: string;
}

export type ThemeId = 'streamflix-red' | 'midnight-cinema' | 'emerald-vault' | 'light-studio';

export interface AppSettings {
  theme: ThemeId;
  activeNotifications: boolean;
  mtnMomoNumber: string;
  mtnAccountName: string;
  airtelMoneyNumber: string;
  airtelAccountName: string;
  cardGatewayLabel: string;
  supportEmail: string;
  supportWhatsapp: string;
  supportTiktok: string;
  supportInstagram: string;
  supportTelegram: string;
  supportFacebook: string;
  supportTwitter: string;
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  details?: string;
  ipAddress?: string;
  createdAt: string;
}

export type StaffRole =
  | 'Owner'
  | 'Content Manager'
  | 'Support Agent'
  | 'Marketing Manager'
  | 'Finance Manager';

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  username: string;
  role: StaffRole;
  fullAccess: boolean;
  active: boolean;
  twoFactorEnabled: boolean;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicketMessage {
  id: string;
  senderRole: 'customer' | 'admin';
  senderName: string;
  text: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  category: 'Downloads' | 'Payments' | 'Account & Devices' | 'Streaming' | 'Password Reset';
  status: 'open' | 'in_progress' | 'waiting' | 'resolved';
  slaHoursLeft: number;
  messages: SupportTicketMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface MarketingBanner {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiscountCode {
  id: string;
  code: string;
  discountPercent: number;
  usageCount: number;
  maxUses: number;
  expiresAt: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingCampaign {
  id: string;
  name: string;
  channel: string;
  status: 'active' | 'scheduled' | 'ended';
  reach: number;
  conversions: number;
  startDate: string;
  endDate: string;
}

export interface CannedReply {
  id: string;
  title: string;
  category: string;
  text: string;
}

export interface AdminOverviewData {
  metrics: {
    registeredUsers: number;
    activeSubscribers: number;
    connectedDevices: number;
    concurrentStreams: number;
    totalRevenueUsd: number;
    totalTitles: number;
    pendingRequests: number;
  };
  analytics: {
    totalWatchHours: number;
    avgCompletionRate: number;
    atRiskChurnCount: number;
    bandwidthUsedGb: number;
    completionByType: Array<{ label: string; percent: number }>;
    subscriberTrend: Array<{ label: string; count: number }>;
    deviceBandwidthBreakdown: Array<{ label: string; percent: number; color: string }>;
  };
  topTitles: Array<{ id: string; title: string; vjName: string; views: number; type: MediaType; posterUrl?: string }>;
  deviceMix: Array<{ platform: string; count: number }>;
  auditLogs: AuditLogEntry[];
}
