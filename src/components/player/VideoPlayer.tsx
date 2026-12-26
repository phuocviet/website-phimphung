import { useState, useEffect } from 'react';
import type { RefObject } from 'react';
import { HlsPlayer } from './HlsPlayer';
import {
  RotateCcw,
  Tv,
  AlertCircle,
  Shield,
  ShieldOff,
  SkipBack,
  SkipForward,
  Server,
  Users,
  Loader2,
  Maximize2,
  Minimize2,
  Zap,
  Play as PlayIcon,
} from 'lucide-react';
import type { EpisodeServer } from '../../types/movie';
import type { FloatingReaction } from '../../types/watchParty';

const SANDBOX_STORAGE_KEY = 'phem_iframe_sandbox';
const SANDBOX_FLAGS = 'allow-scripts allow-same-origin allow-forms allow-presentation';

interface VideoPlayerProps {
  embedUrl: string;
  title: string;
  isCinemaMode: boolean;
  onToggleCinemaMode: () => void;
  servers?: EpisodeServer[];
  currentServerIndex?: number;
  onSelectServer?: (serverIndex: number) => void;
  hasPrevEpisode?: boolean;
  hasNextEpisode?: boolean;
  onPrevEpisode?: () => void;
  onNextEpisode?: () => void;
  canChangeEpisode?: boolean;
  isInWatchParty?: boolean;
  watchPartyCount?: number;
  onOpenWatchParty?: () => void;
  reactions?: FloatingReaction[];
  isPartyFullscreen?: boolean;
  onTogglePartyFullscreen?: () => void;
  fillHeight?: boolean;
  countdown?: number | null;
  // Direct HLS playback (enables auto-sync in Watch Party)
  hlsUrl?: string | null;
  hlsAvailable?: boolean;
  onToggleSource?: () => void;
  videoRef?: RefObject<HTMLVideoElement | null>;
  onVideoPlay?: () => void;
  onVideoPause?: () => void;
  onVideoSeeked?: () => void;
  onVideoLoadedMetadata?: () => void;
  onHlsFatalError?: () => void;
  isAutoSyncActive?: boolean;
  needsUserGesture?: boolean;
  onResolveUserGesture?: () => void;
}

export function VideoPlayer({
  embedUrl,
  title,
  isCinemaMode,
  onToggleCinemaMode,
  servers = [],
  currentServerIndex = 0,
  onSelectServer,
  hasPrevEpisode = false,
  hasNextEpisode = false,
  onPrevEpisode,
  onNextEpisode,
  canChangeEpisode = true,
  isInWatchParty = false,
  watchPartyCount = 0,
  onOpenWatchParty,
  reactions = [],
  isPartyFullscreen = false,
  onTogglePartyFullscreen,
  fillHeight = false,
  countdown = null,
  hlsUrl = null,
  hlsAvailable = false,
  onToggleSource,
  videoRef,
  onVideoPlay,
  onVideoPause,
  onVideoSeeked,
  onVideoLoadedMetadata,
  onHlsFatalError,
  isAutoSyncActive = false,
  needsUserGesture = false,
  onResolveUserGesture,
}: VideoPlayerProps) {
  const useHls = Boolean(hlsUrl && videoRef);
  const [reloadKey, setReloadKey] = useState(0);
  const [isIframeLoading, setIsIframeLoading] = useState(Boolean(embedUrl));
  const [blockPopups, setBlockPopups] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SANDBOX_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // Show loading skeleton whenever stream URL, reload key, or sandbox mode changes
  useEffect(() => {
    if (!embedUrl || useHls) {
      setIsIframeLoading(false);
      return;
    }
    setIsIframeLoading(true);
    const safetyTimer = window.setTimeout(() => {
      setIsIframeLoading(false);
    }, 4500);
    return () => window.clearTimeout(safetyTimer);
  }, [embedUrl, reloadKey, blockPopups, useHls]);

  const reloadPlayer = () => {
    setReloadKey((prev) => prev + 1);
  };

  const toggleBlockPopups = () => {
    setBlockPopups((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SANDBOX_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  if (!embedUrl) {
    return (
      <div className="w-full aspect-video bg-zinc-950 rounded-2xl flex flex-col items-center justify-center text-zinc-400 border border-zinc-800 p-6 text-center">
        <AlertCircle className="w-12 h-12 text-amber-500 mb-3" />
        <h3 className="text-lg font-bold text-white mb-1">Chưa chọn tập phim</h3>
        <p className="text-sm max-w-md text-zinc-500">
          Vui lòng chọn một tập phim trong danh sách bên dưới để bắt đầu thưởng thức.
        </p>
      </div>
    );
  }

  const iframeKey = `${embedUrl}-${reloadKey}-${blockPopups ? 'sb' : 'full'}`;
  const lockedTitle = 'Chỉ chủ phòng Cùng xem mới được đổi tập hoặc server';

  return (
    <div className={`flex flex-col ${fillHeight ? 'h-full space-y-2 p-2' : 'space-y-3'}`}>
      {/* Player Frame Container */}
      <div
        className={`relative w-full bg-black overflow-hidden ${
          fillHeight
            ? 'flex-1 min-h-0 rounded-xl border border-zinc-800/80'
            : 'aspect-video rounded-2xl border border-zinc-800 shadow-2xl shadow-black/80'
        }`}
      >
        {useHls && videoRef ? (
          <HlsPlayer
            key={`${hlsUrl}-${reloadKey}`}
            src={hlsUrl as string}
            title={title}
            videoRef={videoRef}
            onPlay={onVideoPlay}
            onPause={onVideoPause}
            onSeeked={onVideoSeeked}
            onLoadedMetadata={onVideoLoadedMetadata}
            onFatalError={onHlsFatalError}
          />
        ) : (
          <iframe
            key={iframeKey}
            src={embedUrl}
            title={title}
            allowFullScreen
            referrerPolicy="origin"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            sandbox={blockPopups ? SANDBOX_FLAGS : undefined}
            onLoad={() => setIsIframeLoading(false)}
            className="w-full h-full border-0 absolute inset-0"
          />
        )}

        {/* Autoplay blocked by browser -> one click to join host playback */}
        {useHls && needsUserGesture && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
            <button
              type="button"
              onClick={onResolveUserGesture}
              className="flex items-center gap-2 px-5 py-3 rounded-full bg-[#e50914] hover:bg-red-700 text-sm font-bold text-white shadow-lg shadow-red-900/50 transition-colors cursor-pointer"
            >
              <PlayIcon className="w-4 h-4 fill-white" />
              Bấm để xem cùng Host
            </button>
          </div>
        )}

        {/* Smooth Loading Skeleton Overlay */}
        {isIframeLoading && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center bg-gradient-to-br from-zinc-950 via-zinc-900 to-black text-zinc-300 px-6 text-center">
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.03] to-transparent animate-pulse" />
            <div className="relative flex flex-col items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-rose-600/15 border border-rose-500/30 flex items-center justify-center shadow-lg shadow-rose-900/30">
                <Loader2 className="w-7 h-7 text-rose-500 animate-spin" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">Đang kết nối nguồn phát...</p>
                <p className="text-xs text-zinc-500 max-w-sm truncate">{title}</p>
              </div>
            </div>
          </div>
        )}

        {/* Watch Party Synced 3-2-1 Countdown Overlay */}
        {countdown !== null && (
          <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/45 backdrop-blur-[2px]">
            <span className="text-7xl sm:text-8xl font-black text-white drop-shadow-[0_6px_28px_rgba(229,9,20,0.85)] tabular-nums">
              {countdown}
            </span>
            <span className="mt-2 px-3 py-1 rounded-full bg-black/75 border border-white/15 text-xs font-semibold text-zinc-100">
              Chuẩn bị bấm Play cùng lúc!
            </span>
          </div>
        )}

        {/* Watch Party Floating Emoji Reactions Overlay */}
        {reactions.length > 0 && (
          <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
            {reactions.map((reaction) => (
              <div
                key={reaction.id}
                style={{ left: `${reaction.x}%` }}
                className="floating-reaction absolute bottom-6 -translate-x-1/2 flex flex-col items-center select-none"
              >
                <span className="text-3xl sm:text-4xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]">
                  {reaction.emoji}
                </span>
                <span className="mt-0.5 px-1.5 py-0.5 rounded-full bg-black/70 border border-white/10 text-[9px] font-semibold text-zinc-200 whitespace-nowrap">
                  {reaction.senderName}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Player Toolbar Controls */}
      <div className="flex flex-col gap-2 px-1 py-1 text-xs text-zinc-400">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Status, Title & Quick Server Switcher */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="flex items-center gap-1.5 text-emerald-400 font-medium flex-shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              Đang phát
            </span>
            <span className="text-zinc-700">•</span>
            <span className="text-zinc-200 font-medium truncate max-w-[220px] sm:max-w-xs md:max-w-sm">
              {title}
            </span>

            {servers.length > 1 && onSelectServer && (
              <div className="flex items-center gap-1.5 pl-1 flex-wrap">
                <Server className="w-3.5 h-3.5 text-zinc-500 hidden sm:inline" />
                {servers.map((server, idx) => {
                  const isActive = idx === currentServerIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!canChangeEpisode}
                      onClick={() => onSelectServer(idx)}
                      title={
                        !canChangeEpisode
                          ? lockedTitle
                          : `Chuyển sang ${server.server_name || `Server #${idx + 1}`}`
                      }
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        isActive
                          ? 'bg-rose-600/20 text-rose-400 border-rose-500/50'
                          : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-white'
                      }`}
                    >
                      {server.server_name || `SV #${idx + 1}`}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Action Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Prev / Next Episode */}
            {(onPrevEpisode || onNextEpisode) && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onPrevEpisode}
                  disabled={!hasPrevEpisode || !canChangeEpisode}
                  title={!canChangeEpisode ? lockedTitle : 'Tập trước'}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800/90 hover:bg-zinc-700 disabled:opacity-35 disabled:pointer-events-none text-zinc-200 transition-colors border border-zinc-700/60 cursor-pointer"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Trước</span>
                </button>
                <button
                  type="button"
                  onClick={onNextEpisode}
                  disabled={!hasNextEpisode || !canChangeEpisode}
                  title={!canChangeEpisode ? lockedTitle : 'Tập sau'}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-800/90 hover:bg-zinc-700 disabled:opacity-35 disabled:pointer-events-none text-zinc-200 transition-colors border border-zinc-700/60 cursor-pointer"
                >
                  <span className="hidden sm:inline">Sau</span>
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Source switch: HLS (auto-sync) <-> Embed */}
            {hlsAvailable && onToggleSource && (
              <button
                type="button"
                onClick={onToggleSource}
                title={
                  useHls
                    ? 'Đang dùng nguồn HLS (tự động đồng bộ Play/Pause/Tua). Bấm để chuyển sang nguồn Embed.'
                    : 'Chuyển sang nguồn HLS để tự động đồng bộ khi xem chung'
                }
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-colors border cursor-pointer ${
                  useHls
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-300 hover:bg-sky-500/25'
                    : 'bg-zinc-800/90 hover:bg-zinc-700 border-zinc-700/60 text-zinc-300'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{useHls ? 'Nguồn HLS' : 'Nguồn Embed'}</span>
              </button>
            )}

            {/* Sandbox Pop-up Blocker Toggle (only relevant for iframe embeds) */}
            {!useHls && (
            <button
              type="button"
              onClick={toggleBlockPopups}
              title={
                blockPopups
                  ? 'Đang bật Chặn Pop-up (iframe sandbox). Bấm để tắt nếu nguồn phim báo lỗi.'
                  : 'Bật Chặn Pop-up (iframe sandbox) để hạn chế mở tab quảng cáo mới.'
              }
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-colors border cursor-pointer ${
                blockPopups
                  ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300 hover:bg-emerald-600/30'
                  : 'bg-zinc-800/90 hover:bg-zinc-700 border-zinc-700/60 text-zinc-300'
              }`}
            >
              {blockPopups ? (
                <Shield className="w-3.5 h-3.5" />
              ) : (
                <ShieldOff className="w-3.5 h-3.5" />
              )}
              <span>Chặn Pop-up</span>
            </button>
            )}

            {/* Reload Stream Button */}
            <button
              type="button"
              onClick={reloadPlayer}
              title="Tải lại nguồn phát"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-800/90 hover:bg-zinc-700 text-zinc-200 transition-colors border border-zinc-700/60 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tải lại</span>
            </button>

            {/* Watch Party Button */}
            {onOpenWatchParty && (
              <button
                type="button"
                onClick={onOpenWatchParty}
                title="Cùng xem với bạn bè"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-colors border cursor-pointer ${
                  isInWatchParty
                    ? 'bg-rose-600/20 border-rose-500/60 text-rose-300 hover:bg-rose-600/30'
                    : 'bg-zinc-800/90 hover:bg-zinc-700 border-zinc-700/60 text-zinc-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Cùng xem</span>
                {isInWatchParty && watchPartyCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold leading-none">
                    {watchPartyCount}
                  </span>
                )}
              </button>
            )}

            {/* Cinema Mode Toggle (hidden during Watch Party fullscreen) */}
            {!isPartyFullscreen && (
              <button
                type="button"
                onClick={onToggleCinemaMode}
                title="Bật/Tắt chế độ rạp chiếu"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-colors border cursor-pointer ${
                  isCinemaMode
                    ? 'bg-rose-600 border-rose-500 text-white'
                    : 'bg-zinc-800/90 hover:bg-zinc-700 border-zinc-700/60 text-zinc-200'
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isCinemaMode ? 'Thu nhỏ' : 'Rạp chiếu'}</span>
              </button>
            )}

            {/* Watch Party Fullscreen + Chat Toggle */}
            {onTogglePartyFullscreen && (
              <button
                type="button"
                onClick={onTogglePartyFullscreen}
                title={
                  isPartyFullscreen
                    ? 'Thoát toàn màn hình (Esc)'
                    : 'Toàn màn hình kèm box chat phòng Cùng xem'
                }
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition-colors border cursor-pointer ${
                  isPartyFullscreen
                    ? 'bg-[#e50914] border-rose-500 text-white hover:bg-red-700'
                    : 'bg-zinc-800/90 hover:bg-zinc-700 border-zinc-700/60 text-zinc-200'
                }`}
              >
                {isPartyFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {isPartyFullscreen ? 'Thoát' : 'Full + Chat'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Auto-sync status note */}
        {isAutoSyncActive && (
          <p className="text-[11px] text-sky-300/90 px-1 flex items-center gap-1">
            <Zap className="w-3 h-3" />
            Đang <strong>tự động đồng bộ</strong> Play / Pause / Tua với cả phòng.
          </p>
        )}

        {/* Sandbox helper note when active */}
        {blockPopups && !useHls && (
          <p className="text-[11px] text-emerald-400/90 px-1">
            Đang bật <strong>Chặn Pop-up (Sandbox)</strong>. Nếu nguồn phát báo lỗi sandbox hoặc không chạy, hãy bấm tắt nút <strong>Chặn Pop-up</strong>.
          </p>
        )}
      </div>
    </div>
  );
}
