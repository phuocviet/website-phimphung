import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { ANIMAL_AVATARS } from '../../constants/avatars';

function getAvatarForUser(username: string): string {
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = (hash << 5) - hash + username.charCodeAt(i);
  }
  const index = Math.abs(hash) % ANIMAL_AVATARS.length;
  return ANIMAL_AVATARS[index].url;
}

interface ActivityRow {
  user_id: string;
  username: string;
  movie_slug: string;
  movie_name: string;
}

const REFRESH_MS = 60_000;
const MARQUEE_THRESHOLD = 5;

// Clean activity strip aligned with the home page rows: shows what other users are watching.
export function WatchingBubbles() {
  const { user } = useAuth();
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;

    const load = () => {
      supabase!
        .from('user_activity')
        .select('user_id, username, movie_slug, movie_name')
        .order('updated_at', { ascending: false })
        .limit(20)
        .then(({ data, error }) => {
          if (cancelled) return;
          if (error) {
            console.error('Failed to load activity', error);
            return;
          }
          const raw = ((data as ActivityRow[]) ?? []).filter((r) => r.user_id !== userId);
          // Deduplicate by user + movie so the same pill isn't spammed
          const seen = new Set<string>();
          const unique = raw.filter((r) => {
            const key = `${r.user_id}:${r.movie_slug}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          setRows(unique);
        });
    };

    load();
    const t = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [userId]);

  if (rows.length === 0) return null;

  const shouldMarquee = rows.length >= MARQUEE_THRESHOLD;
  const items = shouldMarquee ? [...rows, ...rows] : rows;
  const duration = Math.max(32, rows.length * 6);

  const renderChip = (r: ActivityRow, key: string) => (
    <Link
      key={key}
      to={`/phim/${r.movie_slug}`}
      title={`${r.username} đang xem ${r.movie_name}`}
      className="group flex items-center gap-3 flex-shrink-0 max-w-[300px] pl-2 pr-3.5 py-2 rounded-xl bg-zinc-950/90 border border-white/10 hover:border-[#e50914]/60 hover:bg-zinc-900/90 transition-colors duration-200"
    >
      <div className="w-8 h-8 rounded-full bg-zinc-900 border border-white/10 group-hover:border-[#e50914]/50 p-0.5 flex items-center justify-center flex-shrink-0 transition-colors">
        <img
          src={getAvatarForUser(r.username)}
          alt={r.username}
          className="w-full h-full object-contain"
          loading="lazy"
        />
      </div>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="flex items-center gap-1.5 text-xs">
          <span className="font-semibold text-white truncate">{r.username}</span>
          <span className="text-zinc-500 flex-shrink-0">đang xem</span>
        </div>
        <div className="text-xs font-medium text-zinc-300 group-hover:text-white truncate transition-colors mt-0.5">
          {r.movie_name}
        </div>
      </div>
      <Play className="w-3.5 h-3.5 text-zinc-600 group-hover:text-[#e50914] fill-current flex-shrink-0 transition-colors" />
    </Link>
  );

  return (
    <section aria-label="Mọi người đang xem" className="select-none">
      {/* Subtle header aligned with movie rows */}
      <div className="flex items-center gap-2 mb-3">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#e50914] opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#e50914]" />
        </span>
        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
          Mọi người đang xem
        </h3>
      </div>

      {shouldMarquee ? (
        <div className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-black to-transparent z-10" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-black to-transparent z-10" />
          <div
            className="bubbles-track flex items-center w-max gap-3 py-0.5 hover:[animation-play-state:paused]"
            style={{ animationDuration: `${duration}s` }}
          >
            {items.map((r, i) => renderChip(r, `${r.user_id}-${r.movie_slug}-${i}`))}
          </div>
        </div>
      ) : (
        <div className="flex items-center flex-wrap gap-3 py-0.5">
          {rows.map((r) => renderChip(r, `${r.user_id}-${r.movie_slug}`))}
        </div>
      )}
    </section>
  );
}
