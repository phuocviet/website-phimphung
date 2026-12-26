import { useState, useEffect } from 'react';
import type { FormEvent } from 'react';
import {
  X,
  Users,
  Copy,
  Check,
  Crown,
  LogOut,
  Sparkles,
  Lock,
  Unlock,
  ArrowRight,
} from 'lucide-react';
import { ANIMAL_AVATARS } from '../../constants/avatars';
import { isSupabaseConfigured } from '../../lib/supabase';

export type WatchPartyModalMode = 'manage' | 'join-prompt';

interface WatchPartyModalProps {
  isOpen: boolean;
  mode: WatchPartyModalMode;
  roomId: string | null;
  inviteUrl: string;
  isHost: boolean;
  allowGuestControl: boolean;
  membersCount: number;
  isLoggedIn: boolean;
  defaultGuestName: string;
  defaultGuestAvatar: string;
  onClose: () => void;
  onCreateRoom: (options: {
    allowGuestControl: boolean;
    guestProfile?: { name: string; avatar: string };
  }) => void;
  onJoinRoomByCode: (
    code: string,
    guestProfile?: { name: string; avatar: string }
  ) => void;
  onConfirmJoinGuest: (profile: { name: string; avatar: string }) => void;
  onCancelJoinPrompt: () => void;
  onToggleAllowGuestControl: () => void;
  onLeaveRoom: () => void;
}

export function WatchPartyModal({
  isOpen,
  mode,
  roomId,
  inviteUrl,
  isHost,
  allowGuestControl,
  membersCount,
  isLoggedIn,
  defaultGuestName,
  defaultGuestAvatar,
  onClose,
  onCreateRoom,
  onJoinRoomByCode,
  onConfirmJoinGuest,
  onCancelJoinPrompt,
  onToggleAllowGuestControl,
  onLeaveRoom,
}: WatchPartyModalProps) {
  const [guestName, setGuestName] = useState(defaultGuestName);
  const [guestAvatar, setGuestAvatar] = useState(defaultGuestAvatar);
  const [initialAllowGuests, setInitialAllowGuests] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setGuestName(defaultGuestName);
      setGuestAvatar(defaultGuestAvatar);
      setJoinCode('');
      setCopied(false);
    }
  }, [isOpen, defaultGuestName, defaultGuestAvatar]);

  if (!isOpen) return null;

  const handleCopyInvite = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const handleJoinPromptSubmit = (e: FormEvent) => {
    e.preventDefault();
    const safeName = guestName.trim() || defaultGuestName;
    onConfirmJoinGuest({ name: safeName, avatar: guestAvatar });
  };

  const handleCreate = () => {
    const safeName = guestName.trim() || defaultGuestName;
    onCreateRoom({
      allowGuestControl: initialAllowGuests,
      guestProfile: isLoggedIn ? undefined : { name: safeName, avatar: guestAvatar },
    });
  };

  const handleJoinByCodeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    const safeName = guestName.trim() || defaultGuestName;
    onJoinRoomByCode(
      cleaned,
      isLoggedIn ? undefined : { name: safeName, avatar: guestAvatar }
    );
  };

  const handleBackdropClick = () => {
    if (mode === 'join-prompt') {
      onCancelJoinPrompt();
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm px-4 py-6"
      onClick={handleBackdropClick}
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl shadow-black/80 p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleBackdropClick}
          aria-label="Đóng"
          className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-zinc-900 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3 pr-8">
          <div className="w-10 h-10 rounded-xl bg-rose-600/20 border border-rose-500/30 text-rose-400 flex items-center justify-center flex-shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white leading-tight">
              {mode === 'join-prompt'
                ? 'Tham gia phòng Cùng xem'
                : roomId
                  ? 'Phòng Cùng xem'
                  : 'Cùng xem phim'}
            </h2>
            <p className="text-xs text-zinc-400">
              {mode === 'join-prompt'
                ? 'Chọn tên hiển thị để vào xem cùng bạn bè.'
                : roomId
                  ? `Đang có ${membersCount} người trong phòng`
                  : 'Tạo phòng chia sẻ link để đồng bộ tập, chat & thả cảm xúc.'}
            </p>
          </div>
        </div>

        {!isSupabaseConfigured && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-300">
            Chưa cấu hình Supabase Realtime nên tính năng Cùng xem tạm chưa khả dụng.
          </div>
        )}

        {/* Mode 1: Join Prompt (Guest opened ?room=CODE link) */}
        {mode === 'join-prompt' && (
          <form onSubmit={handleJoinPromptSubmit} className="space-y-4">
            <div className="flex items-center justify-between rounded-xl bg-zinc-900/90 border border-zinc-800 px-3.5 py-2.5">
              <span className="text-xs text-zinc-400">Mã phòng mời</span>
              <span className="font-mono text-sm font-bold tracking-wider text-rose-400">
                {roomId}
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">Tên hiển thị của bạn</label>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                maxLength={24}
                placeholder={defaultGuestName}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700/80 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300 flex items-center justify-between">
                <span>Chọn linh vật đại diện</span>
                <span className="text-[11px] text-rose-400 font-semibold">
                  {ANIMAL_AVATARS.find((a) => a.id === guestAvatar)?.name}
                </span>
              </label>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1 px-0.5">
                {ANIMAL_AVATARS.map((avatar) => {
                  const isPicked = guestAvatar === avatar.id;
                  return (
                    <button
                      key={avatar.id}
                      type="button"
                      onClick={() => setGuestAvatar(avatar.id)}
                      title={avatar.name}
                      className={`flex-shrink-0 w-10 h-10 p-1 rounded-xl border transition-all cursor-pointer ${
                        isPicked
                          ? 'bg-rose-500/15 border-rose-500 ring-2 ring-rose-500/30 scale-105'
                          : 'bg-zinc-900 border-zinc-800 hover:border-zinc-700 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img src={avatar.url} alt={avatar.name} className="w-full h-full object-contain" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onCancelJoinPrompt}
                className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-xs font-semibold text-zinc-300 border border-zinc-800 transition-colors cursor-pointer"
              >
                Xem một mình
              </button>
              <button
                type="submit"
                disabled={!isSupabaseConfigured}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#e50914] hover:bg-rose-600 disabled:opacity-50 text-sm font-bold text-white transition-colors shadow-lg shadow-red-600/25 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Vào phòng xem ngay</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* Mode 2A: Manage - Already in a room */}
        {mode === 'manage' && roomId && (
          <div className="space-y-4">
            <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-4 text-center space-y-1">
              <div className="flex items-center justify-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                {isHost && <Crown className="w-3.5 h-3.5 text-amber-400" />}
                <span>{isHost ? 'Bạn là chủ phòng' : 'Mã phòng hiện tại'}</span>
              </div>
              <p className="font-mono text-2xl font-black tracking-[0.2em] text-white">
                {roomId}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-400">Link mời bạn bè</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={inviteUrl}
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 font-mono truncate focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    copied
                      ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#e50914] hover:bg-rose-600 border-rose-500 text-white'
                  }`}
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Đã copy' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Control Permission Toggle */}
            <div className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900/70 border border-zinc-800/90 px-3.5 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {allowGuestControl ? (
                  <Unlock className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                ) : (
                  <Lock className="w-4 h-4 text-amber-400 flex-shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zinc-100">
                    Mọi người cùng được đổi tập
                  </p>
                  <p className="text-[11px] text-zinc-500 truncate">
                    {allowGuestControl
                      ? 'Khách mời có thể chuyển tập / đổi server'
                      : 'Chỉ chủ phòng được điều khiển tập phim'}
                  </p>
                </div>
              </div>

              {isHost ? (
                <button
                  type="button"
                  onClick={onToggleAllowGuestControl}
                  className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 cursor-pointer ${
                    allowGuestControl ? 'bg-emerald-500' : 'bg-zinc-700'
                  }`}
                  aria-label="Bật hoặc tắt quyền đổi tập cho mọi người"
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                      allowGuestControl ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              ) : (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-400 flex-shrink-0">
                  {allowGuestControl ? 'Đang bật' : 'Đã khóa'}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-rose-950/60 border border-zinc-800 hover:border-rose-500/40 text-xs font-semibold text-rose-400 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Rời phòng</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        )}

        {/* Mode 2B: Manage - Not in a room yet (Create or Join) */}
        {mode === 'manage' && !roomId && (
          <div className="space-y-4">
            {!isLoggedIn && (
              <div className="space-y-3 rounded-xl bg-zinc-900/60 border border-zinc-800/80 p-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-zinc-300">Tên hiển thị nhanh</label>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    maxLength={24}
                    placeholder={defaultGuestName}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700/80 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  {ANIMAL_AVATARS.map((avatar) => {
                    const isPicked = guestAvatar === avatar.id;
                    return (
                      <button
                        key={avatar.id}
                        type="button"
                        onClick={() => setGuestAvatar(avatar.id)}
                        title={avatar.name}
                        className={`flex-shrink-0 w-9 h-9 p-1 rounded-lg border transition-all cursor-pointer ${
                          isPicked
                            ? 'bg-rose-500/15 border-rose-500 scale-105'
                            : 'bg-zinc-950 border-zinc-800 hover:border-zinc-700 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={avatar.url}
                          alt={avatar.name}
                          className="w-full h-full object-contain"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Toggle guest control before creating */}
            <label className="flex items-center justify-between gap-3 rounded-xl bg-zinc-900/70 border border-zinc-800/90 px-3.5 py-2.5 cursor-pointer">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-100">
                  Cho phép mọi người cùng đổi tập
                </p>
                <p className="text-[11px] text-zinc-500">
                  Mặc định tắt — bạn có thể bật/tắt bất cứ lúc nào.
                </p>
              </div>
              <input
                type="checkbox"
                checked={initialAllowGuests}
                onChange={(e) => setInitialAllowGuests(e.target.checked)}
                className="w-4 h-4 accent-[#e50914] cursor-pointer flex-shrink-0"
              />
            </label>

            <button
              type="button"
              onClick={handleCreate}
              disabled={!isSupabaseConfigured}
              className="w-full py-2.5 px-4 rounded-xl bg-[#e50914] hover:bg-rose-600 disabled:opacity-50 text-sm font-bold text-white shadow-lg shadow-red-600/25 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Tạo phòng Cùng xem</span>
            </button>

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-zinc-800" />
              <span className="flex-shrink mx-3 text-[11px] text-zinc-500 font-medium">
                Hoặc nhập mã phòng có sẵn
              </span>
              <div className="flex-grow border-t border-zinc-800" />
            </div>

            <form onSubmit={handleJoinByCodeSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="VD: PHEM-4K9X"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-700/80 text-xs font-mono text-white placeholder-zinc-500 uppercase focus:outline-none focus:border-rose-500"
              />
              <button
                type="submit"
                disabled={!isSupabaseConfigured || !joinCode.trim()}
                className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-xs font-bold text-white border border-zinc-700/60 transition-colors cursor-pointer"
              >
                Vào phòng
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
