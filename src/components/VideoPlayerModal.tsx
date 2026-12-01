import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Monitor,
  Pause,
  Play,
  Share2,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ActiveStreamSession } from '../types';

const QUALITIES = ['Auto (720p)', '1080p Full HD', '720p Mobile', '480p SD', '360p Data Saver'];

export const VideoPlayerModal: React.FC = () => {
  const {
    playingContext,
    closePlayer,
    userToken,
    adminToken,
    setShareTarget,
    lang,
    t,
    triggerDownload,
    showToast,
  } = useApp();
  const [authorized, setAuthorized] = useState(false);
  const [limitError, setLimitError] = useState<ActiveStreamSession[] | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionId] = useState(() => `sess-${Math.random().toString(36).slice(2, 10)}`);

  const [quality, setQuality] = useState('Auto (720p)');
  const [subtitleLang, setSubtitleLang] = useState<'en' | 'fr' | 'off'>(lang);
  const [isPlaying, setIsPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const durationSec = 140; // Demo timeline for procedural canvas stream when no MP4 uploaded

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const deviceInfo = useMemo(() => {
    const ua = navigator.userAgent;
    const isMobile = /android|iphone|ipad/i.test(ua);
    return {
      deviceName: isMobile ? 'Mobile Browser' : 'Desktop Web Player',
      platform: isMobile ? 'Mobile Web' : 'Desktop',
    };
  }, []);

  const videoSrc = playingContext?.episode?.videoUrl || playingContext?.title.videoUrl || '';
  const hasRealVideoFile = Boolean(videoSrc);

  const requestAuthorization = async () => {
    if (!playingContext) return;
    setAuthError(null);
    setLimitError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const authToken = adminToken || userToken;
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/playback/authorize', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          titleId: playingContext.title.id,
          deviceName: deviceInfo.deviceName,
          platform: deviceInfo.platform,
          sessionId,
        }),
      });
      const data = await res.json();
      if (res.status === 409 && data.error === 'STREAM_LIMIT_REACHED') {
        setLimitError(data.activeStreams || []);
        setAuthorized(false);
        return;
      }
      if (!res.ok) {
        setAuthError(data.error || 'Playback authorization failed');
        setAuthorized(false);
        return;
      }
      setAuthorized(true);

      // Record in watch history
      if (userToken) {
        await fetch('/api/history/record', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userToken}`,
          },
          body: JSON.stringify({
            titleId: playingContext.title.id,
            episodeId: playingContext.episode?.id,
            seasonNumber: playingContext.seasonNumber,
            progressSeconds: 12,
            durationSeconds: durationSec,
          }),
        });
      }
    } catch {
      setAuthError('Network error authorizing stream.');
    }
  };

  useEffect(() => {
    if (!playingContext) return;
    setCurrentTime(0);
    setIsPlaying(true);
    setVideoError(null);
    setAutoplayBlocked(false);
    requestAuthorization();

    const heartbeat = setInterval(() => {
      if (userToken) {
        fetch('/api/playback/heartbeat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userToken}`,
          },
          body: JSON.stringify({ sessionId }),
        }).catch(() => {});
      }
    }, 30000);

    return () => {
      clearInterval(heartbeat);
      if (userToken) {
        fetch('/api/playback/release', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${userToken}`,
          },
          body: JSON.stringify({ sessionId }),
        }).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playingContext?.title.id, playingContext?.episode?.id]);

  // Procedural cinema canvas stream when title uses curated preview without an uploaded MP4
  useEffect(() => {
    if (!playingContext || !authorized || hasRealVideoFile) return;
    let raf = 0;
    let lastTick = performance.now();
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = playingContext.title.backdropUrl || playingContext.title.posterUrl;

    const renderFrame = (now: number) => {
      const dt = (now - lastTick) / 1000;
      lastTick = now;
      if (isPlaying) {
        setCurrentTime((prev) => (prev + dt >= durationSec ? 0 : prev + dt));
      }
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#0D0D0D';
          ctx.fillRect(0, 0, w, h);

          if (img.complete && img.naturalWidth > 0) {
            const zoom = 1 + Math.sin(now * 0.00035) * 0.04;
            const dw = w * zoom;
            const dh = h * zoom;
            ctx.globalAlpha = 0.72;
            ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
            ctx.globalAlpha = 1;
          }

          // Cinematic letterbox bars & subtle motion vignette
          const grad = ctx.createLinearGradient(0, 0, 0, h);
          grad.addColorStop(0, 'rgba(0,0,0,0.65)');
          grad.addColorStop(0.5, 'rgba(0,0,0,0.15)');
          grad.addColorStop(1, 'rgba(0,0,0,0.85)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        }
      }
      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, [playingContext, authorized, hasRealVideoFile, isPlaying]);

  if (!playingContext) return null;

  const { title, episode, seasonNumber } = playingContext;
  const displayTitle = lang === 'fr' && title.titleFr ? title.titleFr : title.title;

  const stopOtherSession = async (targetSessionId: string) => {
    if (!userToken) return;
    await fetch(`/api/devices/${encodeURIComponent(targetSessionId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userToken}` },
    });
    showToast('Session stopped. Starting playback...');
    await requestAuthorization();
  };

  const subtitleText =
    subtitleLang === 'off'
      ? ''
      : subtitleLang === 'fr'
      ? `[${title.vjName}] « Restez attentifs, l’opération commence maintenant. »`
      : `[${title.vjName}] "Stay sharp—the mission begins right now."`;

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-5xl rounded-2xl border border-white/15 bg-[#0D0D0D] text-white shadow-2xl overflow-hidden">
        {/* Player Top Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10 bg-[#141414]">
          <div className="min-w-0">
            <div className="font-display text-base sm:text-lg font-bold truncate">
              {displayTitle}
              {episode ? ` · S${seasonNumber}E${episode.episodeNumber}: ${episode.title}` : ''}
            </div>
            <div className="text-xs text-[#B3B3B3] truncate">
              {title.vjName} · {quality} · {title.year}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShareTarget(title)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-semibold min-h-[38px]"
            >
              <Share2 className="w-3.5 h-3.5 text-[#E50914]" />
              <span>{t('shareMovie')}</span>
            </button>
            <button
              type="button"
              onClick={() => triggerDownload(title, seasonNumber)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-semibold min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5 text-[#E50914]" />
              <span>{t('downloadNow')}</span>
            </button>
            <button
              type="button"
              onClick={closePlayer}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
              aria-label="Close Player"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 5 Concurrent Stream Limit Enforcement UI */}
        {limitError ? (
          <div className="p-6 sm:p-10 space-y-5">
            <div className="flex items-start gap-3 text-[#F59E0B]">
              <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-xl font-bold text-white">{t('streamLimitTitle')}</h3>
                <p className="text-sm text-[#B3B3B3] mt-1">{t('streamLimitDesc')}</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {limitError.map((sess) => (
                <div
                  key={sess.sessionId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#1A1A1A] p-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Monitor className="w-5 h-5 text-[#E50914] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{sess.deviceName}</div>
                      <div className="text-xs text-[#B3B3B3] truncate">
                        {sess.platform} · {sess.titleName}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => stopOtherSession(sess.sessionId)}
                    className="rounded-lg bg-[#E50914] hover:bg-[#f41824] px-3 py-1.5 text-xs font-semibold text-white shrink-0"
                  >
                    {t('stopSession')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : authError ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#F59E0B]">{authError}</p>
            <button
              type="button"
              onClick={closePlayer}
              className="rounded-lg bg-[#E50914] px-5 py-2 text-sm font-semibold text-white"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="relative bg-black">
            {hasRealVideoFile ? (
              <div className="relative w-full aspect-video max-h-[68vh] bg-black flex items-center justify-center">
                <video
                  key={videoSrc}
                  ref={videoRef}
                  src={videoSrc}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  muted={muted}
                  onCanPlay={() => {
                    const el = videoRef.current;
                    if (el && el.paused) {
                      el.play().catch(() => setAutoplayBlocked(true));
                    }
                  }}
                  onPlay={() => setAutoplayBlocked(false)}
                  onError={() => {
                    setVideoError(
                      'This video cannot play inline in your browser or the file is unavailable. Download the MP4 below to play it directly on your device.'
                    );
                  }}
                  className="w-full h-full object-contain bg-black"
                />
                {autoplayBlocked && !videoError && (
                  <button
                    type="button"
                    onClick={() => {
                      videoRef.current?.play().then(() => setAutoplayBlocked(false)).catch(() => {});
                    }}
                    className="absolute inset-0 m-auto h-14 w-44 rounded-full bg-[#E50914] hover:bg-[#f41824] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-xl"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>Tap to Play</span>
                  </button>
                )}
                {videoError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 p-6 text-center space-y-4">
                    <AlertTriangle className="w-8 h-8 text-[#F59E0B]" />
                    <p className="text-sm text-[#E2E2E2] max-w-md">{videoError}</p>
                    <button
                      type="button"
                      onClick={() => triggerDownload(title, seasonNumber)}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#E50914] hover:bg-[#f41824] px-5 py-2.5 text-sm font-semibold text-white"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download Video File</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="relative aspect-video max-h-[68vh] w-full overflow-hidden">
                <canvas ref={canvasRef} width={1280} height={720} className="w-full h-full object-cover" />
                {/* Live Adaptive Stream Overlay */}
                <div className="absolute top-4 left-4 text-xs font-mono-num bg-black/70 border border-white/10 px-2.5 py-1 rounded text-white/90">
                  StreamFlix CDN · {quality}
                </div>

                {subtitleText && (
                  <div className="absolute bottom-16 left-4 right-4 text-center pointer-events-none">
                    <span className="inline-block rounded bg-black/80 px-4 py-1.5 text-sm sm:text-base font-medium text-white">
                      {subtitleText}
                    </span>
                  </div>
                )}

                {/* Bottom Controls Bar */}
                <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black via-black/80 to-transparent px-4 py-3 space-y-2">
                  <input
                    type="range"
                    min={0}
                    max={durationSec}
                    value={currentTime}
                    onChange={(e) => setCurrentTime(Number(e.target.value))}
                    className="w-full accent-[#E50914] cursor-pointer"
                    aria-label="Seek timeline"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setIsPlaying((p) => !p)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] px-3 py-1.5 font-semibold text-white min-h-[36px]"
                      >
                        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                        <span>{isPlaying ? 'Pause' : 'Play'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMuted((m) => !m)}
                        className="p-2 rounded-lg hover:bg-white/10"
                        aria-label="Toggle Mute"
                      >
                        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                      <span className="font-mono-num text-[#B3B3B3]">
                        {formatTime(currentTime)} / {formatTime(durationSec)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[#B3B3B3]">
                        <Subtitles className="w-4 h-4" />
                        <select
                          value={subtitleLang}
                          onChange={(e) => setSubtitleLang(e.target.value as 'en' | 'fr' | 'off')}
                          className="rounded bg-[#1A1A1A] border border-white/15 px-2 py-1 text-white text-xs"
                        >
                          <option value="en">EN Subtitles</option>
                          <option value="fr">FR Sous-titres</option>
                          <option value="off">Subtitles Off</option>
                        </select>
                      </label>

                      <select
                        value={quality}
                        onChange={(e) => setQuality(e.target.value)}
                        className="rounded bg-[#1A1A1A] border border-white/15 px-2 py-1 text-white text-xs"
                        aria-label={t('quality')}
                      >
                        {QUALITIES.map((q) => (
                          <option key={q} value={q}>
                            {q}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
