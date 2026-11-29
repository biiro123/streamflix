import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  ActiveStreamSession,
  AppSettings,
  AuditLogEntry,
  ChatMessage,
  DownloadLedgerEntry,
  MovieRequest,
  NotificationItem,
  PaymentMethod,
  PlanId,
  TitleItem,
  TransactionRecord,
  UserProfile,
  WatchHistoryItem,
} from '../types';

export interface StoredUser extends UserProfile {
  passwordHash: string;
  watchlist: string[];
  history: WatchHistoryItem[];
  downloads: DownloadLedgerEntry[];
  clearedNotificationIds: string[];
  readNotificationIds: string[];
}

export interface StoredAdminCredentials {
  username: string;
  passwordHash: string;
  updatedAt: string;
}

export interface DatabaseSchema {
  adminCredentials: StoredAdminCredentials | null;
  settings: AppSettings;
  titles: TitleItem[];
  users: StoredUser[];
  activeStreams: Record<string, ActiveStreamSession[]>; // userId -> active sessions
  requests: MovieRequest[];
  transactions: TransactionRecord[];
  notifications: Omit<NotificationItem, 'read'>[];
  chatMessages: ChatMessage[];
  auditLogs: AuditLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'streamflix-db.json');

export const PLAN_CATALOG: Record<
  PlanId,
  { id: PlanId; durationDays: number; amountUsd: number; amountUgx: number; label: string }
> = {
  monthly: { id: 'monthly', durationDays: 30, amountUsd: 10, amountUgx: 37000, label: 'Monthly Unlimited' },
  weekly: { id: 'weekly', durationDays: 7, amountUsd: 4, amountUgx: 15000, label: 'Weekly Pass' },
  three_days: { id: 'three_days', durationDays: 3, amountUsd: 2.5, amountUgx: 9500, label: '3-Day Pass' },
  daily: { id: 'daily', durationDays: 1, amountUsd: 1, amountUgx: 3800, label: 'Daily Pass' },
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

const INITIAL_SETTINGS: AppSettings = {
  theme: 'streamflix-red',
  activeNotifications: true,
  mtnMomoNumber: '+256 778 612 875',
  mtnAccountName: 'Biiro Asadi / StreamFlix Media',
  airtelMoneyNumber: '+256 750 612 875',
  airtelAccountName: 'Biiro Asadi / StreamFlix Media',
  cardGatewayLabel: 'Visa / Mastercard (Flutterwave Checkout)',
  supportEmail: 'biiroasadi804@gmail.com',
  supportWhatsapp: '0778612875',
  supportTiktok: '@biiroasadi2',
  supportInstagram: 'asadibiiro',
  supportTelegram: 'StreamFlixOfficial',
  supportFacebook: 'Biiro Asadi',
  supportTwitter: '@StreamFlixHQ',
};

const nowIso = () => new Date().toISOString();

const INITIAL_TITLES: TitleItem[] = [
  {
    id: 'sf-101',
    title: 'Shadow Over Kampala',
    titleFr: 'Ombre sur Kampala',
    type: 'movie',
    vjName: 'VJ Junior',
    year: 2026,
    duration: '2h 08m',
    ageRating: '16+',
    tags: ['Crime', 'Detective', 'Action', 'Thriller'],
    cast: ['Samuel Kigozi', 'Amina Diallo', 'Jean-Luc Moreau'],
    language: 'French / English (VJ Translated)',
    subtitles: ['English', 'Français'],
    synopsis:
      'A seasoned detective uncovers a cross-border syndicate operating between Kampala and Cotonou, forcing an uneasy alliance to stop a midnight heist.',
    synopsisFr:
      'Un inspecteur aguerri découvre un syndicat transfrontalier opérant entre Kampala et Cotonou, l’obligeant à former une alliance risquée pour stopper un casse nocturne.',
    posterUrl: '/src/assets/images/poster_crime_shadow_1795980292484.jpg',
    backdropUrl: '/src/assets/images/hero_showcase_banner_1795980291676.jpg',
    videoUrl: '',
    isFree: false,
    isFeatured: true,
    status: 'published',
    views: 18420,
    sizeMb: 840,
    createdAt: '2026-11-22T10:00:00.000Z',
    updatedAt: '2026-11-22T10:00:00.000Z',
  },
  {
    id: 'sf-102',
    title: 'Ridge of Valor',
    titleFr: 'La Crête du Courage',
    type: 'movie',
    vjName: 'VJ Jingo',
    year: 2025,
    duration: '2h 18m',
    ageRating: '16+',
    tags: ['War', 'Action', 'Adventure'],
    cast: ['David Osei', 'Marc Antoine', 'Grace Nakato'],
    language: 'French / English (VJ Translated)',
    subtitles: ['English', 'Français'],
    synopsis:
      'Isolated behind mountain passes during a relentless storm, a peacekeeping platoon fights against time to escort medical convoys across enemy lines.',
    synopsisFr:
      'Isolé dans les cols montagneux sous une tempête implacable, un peloton lutte contre la montre pour escorter des convois médicaux.',
    posterUrl: '/src/assets/images/poster_war_horizon_1795980292104.jpg',
    backdropUrl: '/src/assets/images/poster_war_horizon_1795980292104.jpg',
    videoUrl: '',
    isFree: false,
    isFeatured: true,
    status: 'published',
    views: 14910,
    sizeMb: 920,
    createdAt: '2026-11-20T14:30:00.000Z',
    updatedAt: '2026-11-20T14:30:00.000Z',
  },
  {
    id: 'sf-103',
    title: 'Midnight on the Seine',
    titleFr: 'Minuit sur la Seine',
    type: 'movie',
    vjName: 'VJ Emmy',
    year: 2026,
    duration: '1h 54m',
    ageRating: '13+',
    tags: ['Romance', 'Drama', 'Hollywood'],
    cast: ['Camille Laurent', 'Isaac Mulumba', 'Claire Dubois'],
    language: 'French / English (VJ Translated)',
    subtitles: ['Français', 'English'],
    synopsis:
      'Two architects from different continents reunite in Paris for a landmark restoration project, rediscovering promises left unspoken years earlier.',
    synopsisFr:
      'Deux architectes venus de continents différents se retrouvent à Paris pour un projet de restauration, ravivant des promesses oubliées.',
    posterUrl: '/src/assets/images/poster_romance_paris_1795980292296.jpg',
    backdropUrl: '/src/assets/images/poster_romance_paris_1795980292296.jpg',
    videoUrl: '',
    isFree: true,
    isFeatured: true,
    status: 'published',
    views: 21340,
    sizeMb: 710,
    createdAt: '2026-11-24T09:00:00.000Z',
    updatedAt: '2026-11-24T09:00:00.000Z',
  },
  {
    id: 'sf-104',
    title: 'Savanna Chronicles',
    titleFr: 'Les Chroniques de la Savane',
    type: 'series',
    vjName: 'VJ Ice P',
    year: 2026,
    duration: '2 Seasons · 8 Episodes',
    ageRating: '13+',
    tags: ['Adventure', 'Action', 'Detective'],
    cast: ['Kofi Mensah', 'Zahara Namukasa', 'Olivier Koné'],
    language: 'French / English (VJ Translated)',
    subtitles: ['English', 'Français'],
    synopsis:
      'An archaeologist and a tracker follow ancient stone maps across East and West African reserves to protect lost royal artifacts from mercenary collectors.',
    synopsisFr:
      'Un archéologue et une pisteur suivent des cartes gravées dans la pierre à travers la savane pour protéger des trésors royaux anciens.',
    posterUrl: '/src/assets/images/poster_adventure_savanna_1795980292713.jpg',
    backdropUrl: '/src/assets/images/poster_adventure_savanna_1795980292713.jpg',
    videoUrl: '',
    isFree: false,
    isFeatured: true,
    status: 'published',
    views: 19850,
    sizeMb: 2400,
    seasons: [
      {
        seasonNumber: 1,
        title: 'Season 1: The Red Cliff',
        totalSizeMb: 1240,
        episodes: [
          { id: 'sf-104-s1e1', episodeNumber: 1, title: 'The Broken Compass', titleFr: 'La Boussole Brisée', duration: '46m', videoUrl: '', sizeMb: 310 },
          { id: 'sf-104-s1e2', episodeNumber: 2, title: 'Dust & Echoes', titleFr: 'Poussière et Échos', duration: '44m', videoUrl: '', sizeMb: 295 },
          { id: 'sf-104-s1e3', episodeNumber: 3, title: 'Ambush at the Gorge', titleFr: 'Embuscade aux Gorges', duration: '48m', videoUrl: '', sizeMb: 325 },
          { id: 'sf-104-s1e4', episodeNumber: 4, title: 'Crown of Sun', titleFr: 'Couronne du Soleil', duration: '51m', videoUrl: '', sizeMb: 310 },
        ],
      },
      {
        seasonNumber: 2,
        title: 'Season 2: Benin Coast',
        totalSizeMb: 1160,
        episodes: [
          { id: 'sf-104-s2e1', episodeNumber: 1, title: 'Harbor Signal', titleFr: 'Signal au Port', duration: '45m', videoUrl: '', sizeMb: 290 },
          { id: 'sf-104-s2e2', episodeNumber: 2, title: 'The Cipher Ledger', titleFr: 'Le Grand Livre Chiffré', duration: '47m', videoUrl: '', sizeMb: 290 },
          { id: 'sf-104-s2e3', episodeNumber: 3, title: 'Storm Tide', titleFr: 'Marée de Tempête', duration: '49m', videoUrl: '', sizeMb: 295 },
          { id: 'sf-104-s2e4', episodeNumber: 4, title: 'Return to the Citadel', titleFr: 'Retour à la Citadelle', duration: '52m', videoUrl: '', sizeMb: 285 },
        ],
      },
    ],
    createdAt: '2026-11-25T11:00:00.000Z',
    updatedAt: '2026-11-25T11:00:00.000Z',
  },
  {
    id: 'sf-105',
    title: 'Neon Precinct 9',
    titleFr: 'Commissariat Néon 9',
    type: 'series',
    vjName: 'VJ Mark',
    year: 2025,
    duration: '1 Season · 4 Episodes',
    ageRating: '18+',
    tags: ['Detective', 'Crime', 'Horror'],
    cast: ['Tariq Hassan', 'Nadine Ssemogerere', 'Lucas Bernard'],
    language: 'French / English (VJ Translated)',
    subtitles: ['English', 'Français'],
    synopsis:
      'When encrypted security tapes surface inside an abandoned precinct, a night-shift detective realizes every unsolved cold case shares the same caller.',
    synopsisFr:
      'Lorsque des cassettes cryptées refont surface dans un commissariat abandonné, un inspecteur de nuit découvre un lien glaçant entre toutes les affaires.',
    posterUrl: '/src/assets/images/poster_scifi_detective_1795980293403.jpg',
    backdropUrl: '/src/assets/images/hero_showcase_banner_1795980291676.jpg',
    videoUrl: '',
    isFree: false,
    isFeatured: false,
    status: 'published',
    views: 12670,
    sizeMb: 1280,
    seasons: [
      {
        seasonNumber: 1,
        title: 'Season 1: Night Shift',
        totalSizeMb: 1280,
        episodes: [
          { id: 'sf-105-s1e1', episodeNumber: 1, title: 'Rain on Glass', titleFr: 'Pluie sur la Vitre', duration: '49m', videoUrl: '', sizeMb: 320 },
          { id: 'sf-105-s1e2', episodeNumber: 2, title: 'Frequency 404', titleFr: 'Fréquence 404', duration: '47m', videoUrl: '', sizeMb: 315 },
          { id: 'sf-105-s1e3', episodeNumber: 3, title: 'The Alibi Room', titleFr: 'La Salle des Alibis', duration: '50m', videoUrl: '', sizeMb: 325 },
          { id: 'sf-105-s1e4', episodeNumber: 4, title: 'Final Dispatch', titleFr: 'Dernier Appel', duration: '54m', videoUrl: '', sizeMb: 320 },
        ],
      },
    ],
    createdAt: '2026-11-19T16:15:00.000Z',
    updatedAt: '2026-11-19T16:15:00.000Z',
  },
  {
    id: 'sf-106',
    title: 'Mumbai Express Heist',
    titleFr: 'Le Braquage de Mumbai Express',
    type: 'movie',
    vjName: 'VJ Junior',
    year: 2024,
    duration: '2h 12m',
    ageRating: '13+',
    tags: ['Bollywood', 'Action', 'Crime'],
    cast: ['Rohan Kapoor', 'Priya Sharma', 'Vikram Dev'],
    language: 'French / English (VJ Translated)',
    subtitles: ['English', 'Français'],
    synopsis:
      'High-speed thrills aboard an armored express train where an undercover agent has 90 minutes to outsmart a master illusionist crew.',
    synopsisFr:
      'Action à grande vitesse à bord d’un train blindé où un agent infiltré dispose de 90 minutes pour déjouer un vol audacieux.',
    posterUrl: '/src/assets/images/poster_crime_shadow_1795980292484.jpg',
    backdropUrl: '/src/assets/images/poster_crime_shadow_1795980292484.jpg',
    videoUrl: '',
    isFree: true,
    isFeatured: false,
    status: 'published',
    views: 16230,
    sizeMb: 780,
    createdAt: '2026-11-18T12:00:00.000Z',
    updatedAt: '2026-11-18T12:00:00.000Z',
  },
  {
    id: 'sf-107',
    title: 'Protocol Redline',
    titleFr: 'Protocole Ligne Rouge',
    type: 'movie',
    vjName: 'VJ Kev',
    year: 2026,
    duration: '1h 58m',
    ageRating: '16+',
    tags: ['Hollywood', 'Action', 'War'],
    cast: ['Marcus Vance', 'Elena Rostova', 'Daniel Kato'],
    language: 'French / English (VJ Translated)',
    subtitles: ['English', 'Français'],
    synopsis:
      'When a satellite relay falls into rogue hands, a rapid-response cyber unit deploys across three capitals to prevent a global grid blackout.',
    synopsisFr:
      'Lorsqu’un relais satellite est piraté, une unité d’intervention rapide se déploie dans trois capitales pour éviter la panne mondiale.',
    posterUrl: '/src/assets/images/poster_scifi_detective_1795980293403.jpg',
    backdropUrl: '/src/assets/images/hero_showcase_banner_1795980291676.jpg',
    videoUrl: '',
    isFree: false,
    isFeatured: false,
    status: 'published',
    views: 11290,
    sizeMb: 860,
    createdAt: '2026-11-26T08:00:00.000Z',
    updatedAt: '2026-11-26T08:00:00.000Z',
  },
  {
    id: 'sf-108',
    title: 'Cotonou Midnight',
    titleFr: 'Minuit à Cotonou',
    type: 'series',
    vjName: 'VJ Ludo',
    year: 2026,
    duration: '1 Season · 3 Episodes',
    ageRating: '16+',
    tags: ['Crime', 'Romance', 'Detective'],
    cast: ['Sébastien Houngbédji', 'Aïcha Bamba', 'Patrice Zinsou'],
    language: 'French (Original & VJ)',
    subtitles: ['Français', 'English'],
    synopsis:
      'In the bustling port district of Cotonou, a radio journalist and a harbor inspector untangle a family legacy of secrets and loyalty.',
    synopsisFr:
      'Dans le quartier portuaire de Cotonou, une journaliste radio et un inspecteur démêlent un héritage familial fait de secrets et de loyauté.',
    posterUrl: '/src/assets/images/poster_romance_paris_1795980292296.jpg',
    backdropUrl: '/src/assets/images/poster_adventure_savanna_1795980292713.jpg',
    videoUrl: '',
    isFree: true,
    isFeatured: false,
    status: 'published',
    views: 9840,
    sizeMb: 940,
    seasons: [
      {
        seasonNumber: 1,
        title: 'Season 1: Port Atlantique',
        totalSizeMb: 940,
        episodes: [
          { id: 'sf-108-s1e1', episodeNumber: 1, title: 'Les Quais', titleFr: 'Les Quais', duration: '44m', videoUrl: '', sizeMb: 300 },
          { id: 'sf-108-s1e2', episodeNumber: 2, title: 'Onde Libre', titleFr: 'Onde Libre', duration: '46m', videoUrl: '', sizeMb: 310 },
          { id: 'sf-108-s1e3', episodeNumber: 3, title: 'L’Aube Rouge', titleFr: 'L’Aube Rouge', duration: '50m', videoUrl: '', sizeMb: 330 },
        ],
      },
    ],
    createdAt: '2026-11-27T15:00:00.000Z',
    updatedAt: '2026-11-27T15:00:00.000Z',
  },
  {
    id: 'sf-109',
    title: 'House of Whispering Pines',
    titleFr: 'La Maison des Pins Murmurants',
    type: 'movie',
    vjName: 'VJ Emmy',
    year: 2023,
    duration: '1h 46m',
    ageRating: '18+',
    tags: ['Horror', 'Detective', 'Hollywood'],
    cast: ['Clara Bennett', 'Arthur Pendelton', 'Mira Patel'],
    language: 'French / English (VJ Translated)',
    subtitles: ['English', 'Français'],
    synopsis:
      'A restoration archivist spending winter inside a remote estate discovers hidden reels recording events that have not yet occurred.',
    synopsisFr:
      'Une archiviste passant l’hiver dans un manoir isolé découvre des bobines cachées montrant des événements à venir.',
    posterUrl: '/src/assets/images/poster_war_horizon_1795980292104.jpg',
    backdropUrl: '/src/assets/images/poster_crime_shadow_1795980292484.jpg',
    videoUrl: '',
    isFree: false,
    isFeatured: false,
    status: 'published',
    views: 8710,
    sizeMb: 690,
    createdAt: '2026-11-15T10:00:00.000Z',
    updatedAt: '2026-11-15T10:00:00.000Z',
  },
];

const INITIAL_NOTIFICATIONS: Omit<NotificationItem, 'read'>[] = [
  {
    id: 'notif-1',
    title: 'New Release: Shadow Over Kampala (VJ Junior)',
    titleFr: 'Nouveauté : Ombre sur Kampala (VJ Junior)',
    message: 'Now streaming in 1080p HD with English and French subtitles.',
    messageFr: 'Disponible maintenant en streaming 1080p HD avec sous-titres français et anglais.',
    type: 'upload',
    relatedTitleId: 'sf-101',
    createdAt: '2026-11-28T09:00:00.000Z',
  },
  {
    id: 'notif-2',
    title: 'Free Weekend Special: Midnight on the Seine',
    titleFr: 'Spécial Gratuit : Minuit sur la Seine',
    message: 'Watch and preview free curated cinema without an active subscription.',
    messageFr: 'Regardez des films gratuits sélectionnés sans abonnement actif.',
    type: 'promo',
    relatedTitleId: 'sf-103',
    createdAt: '2026-11-27T12:00:00.000Z',
  },
];

const INITIAL_REQUESTS: MovieRequest[] = [
  {
    id: 'req-1',
    userId: 'demo-user',
    userEmail: 'member@streamflix.app',
    movieName: 'Savanna Chronicles Season 2',
    movieType: 'Adventure / Series',
    vjName: 'VJ Ice P',
    status: 'uploaded',
    adminMessage: 'Uploaded in 1080p with French and English subtitles. Enjoy!',
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-25T11:00:00.000Z',
  },
  {
    id: 'req-2',
    userId: 'demo-user',
    userEmail: 'member@streamflix.app',
    movieName: 'The Last Caravan',
    movieType: 'Action / War',
    vjName: 'VJ Junior',
    status: 'pending',
    adminMessage: 'Scheduled for VJ translation and encoding this week.',
    createdAt: '2026-11-28T08:00:00.000Z',
    updatedAt: '2026-11-28T08:00:00.000Z',
  },
];

function createDefaultDb(): DatabaseSchema {
  return {
    adminCredentials: null,
    settings: INITIAL_SETTINGS,
    titles: INITIAL_TITLES,
    users: [],
    activeStreams: {},
    requests: INITIAL_REQUESTS,
    transactions: [],
    notifications: INITIAL_NOTIFICATIONS,
    chatMessages: [
      {
        id: 'chat-welcome',
        sessionId: 'public-support',
        senderRole: 'admin',
        senderName: 'StreamFlix Support',
        text: 'Welcome to StreamFlix Live Support (Mon–Sat). How can we help you with streaming, Mobile Money, or movie requests today?',
        createdAt: nowIso(),
      },
    ],
    auditLogs: [
      {
        id: 'audit-init',
        actor: 'system',
        action: 'Platform initialized',
        target: 'StreamFlix Core v2.0',
        createdAt: nowIso(),
      },
    ],
  };
}

let cachedDb: DatabaseSchema | null = null;

export function loadDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = createDefaultDb();
    saveDb(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    if (
      parsed.settings &&
      (!parsed.settings.supportFacebook || parsed.settings.supportFacebook === 'StreamFlixAfrica')
    ) {
      parsed.settings.supportFacebook = 'Biiro Asadi';
      saveDb(parsed);
    }
    cachedDb = parsed;
    return parsed;
  } catch {
    const initial = createDefaultDb();
    saveDb(initial);
    return initial;
  }
}

export function saveDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  cachedDb = db;
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function sanitizeUser(user: StoredUser): UserProfile {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    language: user.language,
    privacyShowHistory: user.privacyShowHistory,
    privacyMarketingConsent: user.privacyMarketingConsent,
    subscription: user.subscription,
    createdAt: user.createdAt,
  };
}

export function isSubscriptionActive(sub: UserProfile['subscription']): boolean {
  if (!sub || sub.status === 'none' || sub.status === 'expired' || !sub.expiresAt) {
    return false;
  }
  return new Date(sub.expiresAt).getTime() > Date.now();
}

export function pruneStaleStreams(db: DatabaseSchema, userId: string): ActiveStreamSession[] {
  const list = db.activeStreams[userId] || [];
  const cutoff = Date.now() - 2 * 60 * 1000; // 2-minute heartbeat lease
  const fresh = list.filter((s) => new Date(s.lastHeartbeat).getTime() > cutoff);
  db.activeStreams[userId] = fresh;
  return fresh;
}
