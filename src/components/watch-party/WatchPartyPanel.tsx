import { useState, useRef, useEffect } from 'react';
import type { FormEvent } from 'react';
import {
  Users,
  Crown,
  Copy,
  Check,
  Send,
  LogOut,
  Lock,
  Unlock,
  Smile,
  Timer,
  Play,
  Pause,
  RotateCcw,
} from 'lucide-react';
import { getAvatarUrl } from '../../constants/avatars';
import type { PartyChatMessage, PartyMember } from '../../types/watchParty';

const QUICK_REACTIONS = ['❤️', '😂', '😱', '😭', '🔥', '👏'];

interface WatchPartyPanelProps {
  roomId: string;
  inviteUrl: string;
  isConnected: boolean;
  isHost: boolean;
  allowGuestControl: boolean;
  myId: string | null;
  members: PartyMember[];
  messages: PartyChatMessage[];
  onSendMessage: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onToggleAllowGuestControl: () => void;
  onLeaveRoom: () => void;
  isTimerRunning?: boolean;
  elapsedSeconds?: number;
  onStartCountdown?: (startAtSec?: number) => void;
  onPauseTimer?: () => void;
  onResumeTimer?: () => void;
  onSeekTimer?: (seconds: number) => void;
  onResetTimer?: () => void;
  autoSyncActive?: boolean;
}

function formatMessageTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function parseTimeInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return null;
  if (parts.length === 1) return Math.floor(parts[0] * 60);
  if (parts.length === 2) return Math.floor(parts[0] * 60 + parts[1]);
  if (parts.length === 3) return Math.floor(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  return null;
}

export function WatchPartyPanel({
  roomId,
  inviteUrl,
  isConnected,
  isHost,
  allowGuestControl,
  myId,
  members,
  messages,
  onSendMessage,
  onSendReaction,
  onToggleAllowGuestControl,
  onLeaveRoom,
  isTimerRunning = false,
  elapsedSeconds = 0,
  onStartCountdown,
  onPauseTimer,
  onResumeTimer,
  onSeekTimer,
  onResetTimer,
  autoSyncActive = false,
}: WatchPartyPanelProps) {
  const [inputText, setInputText] = useState('');
  const [copied, setCopied] = useState(false);
  const [showSeekInput, setShowSeekInput] = useState(false);
  const [seekText, setSeekText] = useState('');
  const chatContainerRef = useRef<HTMLDivElement>(null);

  const handleSeekSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseTimeInput(seekText);
    if (parsed === null || !onSeekTimer) return;
    onSeekTimer(parsed);
    setSeekText('');
    setShowSeekInput(false);
  };

  useEffect(() => {
    const container = chatContainerRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [messages]);

  const handleCopyInvite = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setInputText('');
  };

  return (
    <div className="flex flex-col h-full rounded-2xl bg-zinc-900/80 border border-zinc-800/90 overflow-hidden shadow-xl shadow-black/40">
      {/* Header */}
      <div className="px-3.5 py-3 bg-zinc-950/90 border-b border-zinc-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full flex-shrink-0 ${
              isConnected ? 'bg-rose-500 animate-pulse' : 'bg-amber-400'
            }`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-white truncate">Phòng {roomId}</span>
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-zinc-800 text-[10px] font-semibold text-zinc-300 flex-shrink-0">
                <Users className="w-2.5 h-2.5" />
                {members.length}
              </span>
            </div>
            <p className="text-[10px] text-zinc-500 leading-tight">
              {isConnected ? 'Đang đồng bộ trực tiếp' : 'Đang kết nối...'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {isHost ? (
            <button
              type="button"
              onClick={onToggleAllowGuestControl}
              title={
                allowGuestControl
                  ? 'Đang cho phép mọi người đổi tập (bấm để khóa)'
                  : 'Chỉ chủ phòng được đổi tập (bấm để mở cho mọi người)'
              }
              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                allowGuestControl
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-zinc-900 border-zinc-700/70 text-amber-400 hover:bg-zinc-800'
              }`}
            >
              {allowGuestControl ? (
                <Unlock className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
            </button>
          ) : (
            <span
              title={
                allowGuestControl
                  ? 'Mọi người đều có thể đổi tập'
                  : 'Chỉ chủ phòng được đổi tập'
              }
              className={`p-1.5 rounded-lg border ${
                allowGuestControl
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-500'
              }`}
            >
              {allowGuestControl ? (
                <Unlock className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
            </span>
          )}

          <button
            type="button"
            onClick={handleCopyInvite}
            title="Copy link mời bạn bè"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              copied
                ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300'
                : 'bg-zinc-800 hover:bg-zinc-700 border-zinc-700/60 text-zinc-200'
            }`}
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Đã copy' : 'Mời'}</span>
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            title="Rời phòng Cùng xem"
            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-rose-950/60 border border-zinc-800 hover:border-rose-500/40 text-zinc-400 hover:text-rose-400 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Online Members Strip */}
      <div className="px-3 py-2 border-b border-zinc-800/70 bg-zinc-950/40 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {members.length === 0 ? (
          <span className="text-[11px] text-zinc-500">Đang tải danh sách người xem...</span>
        ) : (
          members.map((member) => {
            const isMe = member.id === myId;
            return (
              <div
                key={member.id}
                className={`flex items-center gap-1.5 px-2 py-1 rounded-full border flex-shrink-0 ${
                  isMe
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-100'
                    : 'bg-zinc-900/90 border-zinc-800 text-zinc-300'
                }`}
                title={`${member.name}${member.role === 'host' ? ' (Chủ phòng)' : ''}`}
              >
                <img
                  src={getAvatarUrl(member.avatar)}
                  alt={member.name}
                  className="w-4 h-4 rounded-full object-contain flex-shrink-0"
                />
                <span className="text-[11px] font-medium max-w-[90px] truncate">
                  {member.name}
                  {isMe ? ' (bạn)' : ''}
                </span>
                {member.role === 'host' && (
                  <Crown className="w-3 h-3 text-amber-400 flex-shrink-0" />
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Room Sync Timer Bar (3-2-1 Countdown + Host Timestamp Sync) */}
      {autoSyncActive ? (
        <div className="px-3 py-2 border-b border-zinc-800/70 bg-sky-500/5 text-[11px] text-sky-300 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse flex-shrink-0" />
          <span>Đang tự động đồng bộ Play / Pause / Tua với {isHost ? 'cả phòng' : 'Host'}</span>
        </div>
      ) : (
      <div className="px-3 py-2 border-b border-zinc-800/70 bg-zinc-950/65 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Timer
              className={`w-3.5 h-3.5 flex-shrink-0 ${
                isTimerRunning ? 'text-[#e50914]' : 'text-zinc-500'
              }`}
            />
            <span className="text-[11px] text-zinc-400 flex-shrink-0">
              {isHost ? 'Mốc phòng:' : 'Host đang ở:'}
            </span>
            <span className="font-mono text-xs font-bold text-white tabular-nums">
              {formatTimerClock(elapsedSeconds)}
            </span>
            {isTimerRunning && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#e50914] animate-pulse flex-shrink-0" />
            )}
          </div>

          {isHost && onStartCountdown && (
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={() => onStartCountdown()}
                title="Đếm ngược 3-2-1 để cả phòng cùng bấm Play"
                className="px-2 py-1 rounded-lg bg-[#e50914]/20 hover:bg-[#e50914] border border-[#e50914]/40 text-[10px] font-bold text-rose-200 hover:text-white transition-colors cursor-pointer"
              >
                3-2-1
              </button>
              <button
                type="button"
                onClick={isTimerRunning ? onPauseTimer : onResumeTimer}
                title={isTimerRunning ? 'Tạm dừng đồng hồ phòng' : 'Tiếp tục đồng hồ phòng'}
                className="p-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/70 text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                {isTimerRunning ? (
                  <Pause className="w-3 h-3" />
                ) : (
                  <Play className="w-3 h-3 fill-current" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowSeekInput((prev) => !prev)}
                title="Nhập mốc thời gian (ví dụ 12:30) để báo cả phòng tua theo"
                className={`px-1.5 py-1 rounded-lg border text-[10px] font-semibold transition-colors cursor-pointer ${
                  showSeekInput
                    ? 'bg-zinc-800 border-rose-500/50 text-white'
                    : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700/70 text-zinc-300 hover:text-white'
                }`}
              >
                Mốc
              </button>
              {onResetTimer && elapsedSeconds > 0 && (
                <button
                  type="button"
                  onClick={onResetTimer}
                  title="Đặt lại đồng hồ về 00:00"
                  className="p-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/70 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {isHost && showSeekInput && (
          <form onSubmit={handleSeekSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              value={seekText}
              onChange={(e) => setSeekText(e.target.value)}
              placeholder="Ví dụ: 12:30 hoặc 1:05:20"
              className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700/80 text-[11px] text-white placeholder-zinc-500 focus:outline-none focus:border-[#e50914]"
            />
            <button
              type="submit"
              className="px-2.5 py-1 rounded-lg bg-[#e50914] hover:bg-red-700 text-[10px] font-bold text-white transition-colors cursor-pointer"
            >
              Gửi
            </button>
          </form>
        )}
      </div>
      )}

      {/* Live Chat Feed */}
      <div
        ref={chatContainerRef}
        className="flex-1 min-h-[220px] overflow-y-auto px-3 py-3 space-y-2.5 h-64 lg:h-auto lg:min-h-0"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-zinc-500 space-y-1.5 py-6">
            <Smile className="w-7 h-7 text-zinc-600" />
            <p className="text-xs font-medium text-zinc-400">Chưa có tin nhắn nào</p>
            <p className="text-[11px] text-zinc-600">
              Gửi lời chào hoặc thả emoji bên dưới để cả phòng cùng thấy!
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.isSystem) {
              return (
                <div key={msg.id} className="flex justify-center">
                  <span className="px-2.5 py-0.5 rounded-full bg-zinc-800/80 border border-zinc-700/40 text-[10px] text-zinc-400 text-center">
                    {msg.text}
                  </span>
                </div>
              );
            }

            const isMine = msg.senderId === myId;
            return (
              <div
                key={msg.id}
                className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
              >
                {!isMine && (
                  <img
                    src={getAvatarUrl(msg.senderAvatar)}
                    alt={msg.senderName}
                    className="w-6 h-6 rounded-full bg-zinc-800 p-0.5 object-contain flex-shrink-0"
                  />
                )}
                <div
                  className={`max-w-[78%] rounded-2xl px-3 py-2 text-xs space-y-0.5 ${
                    isMine
                      ? 'bg-[#e50914]/90 text-white rounded-br-sm'
                      : 'bg-zinc-800/90 text-zinc-100 rounded-bl-sm'
                  }`}
                >
                  {!isMine && (
                    <div className="flex items-center gap-1 text-[10px] text-zinc-400 font-semibold">
                      <span className="truncate">{msg.senderName}</span>
                      {msg.senderRole === 'host' && (
                        <Crown className="w-2.5 h-2.5 text-amber-400 flex-shrink-0" />
                      )}
                    </div>
                  )}
                  <p className="leading-relaxed break-words whitespace-pre-wrap">{msg.text}</p>
                  <p
                    className={`text-[9px] text-right ${
                      isMine ? 'text-rose-100/75' : 'text-zinc-500'
                    }`}
                  >
                    {formatMessageTime(msg.createdAt)}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Quick Emoji Reaction Bar */}
      <div className="px-3 py-2 border-t border-zinc-800/70 bg-zinc-950/60 flex items-center justify-between gap-1">
        {QUICK_REACTIONS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onSendReaction(emoji)}
            title={`Thả ${emoji}`}
            className="flex-1 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800/80 hover:border-zinc-700 text-base transition-transform active:scale-125 hover:-translate-y-0.5 cursor-pointer"
          >
            {emoji}
          </button>
        ))}
      </div>

      {/* Chat Input */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 bg-zinc-950/90 border-t border-zinc-800/80 flex items-center gap-2"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          maxLength={400}
          placeholder="Nhắn tin với cả phòng..."
          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
        />
        <button
          type="submit"
          disabled={!inputText.trim()}
          aria-label="Gửi tin nhắn"
          className="p-2 rounded-xl bg-[#e50914] hover:bg-rose-600 disabled:opacity-40 text-white transition-colors flex-shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
