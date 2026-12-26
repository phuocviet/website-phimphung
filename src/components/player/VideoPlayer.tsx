import { useState, useEffect } from 'react';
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
}: VideoPlayerProps) {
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
    if (!embedUrl) {
      setIsIframeLoading(false);
      return;
    }
    setIsIframeLoading(true);
    const safetyTimer = window.setTimeout(() => {
      setIsIframeLoading(false);
    }, 4500);
    return () => window.clearTimeout(safetyTimer);
  }, [embedUrl, reloadKey, blockPopups]);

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
    <div className="flex flex-col space-y-3">
      {/* Player Frame Container */}
      <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black border border-zinc-800 shadow-2xl shadow-black/80">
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

            {/* Sandbox Pop-up Blocker Toggle */}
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

            {/* Cinema Mode Toggle */}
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
          </div>
        </div>

        {/* Sandbox helper note when active */}
        {blockPopups && (
          <p className="text-[11px] text-emerald-400/90 px-1">
            Đang bật <strong>Chặn Pop-up (Sandbox)</strong>. Nếu nguồn phát báo lỗi sandbox hoặc không chạy, hãy bấm tắt nút <strong>Chặn Pop-up</strong>.
          </p>
        )}
      </div>
    </div>
  );
}
