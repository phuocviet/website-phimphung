import { Maximize2, MessageSquare, PanelRightClose, X, Sparkles } from 'lucide-react';

interface WatchPartyGuideModalProps {
  isOpen: boolean;
  onDismiss: () => void;
}

export function WatchPartyGuideModal({ isOpen, onDismiss }: WatchPartyGuideModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onDismiss}
      role="dialog"
      aria-modal="true"
      aria-label="Hướng dẫn chế độ Toàn màn hình kèm Chat"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-zinc-950 border border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.85)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#e50914]/15 border border-[#e50914]/30 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-4.5 h-4.5 text-[#e50914]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white leading-snug">
                Mẹo xem chung toàn màn hình
              </h2>
              <p className="text-xs text-zinc-400">
                Vừa xem phim trọn màn hình, vừa chat cùng bạn bè
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Đóng hướng dẫn"
            className="text-zinc-500 hover:text-white transition-colors p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Steps */}
        <div className="px-5 py-3 space-y-3 text-xs text-zinc-300">
          <div className="flex items-start gap-3 p-3 rounded-xl bg-zinc-900/70 border border-white/5">
            <div className="w-7 h-7 rounded-lg bg-[#e50914]/15 text-[#e50914] flex items-center justify-center flex-shrink-0 mt-0.5">
              <Maximize2 className="w-3.5 h-3.5" />
            </div>
            <p className="leading-relaxed">
              Nhấn nút <span className="font-semibold text-white">Full + Chat</span> trên thanh công
              cụ <span className="text-zinc-200 font-medium">bên dưới khung video</span> (không dùng
              nút phóng to mặc định bên trong trình phát nếu muốn giữ box chat).
            </p>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-xl bg-zinc-900/70 border border-white/5">
            <div className="w-7 h-7 rounded-lg bg-zinc-800 text-zinc-200 flex items-center justify-center flex-shrink-0 mt-0.5">
              <PanelRightClose className="w-3.5 h-3.5" />
            </div>
            <p className="leading-relaxed">
              Khi đang toàn màn hình, bấm nút <span className="font-semibold text-white">Ẩn chat</span>{' '}
              hoặc <span className="font-semibold text-white">Hiện chat</span> ở góc trên phải để
              chủ động bung rộng video bất kỳ lúc nào.
            </p>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-xl bg-zinc-900/70 border border-white/5">
            <div className="w-7 h-7 rounded-lg bg-zinc-800 text-zinc-200 flex items-center justify-center flex-shrink-0 mt-0.5">
              <MessageSquare className="w-3.5 h-3.5" />
            </div>
            <p className="leading-relaxed">
              Nếu có tin nhắn mới khi đang ẩn chat, nút <span className="font-semibold text-white">Hiện chat</span>{' '}
              sẽ hiện số lượng tin nhắn chưa đọc. Nhấn <span className="font-semibold text-white">Esc</span>{' '}
              hoặc <span className="font-semibold text-white">Thoát</span> để quay lại.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 bg-zinc-950 border-t border-white/5 flex items-center justify-end">
          <button
            type="button"
            onClick={onDismiss}
            className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#e50914] hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
