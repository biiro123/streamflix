import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  CreditCard,
  Download,
  Edit3,
  Film,
  Headphones,
  KeyRound,
  LogOut,
  Megaphone,
  MessageSquare,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  deleteTitleFromFirestore,
  persistTitleToFirestore,
  signInWithGooglePopup,
} from '../../firebase';
import type {
  AdminOverviewData,
  CannedReply,
  ChatMessage,
  DiscountCode,
  MarketingBanner,
  MarketingCampaign,
  StaffUser,
  SupportTicket,
  ThemeId,
  TitleItem,
  TransactionRecord,
  UserProfile,
} from '../../types';
import { GoogleBadgeIcon } from '../AuthModal';
import { PagePager } from '../PagePager';
import {
  AdministrationSecurityModule,
  AnalyticsModule,
  MarketingModule,
  SupportModule,
} from './AdminModules';

type AdminTab =
  | 'overview'
  | 'content'
  | 'requests'
  | 'customers'
  | 'finance'
  | 'analytics'
  | 'marketing'
  | 'support'
  | 'settings';

interface SubscriberRow extends UserProfile {
  activeStreams: Array<{ sessionId: string; deviceName: string }>;
  downloadsCount: number;
}

export const AdminDashboardView: React.FC = () => {
  const {
    adminToken,
    adminUsername,
    adminStaff,
    setAdminAuth,
    refreshCatalog,
    refreshNotifications,
    requests,
    refreshRequests,
    settings,
    openWatch,
    navigate,
    showToast,
  } = useApp();

  const [needsSetup, setNeedsSetup] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);

  // Admin Forgot Password state
  const [forgotAdminMode, setForgotAdminMode] = useState(false);
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [resetAdminUser, setResetAdminUser] = useState('');
  const [resetAdminPass, setResetAdminPass] = useState('');
  const [newRecoveryBanner, setNewRecoveryBanner] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [globalSearch, setGlobalSearch] = useState('');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [adminTitles, setAdminTitles] = useState<TitleItem[]>([]);
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // Marketing, Support & Staff states
  const [marketingBanners, setMarketingBanners] = useState<MarketingBanner[]>([]);
  const [discountCodes, setDiscountCodes] = useState<DiscountCode[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [cannedReplies, setCannedReplies] = useState<CannedReply[]>([]);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [rolePermissions, setRolePermissions] = useState<Record<string, string[]>>({});
  const [allPermissions, setAllPermissions] = useState<string[]>([]);
  const [fullAccessCount, setFullAccessCount] = useState(0);
  const [maxFullAccess, setMaxFullAccess] = useState(3);

  // Subscriber password reset modal/row state
  const [resetSubTarget, setResetSubTarget] = useState<SubscriberRow | null>(null);
  const [resetSubPass, setResetSubPass] = useState('');

  // Upload / Edit movie form state
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formTitleFr, setFormTitleFr] = useState('');
  const [formType, setFormType] = useState<'movie' | 'series'>('movie');
  const [formVj, setFormVj] = useState('VJ Junior');
  const [formYear, setFormYear] = useState(2026);
  const [formDuration, setFormDuration] = useState('2h 05m');
  const [formTags, setFormTags] = useState('Action, Crime');
  const [formSynopsis, setFormSynopsis] = useState('');
  const [formPosterUrl, setFormPosterUrl] = useState('/src/assets/images/poster_crime_shadow_1795980292484.jpg');
  const [formVideoUrl, setFormVideoUrl] = useState('');
  const [formSizeMb, setFormSizeMb] = useState(750);
  const [formIsFree, setFormIsFree] = useState(false);
  const [formIsFeatured, setFormIsFeatured] = useState(false);
  const [formStatus, setFormStatus] = useState<TitleItem['status']>('published');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<'poster' | 'video' | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadDetail, setUploadDetail] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const activeXhrsRef = useRef<Set<XMLHttpRequest>>(new Set());
  const uploadCancelledRef = useRef(false);

  // Settings form
  const [themeVal, setThemeVal] = useState<ThemeId>(settings.theme);
  const [activeNotifVal, setActiveNotifVal] = useState(settings.activeNotifications);
  const [mtnNumber, setMtnNumber] = useState(settings.mtnMomoNumber);
  const [mtnName, setMtnName] = useState(settings.mtnAccountName);
  const [airtelNumber, setAirtelNumber] = useState(settings.airtelMoneyNumber);
  const [airtelName, setAirtelName] = useState(settings.airtelAccountName);
  const [cardLabel, setCardLabel] = useState(settings.cardGatewayLabel);
  const [supportFacebookVal, setSupportFacebookVal] = useState(settings.supportFacebook);

  // Change admin credentials
  const [currPass, setCurrPass] = useState('');
  const [newAdminUser, setNewAdminUser] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');

  // Customer filter
  const [custSearch, setCustSearch] = useState('');

  useEffect(() => {
    fetch('/api/admin/auth/status')
      .then((r) => r.json())
      .then((d) => {
        setNeedsSetup(Boolean(d.needsSetup));
        setAuthChecked(true);
      })
      .catch(() => setAuthChecked(true));
  }, []);

  const loadAdminData = async (tok: string) => {
    const headers = { Authorization: `Bearer ${tok}` };
    const [ovRes, catRes, subRes, txRes, chatRes, mktRes, supRes, staffRes] = await Promise.all([
      fetch('/api/admin/overview', { headers }),
      fetch('/api/admin/catalog', { headers }),
      fetch('/api/admin/subscribers', { headers }),
      fetch('/api/admin/transactions', { headers }),
      fetch('/api/chat', { headers }),
      fetch('/api/admin/marketing', { headers }),
      fetch('/api/admin/support', { headers }),
      fetch('/api/admin/staff', { headers }),
    ]);
    if (ovRes.ok) setOverview(await ovRes.json());
    if (catRes.ok) {
      const d = await catRes.json();
      setAdminTitles(d.titles || []);
    }
    if (subRes.ok) {
      const d = await subRes.json();
      setSubscribers(d.subscribers || []);
    }
    if (txRes.ok) {
      const d = await txRes.json();
      setTransactions(d.transactions || []);
    }
    if (chatRes.ok) {
      const d = await chatRes.json();
      setChatMessages(d.messages || []);
    }
    if (mktRes.ok) {
      const d = await mktRes.json();
      setMarketingBanners(d.banners || []);
      setDiscountCodes(d.discountCodes || []);
      setCampaigns(d.campaigns || []);
    }
    if (supRes.ok) {
      const d = await supRes.json();
      setSupportTickets(d.tickets || []);
      setCannedReplies(d.cannedReplies || []);
    }
    if (staffRes.ok) {
      const d = await staffRes.json();
      setStaffUsers(d.staffUsers || []);
      setRolePermissions(d.rolePermissions || {});
      setAllPermissions(d.allPermissions || []);
      setFullAccessCount(d.fullAccessCount || 0);
      setMaxFullAccess(d.maxFullAccess || 3);
    }
    refreshRequests();
  };

  useEffect(() => {
    if (adminToken) {
      loadAdminData(adminToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminToken]);

  useEffect(() => {
    setThemeVal(settings.theme);
    setActiveNotifVal(settings.activeNotifications);
    setMtnNumber(settings.mtnMomoNumber);
    setMtnName(settings.mtnAccountName);
    setAirtelNumber(settings.airtelMoneyNumber);
    setAirtelName(settings.airtelAccountName);
    setCardLabel(settings.cardGatewayLabel);
    setSupportFacebookVal(settings.supportFacebook);
  }, [settings]);

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const endpoint = needsSetup ? '/api/admin/auth/setup' : '/api/admin/auth/login';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: loginUser, password: loginPass }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || 'Authentication failed');
      return;
    }
    setNeedsSetup(false);
    setAdminAuth(data.token, data.username, data.staff || null);
    setLoginPass('');
    if (data.recoveryKey) {
      setNewRecoveryBanner(data.recoveryKey);
    }
    showToast(`Signed in as Admin: ${data.username} (Free Watch Access Enabled)`);
  };

  const handleAdminGoogleLogin = async () => {
    setAuthError(null);
    setGoogleAuthLoading(true);
    try {
      const { idToken } = await signInWithGooglePopup();
      const res = await fetch('/api/admin/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Google Admin verification failed.');
        return;
      }
      setNeedsSetup(false);
      setAdminAuth(data.token, data.username, data.staff || null);
      showToast(`Admin Google Sign-In verified (${data.staff?.name || data.username})!`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In cancelled.');
    } finally {
      setGoogleAuthLoading(false);
    }
  };

  const handleAdminResetViaGoogle = async () => {
    if (!resetAdminUser || resetAdminUser.trim().length < 3 || resetAdminPass.length < 6) {
      setAuthError('Enter your new Admin Username (min 3 chars) and Password (min 6 chars) first.');
      return;
    }
    setAuthError(null);
    setGoogleAuthLoading(true);
    try {
      const { idToken } = await signInWithGooglePopup();
      const res = await fetch('/api/admin/auth/reset-via-google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken,
          newUsername: resetAdminUser,
          newPassword: resetAdminPass,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Google recovery failed.');
        return;
      }
      setForgotAdminMode(false);
      setAdminAuth(data.token, data.username);
      showToast(`Admin credentials reset via Google! Signed in as ${data.username}`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google verification cancelled.');
    } finally {
      setGoogleAuthLoading(false);
    }
  };

  const handleAdminResetWithKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch('/api/admin/auth/reset-with-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recoveryKey: recoveryKeyInput,
        newUsername: resetAdminUser,
        newPassword: resetAdminPass,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || 'Invalid recovery key.');
      return;
    }
    setForgotAdminMode(false);
    setAdminAuth(data.token, data.username);
    showToast(`Admin credentials reset! Signed in as ${data.username}`);
  };

  const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  const uploadBlobWithProgress = (
    url: string,
    headers: Record<string, string>,
    body: Blob,
    onProgress: (loadedBytes: number) => void
  ): Promise<{ status: number; data: { url?: string; sizeMb?: number; error?: string } }> => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      activeXhrsRef.current.add(xhr);
      xhr.open('POST', url, true);
      xhr.timeout = 120000;
      for (const [k, v] of Object.entries(headers)) {
        xhr.setRequestHeader(k, v);
      }

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          onProgress(ev.loaded);
        }
      };

      const cleanup = () => {
        activeXhrsRef.current.delete(xhr);
      };

      xhr.onload = () => {
        cleanup();
        let data: { url?: string; sizeMb?: number; error?: string } = {};
        try {
          data = JSON.parse(xhr.responseText || '{}');
        } catch {
          data = { error: xhr.statusText || `HTTP ${xhr.status} upload error` };
        }
        resolve({ status: xhr.status, data });
      };

      xhr.onerror = () => {
        cleanup();
        reject(new Error('Network error during upload. Check your connection.'));
      };

      xhr.ontimeout = () => {
        cleanup();
        reject(new Error('Upload request timed out.'));
      };

      xhr.onabort = () => {
        cleanup();
        reject(new Error('Upload cancelled.'));
      };

      xhr.send(body);
    });
  };

  const cancelActiveUpload = () => {
    uploadCancelledRef.current = true;
    for (const xhr of Array.from(activeXhrsRef.current)) {
      xhr.abort();
    }
    activeXhrsRef.current.clear();
  };

  const handleFileUpload = async (file: File, target: 'poster' | 'video') => {
    if (!adminToken) {
      setUploadError('Admin session required. Please sign in again.');
      return;
    }
    uploadCancelledRef.current = false;
    setUploadError(null);
    setUploadingFile(true);
    setUploadingTarget(target);
    setUploadProgress(0);
    setUploadDetail(`0.0 MB / ${formatMb(file.size)}`);

    const encodedName = encodeURIComponent(file.name);
    const totalBytes = Math.max(1, file.size);

    try {
      let resultData: { url?: string; sizeMb?: number; error?: string } = {};

      if (file.size <= 1024 * 1024) {
        const res = await uploadBlobWithProgress(
          `/api/admin/upload?filename=${encodedName}`,
          {
            Authorization: `Bearer ${adminToken}`,
            'x-filename': encodedName,
            'Content-Type': 'application/octet-stream',
          },
          file,
          (loaded) => {
            const pct = Math.min(99, Math.round((loaded / totalBytes) * 1000) / 10);
            setUploadProgress(pct);
            setUploadDetail(`${formatMb(loaded)} / ${formatMb(totalBytes)}`);
          }
        );
        if (res.status === 401) {
          setAdminAuth(null, null);
          throw new Error('Admin session expired. Please sign in again.');
        }
        if (res.status < 200 || res.status >= 300) {
          throw new Error(res.data.error || `Upload failed (HTTP ${res.status})`);
        }
        resultData = res.data;
        setUploadProgress(100);
      } else {
        const chunkSize =
          file.size <= 25 * 1024 * 1024
            ? 1024 * 1024
            : file.size <= 100 * 1024 * 1024
            ? 4 * 1024 * 1024
            : 8 * 1024 * 1024;
        const totalChunks = Math.ceil(file.size / chunkSize);
        const uploadId = `sf_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        const startedAt = Date.now();
        const chunkLoaded = new Float64Array(totalChunks);
        let completedChunks = 0;

        const updateParallelProgress = () => {
          let sumLoaded = 0;
          for (let k = 0; k < totalChunks; k++) sumLoaded += chunkLoaded[k];
          sumLoaded = Math.min(totalBytes, sumLoaded);
          const pct = Math.min(97, Math.round((sumLoaded / totalBytes) * 1000) / 10);
          const elapsedSec = Math.max(0.5, (Date.now() - startedAt) / 1000);
          const speedBps = sumLoaded / elapsedSec;
          const speedMbps = (speedBps / (1024 * 1024)).toFixed(1);
          const remainingSec = speedBps > 0 ? Math.max(0, Math.round((totalBytes - sumLoaded) / speedBps)) : 0;
          const etaLabel =
            remainingSec >= 60
              ? `~${Math.floor(remainingSec / 60)}m ${remainingSec % 60}s left`
              : `~${remainingSec}s left`;
          setUploadProgress(pct);
          setUploadDetail(
            `${formatMb(sumLoaded)} / ${formatMb(totalBytes)} · ${speedMbps} MB/s · ${etaLabel} (${completedChunks}/${totalChunks})`
          );
        };

        const sendSingleChunk = async (i: number, labelPrefix?: string) => {
          const start = i * chunkSize;
          const end = Math.min(file.size, start + chunkSize);
          const chunkBlob = file.slice(start, end);
          const chunkBytes = end - start;

          let lastErr: Error | null = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            if (uploadCancelledRef.current) {
              throw new Error('Upload cancelled.');
            }
            try {
              const url = `/api/admin/upload/chunk?uploadId=${encodeURIComponent(uploadId)}&chunkIndex=${i}&totalChunks=${totalChunks}&deferFinalize=1&filename=${encodedName}`;
              const res = await uploadBlobWithProgress(
                url,
                {
                  Authorization: `Bearer ${adminToken}`,
                  'x-upload-id': uploadId,
                  'x-chunk-index': String(i),
                  'x-total-chunks': String(totalChunks),
                  'x-defer-finalize': '1',
                  'x-filename': encodedName,
                  'Content-Type': 'application/octet-stream',
                },
                chunkBlob,
                (loaded) => {
                  if (labelPrefix) {
                    setUploadDetail(`${labelPrefix} (Part ${i + 1}/${totalChunks})`);
                  } else {
                    chunkLoaded[i] = Math.min(loaded, chunkBytes);
                    updateParallelProgress();
                  }
                }
              );

              if (res.status === 401) {
                setAdminAuth(null, null);
                throw new Error('Admin session expired. Please sign in again.');
              }
              if (res.status < 200 || res.status >= 300) {
                throw new Error(res.data.error || `Part ${i + 1}/${totalChunks} failed (HTTP ${res.status})`);
              }
              chunkLoaded[i] = chunkBytes;
              completedChunks += 1;
              if (!labelPrefix) updateParallelProgress();
              return;
            } catch (err) {
              if (uploadCancelledRef.current) throw err;
              chunkLoaded[i] = 0;
              lastErr = err instanceof Error ? err : new Error('Chunk upload failed');
              if (lastErr.message.includes('Admin session expired')) throw lastErr;
              if (attempt < 2) {
                await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
              }
            }
          }
          throw lastErr || new Error(`Part ${i + 1}/${totalChunks} failed.`);
        };

        // Upload up to 4 chunks in parallel for 3x-5x faster large movie uploads
        const concurrency = Math.min(4, totalChunks);
        let nextIdx = 0;
        const worker = async () => {
          while (true) {
            if (uploadCancelledRef.current) return;
            const current = nextIdx;
            nextIdx += 1;
            if (current >= totalChunks) return;
            await sendSingleChunk(current);
          }
        };
        await Promise.all(Array.from({ length: concurrency }, () => worker()));

        // Finalize & auto-recover any missing chunks seamlessly
        for (let healRound = 0; healRound <= 4; healRound++) {
          if (uploadCancelledRef.current) {
            throw new Error('Upload cancelled.');
          }
          setUploadProgress(98);
          setUploadDetail('Finalizing & optimizing video...');
          const finRes = await fetch('/api/admin/upload/finalize', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminToken}`,
            },
            body: JSON.stringify({ uploadId, totalChunks, filename: file.name }),
          });
          const finData = await finRes.json().catch(() => ({}));
          if (finRes.status === 401) {
            setAdminAuth(null, null);
            throw new Error('Admin session expired. Please sign in again.');
          }
          if (
            finRes.status === 409 &&
            finData.code === 'MISSING_CHUNKS' &&
            Array.isArray(finData.missingIndices) &&
            finData.missingIndices.length > 0 &&
            healRound < 4
          ) {
            const missing: number[] = finData.missingIndices;
            for (let m = 0; m < missing.length; m++) {
              await sendSingleChunk(
                missing[m],
                `Recovering ${missing.length} missing part(s) (${m + 1}/${missing.length})`
              );
            }
            continue;
          }
          if (!finRes.ok) {
            throw new Error(finData.error || `Finalize failed (HTTP ${finRes.status})`);
          }
          resultData = finData;
          setUploadProgress(100);
          break;
        }
      }

      if (!resultData.url) {
        throw new Error('Server did not return uploaded file URL.');
      }

      if (target === 'poster') {
        setFormPosterUrl(resultData.url);
      } else {
        setFormVideoUrl(resultData.url);
        if (resultData.sizeMb) setFormSizeMb(resultData.sizeMb);
      }

      // If editing an existing title, immediately attach the uploaded file to that title too
      if (editingTitleId) {
        const patchBody =
          target === 'poster'
            ? { posterUrl: resultData.url, backdropUrl: resultData.url }
            : { videoUrl: resultData.url, sizeMb: resultData.sizeMb || formSizeMb };
        await fetch(`/api/admin/titles/${editingTitleId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify(patchBody),
        });
        await Promise.all([loadAdminData(adminToken), refreshCatalog()]);
      }

      showToast(`Uploaded & ready (${resultData.sizeMb || 1} MB MP4): ${file.name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to upload file from your PC.';
      setUploadError(msg);
      showToast(msg);
    } finally {
      activeXhrsRef.current.clear();
      setUploadingFile(false);
      setUploadingTarget(null);
      setUploadDetail('');
    }
  };

  const resetMovieForm = () => {
    setEditingTitleId(null);
    setFormTitle('');
    setFormTitleFr('');
    setFormType('movie');
    setFormVj('VJ Junior');
    setFormYear(2026);
    setFormDuration('2h 05m');
    setFormTags('Action, Crime');
    setFormSynopsis('');
    setFormPosterUrl('/src/assets/images/poster_crime_shadow_1795980292484.jpg');
    setFormVideoUrl('');
    setFormSizeMb(750);
    setFormIsFree(false);
    setFormIsFeatured(false);
    setFormStatus('published');
    setUploadError(null);
    setUploadProgress(0);
  };

  const startEditTitle = (item: TitleItem) => {
    setEditingTitleId(item.id);
    setFormTitle(item.title);
    setFormTitleFr(item.titleFr);
    setFormType(item.type);
    setFormVj(item.vjName);
    setFormYear(item.year);
    setFormDuration(item.duration);
    setFormTags(item.tags.join(', '));
    setFormSynopsis(item.synopsis);
    setFormPosterUrl(item.posterUrl);
    setFormVideoUrl(item.videoUrl);
    setFormSizeMb(item.sizeMb || 750);
    setFormIsFree(item.isFree);
    setFormIsFeatured(item.isFeatured);
    setFormStatus(item.status);
    setUploadError(null);
    setActiveTab('content');
  };

  const saveMovieOrSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    if (formType === 'movie' && !formVideoUrl.trim()) {
      setUploadError(
        'Please upload a movie video file from your PC (click the Video button above) or paste a video URL before publishing.'
      );
      showToast('Upload your movie video file first before publishing.');
      return;
    }
    setUploadError(null);
    const payload = {
      title: formTitle,
      titleFr: formTitleFr || formTitle,
      type: formType,
      vjName: formVj,
      year: formYear,
      duration: formDuration,
      tags: formTags,
      synopsis: formSynopsis,
      posterUrl: formPosterUrl,
      backdropUrl: formPosterUrl,
      videoUrl: formVideoUrl,
      sizeMb: formSizeMb,
      isFree: formIsFree,
      isFeatured: formIsFeatured,
      status: formStatus,
      seasons:
        formType === 'series' && !editingTitleId
          ? [
              {
                seasonNumber: 1,
                title: 'Season 1',
                totalSizeMb: 620,
                episodes: [
                  {
                    id: `ep-${Date.now()}-1`,
                    episodeNumber: 1,
                    title: 'Episode 1',
                    duration: '45m',
                    videoUrl: formVideoUrl,
                    sizeMb: 310,
                  },
                ],
              },
            ]
          : undefined,
    };

    const url = editingTitleId ? `/api/admin/titles/${editingTitleId}` : '/api/admin/titles';
    const method = editingTitleId ? 'PATCH' : 'POST';
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const savedData = await res.json().catch(() => ({}));
      if (savedData.title) {
        persistTitleToFirestore(savedData.title).catch(() => {});
      }
      showToast(editingTitleId ? 'Movie details updated & saved permanently!' : 'New title uploaded, published & saved to collection!');
      resetMovieForm();
      await Promise.all([loadAdminData(adminToken), refreshCatalog(), refreshNotifications()]);
    }
  };

  const deleteTitle = async (id: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/titles/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) {
      deleteTitleFromFirestore(id).catch(() => {});
      showToast('Title deleted.');
      await Promise.all([loadAdminData(adminToken), refreshCatalog()]);
    }
  };

  const updateMovieRequest = async (id: string, status: 'pending' | 'uploaded', adminMessage: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/requests/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status, adminMessage }),
    });
    if (res.ok) {
      showToast(`Request updated to ${status}`);
      await Promise.all([refreshRequests(), refreshNotifications()]);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        theme: themeVal,
        activeNotifications: activeNotifVal,
        mtnMomoNumber: mtnNumber,
        mtnAccountName: mtnName,
        airtelMoneyNumber: airtelNumber,
        airtelAccountName: airtelName,
        cardGatewayLabel: cardLabel,
        supportFacebook: supportFacebookVal,
      }),
    });
    if (res.ok) {
      await refreshCatalog();
      showToast('Theme, Notifications & Subscription Deposit Contacts updated!');
    }
  };

  const changeAdminCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    const res = await fetch('/api/admin/settings/credentials', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        currentPassword: currPass,
        newUsername: newAdminUser,
        newPassword: newAdminPass,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Failed to update credentials');
      return;
    }
    setAdminAuth(data.token, data.username);
    setCurrPass('');
    setNewAdminUser('');
    setNewAdminPass('');
    showToast(`Admin credentials updated (${data.username})`);
  };

  const exportTransactionsCsv = () => {
    const header = 'Reference,User,Plan,AmountUSD,AmountLocal,Currency,Method,Account,Status,Date\n';
    const rows = transactions
      .map(
        (t) =>
          `${t.reference},${t.userEmail},${t.planId},${t.amountUsd},${t.amountLocal},${t.currency},${t.paymentMethod},${t.phoneOrLast4},${t.status},${t.createdAt}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `streamflix-transactions-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sendAdminReplyText = async (text: string) => {
    if (!adminToken || !text.trim()) return;
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        sessionId: 'public-support',
        text,
        asAdmin: true,
      }),
    });
    if (res.ok) {
      await loadAdminData(adminToken);
    }
  };

  if (!adminToken) {
    return (
      <div className="space-y-8">
        <div className="max-w-md mx-auto rounded-2xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-6 sm:p-8 shadow-xl">
          <div className="flex items-center gap-2.5 mb-2">
            <Shield className="w-6 h-6 text-[#E50914]" />
            <h1 className="font-display text-xl font-bold">
              {forgotAdminMode
                ? 'Reset Admin Password'
                : needsSetup
                ? 'Initial Admin Setup'
                : 'StreamFlix Admin Login'}
            </h1>
          </div>
          <p className="text-xs text-[var(--sf-text-muted)] mb-5">
            {forgotAdminMode
              ? 'Reset your Administrator username & password using your authorized Google account or offline Recovery Key.'
              : needsSetup
              ? 'First-run setup: Create your primary administrator credentials or sign in with your authorized Google Admin account.'
              : 'Sign in with Google or your Admin Personnel credentials for full dashboard controls and free access to all movies.'}
          </p>

          {!authChecked ? (
            <div className="text-xs text-[var(--sf-text-muted)]">Checking admin status...</div>
          ) : forgotAdminMode ? (
            <form onSubmit={handleAdminResetWithKey} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
                  New Admin Username
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={resetAdminUser}
                  onChange={(e) => setResetAdminUser(e.target.value)}
                  placeholder="admin"
                  className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
                  New Admin Password (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={resetAdminPass}
                  onChange={(e) => setResetAdminPass(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3.5 py-2.5 text-sm"
                />
              </div>

              <button
                type="button"
                disabled={googleAuthLoading}
                onClick={handleAdminResetViaGoogle}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-white/90 text-[#111111] py-2.5 px-4 text-xs font-semibold min-h-[42px]"
              >
                <GoogleBadgeIcon className="w-4 h-4" />
                <span>{googleAuthLoading ? '...' : 'Verify & Reset via Authorized Google'}</span>
              </button>

              <div className="flex items-center gap-3 text-[11px] text-[var(--sf-text-muted)]">
                <div className="h-px flex-1 bg-[var(--sf-border)]" />
                <span>or use Recovery Key</span>
                <div className="h-px flex-1 bg-[var(--sf-border)]" />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
                  Offline Recovery Key (e.g. SF-REC-...)
                </label>
                <input
                  type="text"
                  required
                  value={recoveryKeyInput}
                  onChange={(e) => setRecoveryKeyInput(e.target.value.toUpperCase())}
                  placeholder="SF-REC-XXXXXXXX"
                  className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3.5 py-2.5 text-sm font-mono-num"
                />
              </div>

              {authError && (
                <div className="rounded-lg border border-[#E50914]/50 bg-[#E50914]/10 px-3 py-2 text-xs text-white">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] py-3 text-sm font-semibold text-white min-h-[44px]"
              >
                Reset Admin Password with Key
              </button>
              <button
                type="button"
                onClick={() => {
                  setForgotAdminMode(false);
                  setAuthError(null);
                }}
                className="w-full text-center text-xs text-[var(--sf-text-muted)] hover:text-white"
              >
                Back to Admin Login
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <button
                type="button"
                disabled={googleAuthLoading}
                onClick={handleAdminGoogleLogin}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg bg-white hover:bg-white/90 text-[#111111] py-2.5 px-4 text-sm font-semibold min-h-[44px]"
              >
                <GoogleBadgeIcon className="w-4 h-4" />
                <span>{googleAuthLoading ? '...' : 'Sign In with Google (Admin Personnel)'}</span>
              </button>

              <div className="flex items-center gap-3 text-[11px] text-[var(--sf-text-muted)]">
                <div className="h-px flex-1 bg-[var(--sf-border)]" />
                <span>or username &amp; password</span>
                <div className="h-px flex-1 bg-[var(--sf-border)]" />
              </div>

              <form onSubmit={handleAdminAuth} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--sf-text-muted)] mb-1">
                    Admin Username or Personnel Email
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    placeholder="admin"
                    className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-[var(--sf-text-muted)]">
                      Admin Password
                    </label>
                    {!needsSetup && (
                      <button
                        type="button"
                        onClick={() => {
                          setForgotAdminMode(true);
                          setAuthError(null);
                        }}
                        className="text-xs font-semibold text-[#E50914] hover:underline"
                      >
                        Forgot Admin Password?
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3.5 py-2.5 text-sm"
                  />
                </div>
                {authError && (
                  <div className="rounded-lg border border-[#E50914]/50 bg-[#E50914]/10 px-3 py-2 text-xs text-white">
                    {authError}
                  </div>
                )}
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#E50914] hover:bg-[#f41824] py-3 text-sm font-semibold text-white min-h-[44px]"
                >
                  {needsSetup ? 'Create Admin Account & Enter Dashboard' : 'Sign In to Admin Dashboard'}
                </button>
              </form>
            </div>
          )}
        </div>
        <PagePager current="admin" />
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'content', label: 'Content & Upload', icon: <Film className="w-4 h-4" /> },
    { id: 'requests', label: 'Movie Requests', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'customers', label: 'Subscribers', icon: <Users className="w-4 h-4" /> },
    { id: 'finance', label: 'Transactions', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'marketing', label: 'Marketing', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'support', label: 'Support', icon: <Headphones className="w-4 h-4" /> },
    { id: 'settings', label: 'Administration', icon: <Settings className="w-4 h-4" /> },
  ];

  const qSearch = (custSearch || globalSearch).trim().toLowerCase();
  const filteredSubs = subscribers.filter((s) => {
    if (!qSearch) return true;
    return (
      s.fullName.toLowerCase().includes(qSearch) ||
      s.email.toLowerCase().includes(qSearch) ||
      s.phone.toLowerCase().includes(qSearch) ||
      s.id.toLowerCase().includes(qSearch)
    );
  });

  const filteredAdminTitles = adminTitles.filter((item) => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return true;
    return item.title.toLowerCase().includes(q) || item.vjName.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {newRecoveryBanner && (
        <div className="rounded-xl border border-[#22C55E]/50 bg-[#22C55E]/15 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <strong className="text-[#22C55E]">Important — Save Your Admin Recovery Key:</strong>{' '}
            <span className="font-mono-num text-sm font-bold text-white ml-1">{newRecoveryBanner}</span>
            <span className="text-[var(--sf-text-muted)] ml-2">(Use this key if you ever forget your Admin password)</span>
          </div>
          <button
            type="button"
            onClick={() => setNewRecoveryBanner(null)}
            className="rounded border border-white/20 px-3 py-1 font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--sf-border)]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">StreamFlix Admin Console</h1>
          <p className="text-xs text-[var(--sf-text-muted)] flex flex-wrap items-center gap-2 mt-0.5">
            <span>
              Signed in as <strong className="text-[var(--sf-text)]">{adminStaff?.name || adminUsername}</strong>
            </span>
            <span className="rounded bg-[#22C55E]/20 text-[#22C55E] px-2 py-0.5 text-[11px] font-semibold">
              {adminStaff?.fullAccess !== false ? 'Full-Access Personnel' : adminStaff?.role} · Free Movie Access Active
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--sf-text-muted)] absolute left-3 top-2.5" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search titles, reports, users..."
              className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] pl-8 pr-3 py-2 text-xs w-48 sm:w-56"
            />
          </div>
          <button
            type="button"
            onClick={() => navigate('movies')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#22C55E] text-black hover:bg-[#1ea850] px-3 py-2 text-xs font-bold min-h-[38px]"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Watch Movies Free</span>
          </button>
          <button
            type="button"
            onClick={() => loadAdminData(adminToken)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3 py-2 text-xs font-semibold min-h-[38px]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setAdminAuth(null, null, null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E50914]/50 px-3 py-2 text-xs font-semibold text-[#E50914] min-h-[38px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Admin Sidebar */}
        <aside className="lg:col-span-3 flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[42px] ${
                activeTab === tab.id
                  ? 'bg-[#E50914] text-white'
                  : 'border border-[var(--sf-border)] bg-[var(--sf-surface)] text-[var(--sf-text-muted)] hover:text-[var(--sf-text)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </aside>

        {/* Admin Workspace */}
        <div className="lg:col-span-9 space-y-6">
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
                  <div className="text-xs text-[var(--sf-text-muted)]">Registered Users</div>
                  <div className="font-mono-num text-2xl font-bold mt-1">{overview.metrics.registeredUsers}</div>
                </div>
                <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
                  <div className="text-xs text-[var(--sf-text-muted)]">Active Subscribers</div>
                  <div className="font-mono-num text-2xl font-bold mt-1 text-[#22C55E]">
                    {overview.metrics.activeSubscribers}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
                  <div className="text-xs text-[var(--sf-text-muted)]">Concurrent Streams</div>
                  <div className="font-mono-num text-2xl font-bold mt-1">{overview.metrics.concurrentStreams}</div>
                </div>
                <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4">
                  <div className="text-xs text-[var(--sf-text-muted)]">Verified Revenue</div>
                  <div className="font-mono-num text-2xl font-bold mt-1">
                    ${overview.metrics.totalRevenueUsd.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 space-y-3">
                  <h3 className="font-display font-bold text-sm">Top Streamed Titles</h3>
                  <div className="space-y-2 text-xs">
                    {overview.topTitles.map((t) => (
                      <div key={t.id} className="flex items-center justify-between">
                        <span className="truncate pr-2">
                          {t.title} ({t.vjName})
                        </span>
                        <span className="font-mono-num text-[var(--sf-text-muted)]">
                          {t.views.toLocaleString()} views
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-4 space-y-3">
                  <h3 className="font-display font-bold text-sm">Recent Security &amp; Audit Events</h3>
                  <div className="space-y-2 text-xs max-h-44 overflow-y-auto">
                    {overview.auditLogs.slice(0, 8).map((log) => (
                      <div key={log.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          <strong>{log.actor}</strong>: {log.action}
                        </span>
                        <span className="font-mono-num text-[11px] text-[var(--sf-text-muted)] shrink-0">
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'content' && (
            <div className="space-y-6">
              <form
                onSubmit={saveMovieOrSeries}
                className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold flex items-center gap-2">
                    {editingTitleId ? <Edit3 className="w-4 h-4 text-[#E50914]" /> : <Plus className="w-4 h-4 text-[#E50914]" />}
                    <span>{editingTitleId ? 'Edit Movie / Series Details' : 'Upload New Movie or Series'}</span>
                  </h2>
                  {editingTitleId && (
                    <button
                      type="button"
                      onClick={resetMovieForm}
                      className="text-xs text-[var(--sf-text-muted)] hover:text-white"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Title (English)</label>
                    <input
                      type="text"
                      required
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Title (French)</label>
                    <input
                      type="text"
                      value={formTitleFr}
                      onChange={(e) => setFormTitleFr(e.target.value)}
                      className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Content Type</label>
                    <select
                      value={formType}
                      onChange={(e) => setFormType(e.target.value as 'movie' | 'series')}
                      className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                    >
                      <option value="movie">Movie</option>
                      <option value="series">Series</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--sf-text-muted)] mb-1">VJ Name</label>
                    <input
                      type="text"
                      required
                      value={formVj}
                      onChange={(e) => setFormVj(e.target.value)}
                      className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Release Year</label>
                    <input
                      type="number"
                      value={formYear}
                      onChange={(e) => setFormYear(Number(e.target.value))}
                      className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Duration</label>
                    <input
                      type="text"
                      value={formDuration}
                      onChange={(e) => setFormDuration(e.target.value)}
                      className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[var(--sf-text-muted)] mb-1">
                      Categories / Tags (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={formTags}
                      onChange={(e) => setFormTags(e.target.value)}
                      placeholder="Action, Crime, Adventure, Hollywood"
                      className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Publish State</label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as TitleItem['status'])}
                      className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                      <option value="processing">Processing</option>
                      <option value="scheduled">Scheduled</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Synopsis</label>
                  <textarea
                    rows={2}
                    value={formSynopsis}
                    onChange={(e) => setFormSynopsis(e.target.value)}
                    className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="block text-xs text-[var(--sf-text-muted)]">
                      High-Res Poster (Upload from PC or Paste URL)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={formPosterUrl}
                        onChange={(e) => setFormPosterUrl(e.target.value)}
                        className="flex-1 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                      />
                      <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs font-semibold cursor-pointer hover:border-[#E50914]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingTarget === 'poster' ? `${uploadProgress}%` : 'Poster'}</span>
                        <input
                          type="file"
                          accept="image/*,.jpg,.jpeg,.png,.webp,.avif,.gif,.bmp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) handleFileUpload(f, 'poster');
                          }}
                        />
                      </label>
                    </div>
                    {formPosterUrl && (
                      <div className="flex items-center gap-2.5 pt-1">
                        <img
                          src={formPosterUrl}
                          alt="Poster preview"
                          className="h-14 w-10 rounded object-cover border border-[var(--sf-border)] bg-[var(--sf-bg)]"
                        />
                        <span className="text-[11px] text-[var(--sf-text-muted)] truncate">
                          Poster ready: {formPosterUrl}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs text-[var(--sf-text-muted)]">
                      Movie Video File from PC (.mp4, .webm, .mov, .mkv, .avi) or Stream URL
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={formVideoUrl}
                        onChange={(e) => setFormVideoUrl(e.target.value)}
                        placeholder="Upload from PC or paste stream URL"
                        className="flex-1 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                      />
                      <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs font-semibold cursor-pointer hover:border-[#E50914]">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingTarget === 'video' ? `${uploadProgress}%` : 'Video'}</span>
                        <input
                          type="file"
                          accept="video/*,.mp4,.webm,.mov,.mkv,.avi,.m4v,.3gp,.mpeg,.mpg,.ts,.ogv"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) handleFileUpload(f, 'video');
                          }}
                        />
                      </label>
                    </div>
                    {formVideoUrl && (
                      <div className="text-[11px] text-[#22C55E] truncate">
                        Video attached ({formSizeMb} MB): {formVideoUrl}
                      </div>
                    )}
                  </div>
                </div>

                {uploadingFile && (
                  <div className="space-y-1.5 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--sf-text-muted)]">
                        Uploading {uploadingTarget === 'poster' ? 'poster image' : 'movie video'} from PC
                        {uploadDetail ? ` (${uploadDetail})` : '...'}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num font-semibold">{uploadProgress}%</span>
                        <button
                          type="button"
                          onClick={cancelActiveUpload}
                          className="rounded border border-[#E50914]/50 px-2 py-0.5 text-[11px] font-semibold text-[#E50914] hover:bg-[#E50914]/10"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--sf-surface)] overflow-hidden border border-[var(--sf-border)]">
                      <div
                        className="h-full bg-[#E50914] transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {uploadError && (
                  <div className="rounded-lg border border-[#E50914]/50 bg-[#E50914]/10 px-3 py-2 text-xs text-white">
                    Upload error: {uploadError}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-5 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIsFree}
                      onChange={(e) => setFormIsFree(e.target.checked)}
                      className="accent-[#E50914]"
                    />
                    <span>Free Movie (No Subscription Required)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIsFeatured}
                      onChange={(e) => setFormIsFeatured(e.target.checked)}
                      className="accent-[#E50914]"
                    />
                    <span>Feature in Homepage Hero Carousel</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={uploadingFile}
                  className="rounded-lg bg-[#E50914] hover:bg-[#f41824] disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white min-h-[42px]"
                >
                  {uploadingFile
                    ? `Uploading ${uploadingTarget || 'media'} (${uploadProgress}%)...`
                    : editingTitleId
                    ? 'Save Movie Changes'
                    : 'Upload & Publish Title'}
                </button>
              </form>

              {/* Catalogue Table with Edit & Delete */}
              <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--sf-border)] text-[var(--sf-text-muted)]">
                    <tr>
                      <th className="p-3">Title</th>
                      <th className="p-3">Type</th>
                      <th className="p-3">VJ</th>
                      <th className="p-3">Year</th>
                      <th className="p-3">Video File</th>
                      <th className="p-3">Access</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sf-border)]">
                    {filteredAdminTitles.map((item) => (
                      <tr key={item.id}>
                        <td className="p-3 font-semibold">{item.title}</td>
                        <td className="p-3 uppercase text-[var(--sf-text-muted)]">{item.type}</td>
                        <td className="p-3">{item.vjName}</td>
                        <td className="p-3 font-mono-num">{item.year}</td>
                        <td className="p-3">
                          {item.videoUrl ? (
                            <span className="text-[#22C55E] font-semibold">MP4 Ready ({item.sizeMb} MB)</span>
                          ) : (
                            <span className="text-[#F59E0B]">No Video Uploaded</span>
                          )}
                        </td>
                        <td className="p-3">
                          <span className={item.isFree ? 'text-[#22C55E]' : 'text-[var(--sf-text-muted)]'}>
                            {item.isFree ? 'Free' : 'Paid'}
                          </span>
                        </td>
                        <td className="p-3 capitalize">{item.status}</td>
                        <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openWatch(item)}
                            className="inline-flex items-center gap-1 rounded bg-[#22C55E]/20 text-[#22C55E] px-2.5 py-1 hover:bg-[#22C55E] hover:text-black font-semibold"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Watch Free</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditTitle(item)}
                            className="inline-flex items-center gap-1 rounded border border-[var(--sf-border)] px-2.5 py-1 hover:border-[#E50914]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteTitle(item.id)}
                            className="inline-flex items-center gap-1 rounded border border-[#E50914]/40 text-[#E50914] px-2.5 py-1 hover:bg-[#E50914] hover:text-white"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'requests' && (
            <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--sf-border)] text-[var(--sf-text-muted)]">
                  <tr>
                    <th className="p-3">Movie</th>
                    <th className="p-3">Type / VJ</th>
                    <th className="p-3">User</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Admin Message</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sf-border)]">
                  {requests.map((r) => (
                    <tr key={r.id}>
                      <td className="p-3 font-semibold">{r.movieName}</td>
                      <td className="p-3">
                        {r.movieType} · {r.vjName}
                      </td>
                      <td className="p-3 text-[var(--sf-text-muted)]">{r.userEmail}</td>
                      <td className="p-3">
                        <span className={r.status === 'uploaded' ? 'text-[#22C55E] font-semibold' : 'text-[#F59E0B] font-semibold'}>
                          {r.status === 'uploaded' ? 'Uploaded' : 'Pending'}
                        </span>
                      </td>
                      <td className="p-3">{r.adminMessage}</td>
                      <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateMovieRequest(
                              r.id,
                              'uploaded',
                              'Uploaded in HD with EN/FR subtitles!'
                            )
                          }
                          className="rounded bg-[#22C55E] text-black font-semibold px-2.5 py-1"
                        >
                          Mark Uploaded
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateMovieRequest(r.id, 'pending', 'Queued for VJ recording.')
                          }
                          className="rounded border border-[var(--sf-border)] px-2.5 py-1"
                        >
                          Pending
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'customers' && (
            <div className="space-y-4">
              <input
                type="text"
                value={custSearch}
                onChange={(e) => setCustSearch(e.target.value)}
                placeholder="Search subscribers by name, email, phone, or ID..."
                className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-4 py-2.5 text-sm"
              />
              <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--sf-border)] text-[var(--sf-text-muted)]">
                    <tr>
                      <th className="p-3">Customer</th>
                      <th className="p-3">Plan / Status</th>
                      <th className="p-3">Offline Ledger (10/10)</th>
                      <th className="p-3">Active Streams</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sf-border)]">
                    {filteredSubs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-[var(--sf-text-muted)]">
                          No registered customers yet.
                        </td>
                      </tr>
                    ) : (
                      filteredSubs.map((s) => (
                        <tr key={s.id}>
                          <td className="p-3">
                            <div className="font-semibold">{s.fullName}</div>
                            <div className="text-[var(--sf-text-muted)]">
                              {s.email} {s.phone ? `· ${s.phone}` : ''}
                            </div>
                          </td>
                          <td className="p-3">
                            <div>{s.subscription.planId || 'Free'}</div>
                            <div className="text-[var(--sf-text-muted)] capitalize">{s.subscription.status}</div>
                          </td>
                          <td className="p-3 font-mono-num">
                            {s.subscription.cycleMovieDownloadsUsed}/10 movies ·{' '}
                            {s.subscription.cycleSeasonDownloadsUsed}/10 seasons
                          </td>
                          <td className="p-3 font-mono-num">{s.activeStreams.length} / 5</td>
                          <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setResetSubTarget(s);
                                setResetSubPass('');
                              }}
                              className="inline-flex items-center gap-1 rounded border border-[var(--sf-border)] px-2.5 py-1 hover:border-[#E50914]"
                            >
                              <KeyRound className="w-3 h-3" />
                              <span>Reset Password</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/admin/subscribers/${s.id}/revoke-sessions`, {
                                  method: 'POST',
                                  headers: { Authorization: `Bearer ${adminToken}` },
                                });
                                await loadAdminData(adminToken);
                                showToast('All device sessions revoked for subscriber.');
                              }}
                              className="rounded border border-[var(--sf-border)] px-2.5 py-1 hover:border-[#E50914]"
                            >
                              Revoke Devices
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {resetSubTarget && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await fetch(`/api/admin/subscribers/${resetSubTarget.id}/reset-password`, {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${adminToken}`,
                      },
                      body: JSON.stringify({ newPassword: resetSubPass }),
                    });
                    const d = await res.json();
                    if (res.ok) {
                      showToast(`Password reset for subscriber ${d.email}!`);
                      setResetSubTarget(null);
                      setResetSubPass('');
                    } else {
                      showToast(d.error || 'Could not reset password.');
                    }
                  }}
                  className="rounded-xl border border-[#E50914]/40 bg-[var(--sf-surface)] p-4 flex flex-wrap items-center gap-3"
                >
                  <span className="text-xs font-semibold">
                    Reset password for {resetSubTarget.fullName} ({resetSubTarget.email}):
                  </span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={resetSubPass}
                    onChange={(e) => setResetSubPass(e.target.value)}
                    placeholder="New customer password (min 6)"
                    className="flex-1 min-w-[200px] rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#E50914] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetSubTarget(null)}
                    className="text-xs text-[var(--sf-text-muted)]"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>
          )}

          {activeTab === 'finance' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Transactions &amp; Reconciliation</h2>
                <button
                  type="button"
                  onClick={exportTransactionsCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--sf-border)] bg-[var(--sf-surface)] px-3.5 py-2 text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
              <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--sf-border)] text-[var(--sf-text-muted)]">
                    <tr>
                      <th className="p-3">Ref</th>
                      <th className="p-3">Subscriber</th>
                      <th className="p-3">Plan</th>
                      <th className="p-3">Method</th>
                      <th className="p-3">Amount</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--sf-border)]">
                    {transactions.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-[var(--sf-text-muted)]">
                          No transactions recorded yet.
                        </td>
                      </tr>
                    ) : (
                      transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="p-3 font-mono-num font-semibold">{tx.reference}</td>
                          <td className="p-3">{tx.userEmail}</td>
                          <td className="p-3">{tx.planId}</td>
                          <td className="p-3 uppercase">{tx.paymentMethod.replace('_', ' ')}</td>
                          <td className="p-3 font-mono-num">
                            ${tx.amountUsd.toFixed(2)} ({tx.amountLocal.toLocaleString()} {tx.currency})
                          </td>
                          <td className="p-3 capitalize font-semibold">{tx.status}</td>
                          <td className="p-3 text-right space-x-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/admin/transactions/${tx.id}`, {
                                  method: 'PATCH',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    Authorization: `Bearer ${adminToken}`,
                                  },
                                  body: JSON.stringify({ status: 'refunded' }),
                                });
                                await loadAdminData(adminToken);
                              }}
                              className="rounded border border-[var(--sf-border)] px-2 py-1"
                            >
                              Refund
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'analytics' && overview && (
            <AnalyticsModule overview={overview} onExportCsv={exportTransactionsCsv} />
          )}

          {activeTab === 'marketing' && (
            <MarketingModule
              adminToken={adminToken}
              banners={marketingBanners}
              discountCodes={discountCodes}
              campaigns={campaigns}
              onRefresh={() => loadAdminData(adminToken)}
              onRefreshPublic={async () => {
                await Promise.all([refreshCatalog(), refreshNotifications()]);
              }}
              showToast={showToast}
            />
          )}

          {activeTab === 'support' && (
            <SupportModule
              adminToken={adminToken}
              tickets={supportTickets}
              cannedReplies={cannedReplies}
              chatMessages={chatMessages}
              onRefresh={() => loadAdminData(adminToken)}
              onSendChatReply={sendAdminReplyText}
              showToast={showToast}
            />
          )}

          {activeTab === 'settings' && (
            <AdministrationSecurityModule
              adminToken={adminToken}
              staffUsers={staffUsers}
              rolePermissions={rolePermissions}
              allPermissions={allPermissions}
              fullAccessCount={fullAccessCount}
              maxFullAccess={maxFullAccess}
              auditLogs={overview?.auditLogs || []}
              onRefreshStaff={() => loadAdminData(adminToken)}
              onRegenerateRecoveryKey={async () => {
                const res = await fetch('/api/admin/security/regenerate-recovery-key', {
                  method: 'POST',
                  headers: { Authorization: `Bearer ${adminToken}` },
                });
                const d = await res.json();
                return res.ok ? d.recoveryKey : null;
              }}
              showToast={showToast}
              credentialsSection={
                <form
                  onSubmit={changeAdminCredentials}
                  className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-4"
                >
                  <h2 className="font-display text-lg font-bold">Change Primary Admin Username &amp; Password</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Current Password</label>
                      <input
                        type="password"
                        required
                        value={currPass}
                        onChange={(e) => setCurrPass(e.target.value)}
                        className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--sf-text-muted)] mb-1">New Admin Username</label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        value={newAdminUser}
                        onChange={(e) => setNewAdminUser(e.target.value)}
                        className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--sf-text-muted)] mb-1">New Admin Password</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newAdminPass}
                        onChange={(e) => setNewAdminPass(e.target.value)}
                        className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] hover:border-[#E50914] px-4 py-2 text-xs font-semibold"
                  >
                    Update Admin Credentials
                  </button>
                </form>
              }
              settingsSection={
                <form
                  onSubmit={saveSettings}
                  className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-surface)] p-5 space-y-4"
                >
                  <h2 className="font-display text-lg font-bold flex items-center gap-2">
                    <Palette className="w-5 h-5 text-[#E50914]" />
                    <span>Theme, Notifications &amp; Deposit Contacts</span>
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-[var(--sf-text-muted)] mb-1">Application Theme</label>
                      <select
                        value={themeVal}
                        onChange={(e) => setThemeVal(e.target.value as ThemeId)}
                        className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2.5 text-sm"
                      >
                        <option value="streamflix-red">StreamFlix Red Dark (Approved Default)</option>
                        <option value="midnight-cinema">Midnight Cinema Blue</option>
                        <option value="emerald-vault">Emerald Vault Dark</option>
                        <option value="light-studio">Light Studio</option>
                      </select>
                    </div>

                    <div className="flex items-end pb-2">
                      <label className="inline-flex items-center gap-2.5 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeNotifVal}
                          onChange={(e) => setActiveNotifVal(e.target.checked)}
                          className="accent-[#E50914] w-4 h-4"
                        />
                        <span>Active Release Notifications Enabled</span>
                      </label>
                    </div>

                    <div>
                      <label className="block text-xs text-[var(--sf-text-muted)] mb-1">
                        MTN Mobile Money Deposit Number
                      </label>
                      <input
                        type="text"
                        value={mtnNumber}
                        onChange={(e) => setMtnNumber(e.target.value)}
                        className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--sf-text-muted)] mb-1">
                        MTN Account Name
                      </label>
                      <input
                        type="text"
                        value={mtnName}
                        onChange={(e) => setMtnName(e.target.value)}
                        className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--sf-text-muted)] mb-1">
                        Airtel Money Deposit Number
                      </label>
                      <input
                        type="text"
                        value={airtelNumber}
                        onChange={(e) => setAirtelNumber(e.target.value)}
                        className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--sf-text-muted)] mb-1">
                        Airtel Account Name
                      </label>
                      <input
                        type="text"
                        value={airtelName}
                        onChange={(e) => setAirtelName(e.target.value)}
                        className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[var(--sf-text-muted)] mb-1">
                        Facebook Page Name or Profile URL
                      </label>
                      <input
                        type="text"
                        value={supportFacebookVal}
                        onChange={(e) => setSupportFacebookVal(e.target.value)}
                        placeholder="Biiro Asadi or https://www.facebook.com/..."
                        className="w-full rounded-lg border border-[var(--sf-border)] bg-[var(--sf-bg)] px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save Platform Settings</span>
                  </button>
                </form>
              }
            />
          )}
        </div>
      </div>

      <PagePager current="admin" />
    </div>
  );
};
