import { Cookie, X } from 'lucide-react';
import { useHistory } from '../../hooks/useHistory';

export function HistoryConsentBanner() {
  const { consent, grantConsent, denyConsent } = useHistory();

  if (consent !== 'pending') return null;

  return (
    <div
      role="dialog"
      aria-label="Tùy chọn lưu lịch sử xem phim bằng cookie"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-sm z-50 rounded-2xl bg-zinc-950/95 backdrop-blur-md border border-white/10 shadow-[0_12px_40px_rgba(0,0,0,0.85)] p-4 text-slate-100"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#e50914]/15 border border-[#e50914]/30 flex items-center justify-center flex-shrink-0 mt-0.5">
          <Cookie className="w-4.5 h-4.5 text-[#e50914]" />
        </div>

        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-bold text-white leading-snug">
              Lưu lịch sử xem phim?
            </h3>
            <button
              type="button"
              onClick={denyConsent}
              aria-label="Đóng và từ chối"
              className="text-zinc-500 hover:text-white transition-colors p-0.5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            Cho phép sử dụng <span className="text-zinc-200 font-medium">cookie trên trình duyệt</span> để
            lưu các tập phim bạn đang xem. Dữ liệu chỉ nằm trên thiết bị của bạn và bạn có thể tắt bất kỳ lúc nào.
          </p>

          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={grantConsent}
              className="flex-1 px-3.5 py-2 rounded-full bg-[#e50914] hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Bật lưu lịch sử
            </button>
            <button
              type="button"
              onClick={denyConsent}
              className="px-3.5 py-2 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-300 hover:text-white text-xs font-medium transition-colors cursor-pointer"
            >
              Để sau
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
