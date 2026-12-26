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
}

function formatMessageTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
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
}: WatchPartyPanelProps) {
  const [inputText, setInputText] = useState('');
  const [copied, setCopied] = useState(false);
  const chatContainerRef = useRef<HTMLDivElement>(null);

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
