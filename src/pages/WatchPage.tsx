import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Film,
  ArrowLeft,
  Heart,
  Info,
  Sparkles,
  Share2,
  Check,
  Users,
  PanelRightClose,
  MessageSquare,
} from 'lucide-react';
import { getMovieDetail } from '../api/client';
import { findHlsServers, matchHlsEpisode } from '../api/hlsSource';
import type { HlsServer } from '../api/hlsSource';
import { usePlaybackSync } from '../hooks/usePlaybackSync';
import type { PlaybackSyncPayload } from '../types/watchParty';
import type { MovieDetail, EpisodeItem } from '../types/movie';
import type { EpisodeSyncPayload, PartyIdentity } from '../types/watchParty';
import { VideoPlayer } from '../components/player/VideoPlayer';
import { EpisodeList } from '../components/player/EpisodeList';
import { WatchPartyModal } from '../components/watch-party/WatchPartyModal';
import type { WatchPartyModalMode } from '../components/watch-party/WatchPartyModal';
import { WatchPartyPanel } from '../components/watch-party/WatchPartyPanel';
import { WatchPartyGuideModal } from '../components/watch-party/WatchPartyGuideModal';
import { getCookie, setCookie } from '../utils/cookies';
import { LoadingSpinner } from '../components/common/Loading';
import { Badge } from '../components/common/Badge';
import { useHistory } from '../hooks/useHistory';
import { useFavorites } from '../hooks/useFavorites';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  generateRoomCode,
  getOrCreateClientTabId,
  loadGuestProfile,
  saveGuestProfile,
  useWatchParty,
} from '../hooks/useWatchParty';

export function WatchPage() {
  const { slug, episodeSlug } = useParams<{ slug: string; episodeSlug?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { saveWatchHistory } = useHistory();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { user } = useAuth();

  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [currentServerIndex, setCurrentServerIndex] = useState(0);
  const [currentEpisode, setCurrentEpisode] = useState<EpisodeItem | null>(null);
  const [isCinemaMode, setIsCinemaMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);

  // Watch Party state
  const roomParam = searchParams.get('room')?.trim().toUpperCase() || null;
  const [createdRoomId, setCreatedRoomId] = useState<string | null>(null);
  const [initialAllowGuestControl, setInitialAllowGuestControl] = useState(false);
  const [guestProfile, setGuestProfile] = useState<{ name: string; avatar: string } | null>(() =>
    loadGuestProfile()
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<WatchPartyModalMode>('manage');
  const [dismissedJoinPrompt, setDismissedJoinPrompt] = useState(false);

  // Fullscreen + Chat state for Watch Party
  const partyContainerRef = useRef<HTMLDivElement>(null);
  const [isPartyFullscreen, setIsPartyFullscreen] = useState(false);
  const [showFullscreenChat, setShowFullscreenChat] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const prevMsgCountRef = useRef(0);
  const [guideModalOpen, setGuideModalOpen] = useState(false);

  // Direct HLS source (enables automatic Play/Pause/Seek sync in Watch Party)
  const [hlsServers, setHlsServers] = useState<HlsServer[] | null>(null);
  const [preferEmbed, setPreferEmbed] = useState(false);
  const [failedHlsUrl, setFailedHlsUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const remotePlaybackHandlerRef = useRef<((p: PlaybackSyncPayload) => void) | null>(null);
  const playbackStateGetterRef = useRef<(() => { time: number; paused: boolean } | null) | null>(
    null
  );

  const episodeSlugRef = useRef(episodeSlug);
  episodeSlugRef.current = episodeSlug;
  const syncToastTimerRef = useRef<number | null>(null);

  const tabId = useMemo(() => getOrCreateClientTabId(), []);
  const randomGuestName = useMemo(
    () => `Khách #${Math.floor(100 + Math.random() * 900)}`,
    []
  );

  const userId = user?.id;
  const username =
    (user?.user_metadata?.username as string | undefined)?.trim() || user?.email?.split('@')[0];
  const userAvatar = (user?.user_metadata?.avatar as string | undefined) || 'panda';

  const identity = useMemo<PartyIdentity | null>(() => {
    if (userId && username) {
      return {
        id: `${userId}-${tabId}`,
        name: username,
        avatar: userAvatar,
      };
    }
    if (guestProfile) {
      return {
        id: `guest-${tabId}`,
        name: guestProfile.name,
        avatar: guestProfile.avatar,
      };
    }
    return null;
  }, [userId, username, userAvatar, guestProfile, tabId]);

  const buildWatchPath = useCallback(
    (targetEpisodeSlug: string, roomCode: string | null) => {
      const base = `/xem-phim/${slug}/${targetEpisodeSlug}`;
      return roomCode ? `${base}?room=${encodeURIComponent(roomCode)}` : base;
    },
    [slug]
  );

  const showSyncToast = useCallback((text: string) => {
    setSyncToast(text);
    if (syncToastTimerRef.current !== null) {
      window.clearTimeout(syncToastTimerRef.current);
    }
    syncToastTimerRef.current = window.setTimeout(() => {
      setSyncToast(null);
      syncToastTimerRef.current = null;
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (syncToastTimerRef.current !== null) {
        window.clearTimeout(syncToastTimerRef.current);
      }
    };
  }, []);

  // Load movie detail (only re-fetch when movie slug changes so episode switches & Watch Party stay seamless)
  useEffect(() => {
    if (!slug) return;
    let isMounted = true;

    async function loadMovie() {
      try {
        setLoading(true);
        setError(null);

        const res = await getMovieDetail(slug!);
        if (!isMounted) return;

        if (res && res.movie) {
          setMovie(res.movie);

          const servers = res.movie.episodes || [];
          const activeServer = servers[0];
          if (activeServer && activeServer.items.length > 0) {
            let epToPlay = activeServer.items[0];
            const targetEpSlug = episodeSlugRef.current;
            if (targetEpSlug) {
              const matched = activeServer.items.find((i) => i.slug === targetEpSlug);
              if (matched) epToPlay = matched;
            }
            setCurrentServerIndex(0);
            setCurrentEpisode(epToPlay);
          }
        } else {
          setError('Không tìm thấy nguồn phim để xem.');
        }
      } catch (err) {
        console.error('Failed to load movie for player:', err);
        if (isMounted) setError('Lỗi khi tải tập phim.');
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadMovie();

    return () => {
      isMounted = false;
    };
  }, [slug]);

  // When episodeSlug changes in URL, update currentEpisode
  useEffect(() => {
    if (movie && episodeSlug) {
      const activeServer = movie.episodes?.[currentServerIndex] || movie.episodes?.[0];
      if (activeServer) {
        const found = activeServer.items.find((item) => item.slug === episodeSlug);
        if (found) {
          setCurrentEpisode(found);
        }
      }
    }
  }, [episodeSlug, movie, currentServerIndex]);

  // Prompt guest to choose nickname if opening an invite link (?room=CODE)
  useEffect(() => {
    if (roomParam && !identity && !dismissedJoinPrompt) {
      setModalMode('join-prompt');
      setModalOpen(true);
    }
  }, [roomParam, identity, dismissedJoinPrompt]);

  // Reset dismissed prompt when room code changes
  useEffect(() => {
    setDismissedJoinPrompt(false);
  }, [roomParam]);

  // Handle remote episode sync from Watch Party
  const handleRemoteEpisodeSync = useCallback(
    (payload: EpisodeSyncPayload) => {
      if (!movie || payload.movieSlug !== movie.slug) return;
      const servers = movie.episodes || [];
      const targetServerIndex =
        payload.serverIndex >= 0 && payload.serverIndex < servers.length
          ? payload.serverIndex
          : 0;
      const targetServer = servers[targetServerIndex] || servers[0];
      if (!targetServer) return;

      const matched = targetServer.items.find((item) => item.slug === payload.episodeSlug);
      if (!matched) return;

      const isDifferent =
        targetServerIndex !== currentServerIndex || matched.slug !== currentEpisode?.slug;

      setCurrentServerIndex(targetServerIndex);
      setCurrentEpisode(matched);
      navigate(buildWatchPath(matched.slug, roomParam), { replace: true });

      if (isDifferent) {
        showSyncToast(`🎬 ${payload.updatedBy} đã chuyển sang Tập ${matched.name}`);
      }
    },
    [movie, currentServerIndex, currentEpisode?.slug, navigate, buildWatchPath, roomParam, showSyncToast]
  );

  const isPartyActive = Boolean(roomParam && identity);

  // Show first-time Full + Chat guide popup when entering Watch Party (stored in cookie)
  useEffect(() => {
    if (!isPartyActive) return;
    if (!getCookie('phem_wp_fs_guide_seen')) {
      setGuideModalOpen(true);
    }
  }, [isPartyActive]);

  const handleDismissGuide = useCallback(() => {
    setCookie('phem_wp_fs_guide_seen', '1', 365);
    setGuideModalOpen(false);
  }, []);

  const watchParty = useWatchParty({
    roomId: isPartyActive ? roomParam : null,
    identity: isPartyActive ? identity : null,
    initialIsHost: Boolean(roomParam && createdRoomId === roomParam),
    initialAllowGuestControl,
    currentMovieSlug: movie?.slug || slug || '',
    currentEpisodeSlug: currentEpisode?.slug || episodeSlug || '',
    currentEpisodeName: currentEpisode?.name || '',
    currentServerIndex,
    onRemoteEpisodeSync: handleRemoteEpisodeSync,
    onRemoteTimerNotice: showSyncToast,
    onRemotePlayback: (payload) => remotePlaybackHandlerRef.current?.(payload),
    getPlaybackState: () => playbackStateGetterRef.current?.() ?? null,
  });

  // Look up a direct HLS source for this movie
  useEffect(() => {
    if (!movie) return;
    let cancelled = false;
    setHlsServers(null);
    setFailedHlsUrl(null);
    findHlsServers(movie).then((servers) => {
      if (!cancelled) setHlsServers(servers);
    });
    return () => {
      cancelled = true;
    };
  }, [movie]);

  const totalCatalogEpisodes =
    (movie?.episodes?.[currentServerIndex] || movie?.episodes?.[0])?.items.length ?? 0;
  const matchedHls =
    hlsServers && currentEpisode
      ? matchHlsEpisode(hlsServers, currentServerIndex, currentEpisode, totalCatalogEpisodes)
      : null;
  const hlsAvailable = Boolean(matchedHls && matchedHls.m3u8 !== failedHlsUrl);
  const activeHlsUrl = hlsAvailable && !preferEmbed ? matchedHls!.m3u8 : null;
  const isAutoSyncActive = isPartyActive && Boolean(activeHlsUrl);

  const playbackSync = usePlaybackSync({
    videoRef,
    enabled: isAutoSyncActive,
    canControl: watchParty.canControlEpisode,
    isHost: watchParty.isHost,
    episodeSlug: currentEpisode?.slug || '',
    broadcast: watchParty.broadcastPlayback,
  });

  useEffect(() => {
    remotePlaybackHandlerRef.current = playbackSync.applyRemote;
    playbackStateGetterRef.current = playbackSync.getLocalState;
  }, [playbackSync.applyRemote, playbackSync.getLocalState]);

  // Sync isPartyFullscreen with browser Fullscreen API (handles Esc key)
  useEffect(() => {
    const handleFsChange = () => {
      const active = document.fullscreenElement === partyContainerRef.current;
      setIsPartyFullscreen(active);
      if (active) {
        setShowFullscreenChat(true);
        setUnreadCount(0);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Track unread messages while chat sidebar is hidden inside fullscreen
  useEffect(() => {
    const count = watchParty.messages.length;
    if (isPartyFullscreen && !showFullscreenChat && count > prevMsgCountRef.current) {
      const newMsgs = watchParty.messages
        .slice(prevMsgCountRef.current)
        .filter((m) => !m.isSystem && m.senderId !== identity?.id).length;
      if (newMsgs > 0) {
        setUnreadCount((prev) => prev + newMsgs);
      }
    }
    prevMsgCountRef.current = count;
  }, [watchParty.messages, isPartyFullscreen, showFullscreenChat, identity?.id]);

  const handleTogglePartyFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement === partyContainerRef.current) {
        await document.exitFullscreen();
      } else if (partyContainerRef.current?.requestFullscreen) {
        await partyContainerRef.current.requestFullscreen();
      }
    } catch (err) {
      console.error('Failed to toggle fullscreen:', err);
    }
  }, []);

  const handleToggleFullscreenChat = useCallback(() => {
    setShowFullscreenChat((prev) => {
      const next = !prev;
      if (next) setUnreadCount(0);
      return next;
    });
  }, []);

  // Record watch history when an episode starts playing
  useEffect(() => {
    if (movie && currentEpisode) {
      saveWatchHistory({
        slug: movie.slug,
        name: movie.name,
        original_name: movie.original_name,
        poster_url: movie.poster_url,
        thumb_url: movie.thumb_url,
        episodeName: currentEpisode.name,
        episodeSlug: currentEpisode.slug,
      });
    }
  }, [movie, currentEpisode, saveWatchHistory]);

  // Share "currently watching" (public to other users) for signed-in users
  useEffect(() => {
    if (!supabase || !userId || !username || !movie) return;
    supabase
      .from('user_activity')
      .upsert({
        user_id: userId,
        username,
        movie_slug: movie.slug,
        movie_name: movie.name,
        poster_url: movie.poster_url,
        updated_at: new Date().toISOString(),
      })
      .then(({ error: upsertError }) => {
        if (upsertError) console.error('Failed to publish activity', upsertError);
      });
  }, [userId, username, movie]);

  const handleSelectEpisode = (serverIndex: number, episode: EpisodeItem) => {
    if (!watchParty.canControlEpisode) return;
    setCurrentServerIndex(serverIndex);
    setCurrentEpisode(episode);
    navigate(buildWatchPath(episode.slug, isPartyActive ? roomParam : null), { replace: true });
    if (isPartyActive) {
      watchParty.broadcastEpisodeChange(episode.slug, episode.name, serverIndex);
    }
    window.scrollTo({ top: 100, behavior: 'smooth' });
  };

  const handleSelectServer = (serverIndex: number) => {
    if (!movie || !watchParty.canControlEpisode) return;
    const server = movie.episodes?.[serverIndex];
    if (!server || server.items.length === 0) return;
    const sameEp = server.items.find((item) => item.slug === currentEpisode?.slug);
    handleSelectEpisode(serverIndex, sameEp || server.items[0]);
  };

  const handlePrevEpisode = () => {
    if (!movie || !watchParty.canControlEpisode) return;
    const activeServer = movie.episodes?.[currentServerIndex] || movie.episodes?.[0];
    if (!activeServer) return;
    const idx = activeServer.items.findIndex((ep) => ep.slug === currentEpisode?.slug);
    if (idx > 0) {
      handleSelectEpisode(currentServerIndex, activeServer.items[idx - 1]);
    }
  };

  const handleNextEpisode = () => {
    if (!movie || !watchParty.canControlEpisode) return;
    const activeServer = movie.episodes?.[currentServerIndex] || movie.episodes?.[0];
    if (!activeServer) return;
    const idx = activeServer.items.findIndex((ep) => ep.slug === currentEpisode?.slug);
    if (idx >= 0 && idx < activeServer.items.length - 1) {
      handleSelectEpisode(currentServerIndex, activeServer.items[idx + 1]);
    }
  };

  const handleOpenWatchParty = () => {
    if (roomParam && !identity) {
      setModalMode('join-prompt');
    } else {
      setModalMode('manage');
    }
    setModalOpen(true);
  };

  const handleCreateRoom = ({
    allowGuestControl: allowGuests,
    guestProfile: profileInput,
  }: {
    allowGuestControl: boolean;
    guestProfile?: { name: string; avatar: string };
  }) => {
    if (profileInput) {
      saveGuestProfile(profileInput);
      setGuestProfile(profileInput);
    }
    const newCode = generateRoomCode();
    setInitialAllowGuestControl(allowGuests);
    setCreatedRoomId(newCode);
    const targetEp = currentEpisode?.slug || episodeSlug;
    const nextUrl = targetEp
      ? buildWatchPath(targetEp, newCode)
      : `/xem-phim/${slug}?room=${encodeURIComponent(newCode)}`;
    navigate(nextUrl, { replace: true });
    setModalMode('manage');
  };

  const handleJoinRoomByCode = (
    code: string,
    profileInput?: { name: string; avatar: string }
  ) => {
    if (profileInput) {
      saveGuestProfile(profileInput);
      setGuestProfile(profileInput);
    }
    setCreatedRoomId(null);
    setInitialAllowGuestControl(false);
    const targetEp = currentEpisode?.slug || episodeSlug;
    const nextUrl = targetEp
      ? buildWatchPath(targetEp, code)
      : `/xem-phim/${slug}?room=${encodeURIComponent(code)}`;
    navigate(nextUrl, { replace: true });
    setModalOpen(false);
  };

  const handleConfirmJoinGuest = (profile: { name: string; avatar: string }) => {
    saveGuestProfile(profile);
    setGuestProfile(profile);
    setModalOpen(false);
  };

  const handleCancelJoinPrompt = () => {
    setDismissedJoinPrompt(true);
    setModalOpen(false);
    const targetEp = currentEpisode?.slug || episodeSlug;
    navigate(targetEp ? `/xem-phim/${slug}/${targetEp}` : `/xem-phim/${slug}`, {
      replace: true,
    });
  };

  const handleLeaveRoom = () => {
    setCreatedRoomId(null);
    setInitialAllowGuestControl(false);
    setModalOpen(false);
    const targetEp = currentEpisode?.slug || episodeSlug;
    navigate(targetEp ? `/xem-phim/${slug}/${targetEp}` : `/xem-phim/${slug}`, {
      replace: true,
    });
  };

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  if (loading) {
    return (
      <div className="pt-28 min-h-[70vh] flex items-center justify-center">
        <LoadingSpinner text="Đang chuẩn bị trình phát video..." />
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="pt-36 pb-20 max-w-md mx-auto px-4 text-center space-y-4">
        <div className="p-4 rounded-full bg-zinc-900 text-zinc-500 inline-block">
          <Film className="w-10 h-10" />
        </div>
        <h2 className="text-xl font-bold text-white">Không Thể Phát Phim</h2>
        <p className="text-sm text-zinc-400">{error || 'Nguồn phát hiện không khả dụng.'}</p>
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-sm font-semibold text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại
        </button>
      </div>
    );
  }

  const isFav = isFavorite(movie.slug);
  const playerTitle = currentEpisode
    ? `${movie.name} - Tập ${currentEpisode.name}`
    : movie.name;

  const activeServer = movie.episodes?.[currentServerIndex] || movie.episodes?.[0];
  const episodes = activeServer?.items || [];
  const currentEpIndex = episodes.findIndex((ep) => ep.slug === currentEpisode?.slug);
  const hasPrevEpisode = currentEpIndex > 0;
  const hasNextEpisode = currentEpIndex >= 0 && currentEpIndex < episodes.length - 1;

  const inviteUrl = roomParam
    ? `${window.location.origin}/xem-phim/${movie.slug}${
        currentEpisode ? `/${currentEpisode.slug}` : ''
      }?room=${encodeURIComponent(roomParam)}`
    : '';

  const showSideBySideParty = isPartyActive && !isCinemaMode;

  const hlsPlayerProps = {
    hlsUrl: activeHlsUrl,
    hlsAvailable,
    onToggleSource: () => setPreferEmbed((prev) => !prev),
    videoRef,
    onVideoPlay: playbackSync.handleLocalPlay,
    onVideoPause: playbackSync.handleLocalPause,
    onVideoSeeked: playbackSync.handleLocalSeeked,
    onVideoLoadedMetadata: playbackSync.handleLoadedMetadata,
    onHlsFatalError: () => {
      if (activeHlsUrl) {
        setFailedHlsUrl(activeHlsUrl);
        showSyncToast('⚠️ Nguồn HLS lỗi, đã chuyển về nguồn Embed');
      }
    },
    isAutoSyncActive,
    needsUserGesture: playbackSync.needsUserGesture,
    onResolveUserGesture: playbackSync.resolveUserGesture,
  };

  return (
    <div
      className={`pt-20 pb-20 transition-all duration-300 ${
        isCinemaMode ? 'bg-black/95' : ''
      }`}
    >
      {/* Sync Toast Notification */}
      {syncToast && (
        <div className="fixed top-20 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-xl bg-zinc-900/95 border border-rose-500/40 text-xs font-semibold text-white shadow-2xl shadow-black/70 backdrop-blur-md">
          {syncToast}
        </div>
      )}

      <div
        className={`mx-auto px-4 sm:px-6 lg:px-8 space-y-6 transition-all duration-300 ${
          isCinemaMode ? 'max-w-[1550px]' : 'max-w-7xl'
        }`}
      >
        {/* Breadcrumb & Navigation Bar */}
        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm text-zinc-400">
          <div className="flex items-center gap-2 truncate">
            <Link
              to={`/phim/${movie.slug}`}
              className="inline-flex items-center gap-1 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại phim</span>
            </Link>
            <span>/</span>
            <span className="text-zinc-200 font-semibold truncate">{movie.name}</span>
            {currentEpisode && (
              <>
                <span>/</span>
                <span className="text-rose-500 font-bold">Tập {currentEpisode.name}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={handleOpenWatchParty}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                isPartyActive
                  ? 'bg-rose-600/20 border-rose-500/60 text-rose-300 hover:bg-rose-600/30'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800'
              }`}
              title="Tạo hoặc quản lý phòng Cùng xem"
            >
              <Users className="w-4 h-4" />
              <span className="hidden sm:inline">
                {isPartyActive ? `Phòng (${watchParty.members.length})` : 'Cùng xem'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => toggleFavorite(movie)}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                isFav
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
              }`}
              title="Yêu thích"
            >
              <Heart className={`w-4 h-4 ${isFav ? 'fill-white' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white transition-colors cursor-pointer"
              title="Chia sẻ link tập này"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Video Player (+ Watch Party Panel side-by-side & Fullscreen+Chat support) */}
        {isPartyActive ? (
          <div
            ref={partyContainerRef}
            className={
              isPartyFullscreen
                ? 'flex h-screen w-screen bg-black overflow-hidden relative'
                : showSideBySideParty
                ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch'
                : 'block'
            }
          >
            <div
              className={
                isPartyFullscreen
                  ? 'relative flex-1 min-w-0 h-full'
                  : showSideBySideParty
                  ? 'lg:col-span-8'
                  : 'w-full'
              }
            >
              <VideoPlayer
                embedUrl={currentEpisode?.embed || ''}
                title={playerTitle}
                isCinemaMode={isCinemaMode}
                onToggleCinemaMode={() => setIsCinemaMode(!isCinemaMode)}
                servers={movie.episodes || []}
                currentServerIndex={currentServerIndex}
                onSelectServer={handleSelectServer}
                hasPrevEpisode={hasPrevEpisode}
                hasNextEpisode={hasNextEpisode}
                onPrevEpisode={handlePrevEpisode}
                onNextEpisode={handleNextEpisode}
                canChangeEpisode={watchParty.canControlEpisode}
                isInWatchParty={isPartyActive}
                watchPartyCount={watchParty.members.length}
                onOpenWatchParty={handleOpenWatchParty}
                reactions={watchParty.reactions}
                {...hlsPlayerProps}
                isPartyFullscreen={isPartyFullscreen}
                onTogglePartyFullscreen={handleTogglePartyFullscreen}
                fillHeight={isPartyFullscreen}
                countdown={watchParty.countdown}
              />

              {/* Floating toggle button inside Fullscreen to show/hide chat sidebar */}
              {isPartyFullscreen && (
                <button
                  type="button"
                  onClick={handleToggleFullscreenChat}
                  title={showFullscreenChat ? 'Ẩn box chat' : 'Hiện box chat'}
                  className="absolute top-4 right-4 z-30 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-950/85 hover:bg-zinc-900 border border-white/15 hover:border-[#e50914]/60 text-xs font-semibold text-white backdrop-blur-md shadow-lg transition-all cursor-pointer"
                >
                  {showFullscreenChat ? (
                    <>
                      <PanelRightClose className="w-3.5 h-3.5" />
                      <span>Ẩn chat</span>
                    </>
                  ) : (
                    <>
                      <MessageSquare className="w-3.5 h-3.5 text-[#e50914]" />
                      <span>Hiện chat</span>
                      {unreadCount > 0 && (
                        <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#e50914] text-white text-[10px] font-bold leading-none">
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      )}
                    </>
                  )}
                </button>
              )}
            </div>

            {isPartyFullscreen && showFullscreenChat && (
              <div className="w-[330px] xl:w-[370px] h-full flex-shrink-0 border-l border-zinc-800/80 bg-zinc-950 p-2">
                <WatchPartyPanel
                  roomId={roomParam!}
                  inviteUrl={inviteUrl}
                  isConnected={watchParty.isConnected}
                  isHost={watchParty.isHost}
                  allowGuestControl={watchParty.allowGuestControl}
                  myId={identity?.id ?? null}
                  members={watchParty.members}
                  messages={watchParty.messages}
                  onSendMessage={watchParty.sendChatMessage}
                  onSendReaction={watchParty.sendReaction}
                  onToggleAllowGuestControl={watchParty.toggleAllowGuestControl}
                  onLeaveRoom={handleLeaveRoom}
                  isTimerRunning={watchParty.isTimerRunning}
                  elapsedSeconds={watchParty.elapsedSeconds}
                  onStartCountdown={watchParty.startSyncCountdown}
                  onPauseTimer={watchParty.pauseRoomTimer}
                  onResumeTimer={watchParty.resumeRoomTimer}
                  onSeekTimer={watchParty.seekRoomTimer}
                  onResetTimer={watchParty.resetRoomTimer} autoSyncActive={isAutoSyncActive}
                />
              </div>
            )}

            {!isPartyFullscreen && showSideBySideParty && (
              <div className="lg:col-span-4 lg:relative">
                <div className="lg:absolute lg:inset-0">
                  <WatchPartyPanel
                    roomId={roomParam!}
                    inviteUrl={inviteUrl}
                    isConnected={watchParty.isConnected}
                    isHost={watchParty.isHost}
                    allowGuestControl={watchParty.allowGuestControl}
                    myId={identity?.id ?? null}
                    members={watchParty.members}
                    messages={watchParty.messages}
                    onSendMessage={watchParty.sendChatMessage}
                    onSendReaction={watchParty.sendReaction}
                    onToggleAllowGuestControl={watchParty.toggleAllowGuestControl}
                    onLeaveRoom={handleLeaveRoom}
                    isTimerRunning={watchParty.isTimerRunning}
                    elapsedSeconds={watchParty.elapsedSeconds}
                    onStartCountdown={watchParty.startSyncCountdown}
                    onPauseTimer={watchParty.pauseRoomTimer}
                    onResumeTimer={watchParty.resumeRoomTimer}
                    onSeekTimer={watchParty.seekRoomTimer}
                    onResetTimer={watchParty.resetRoomTimer} autoSyncActive={isAutoSyncActive}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <VideoPlayer
            embedUrl={currentEpisode?.embed || ''}
            title={playerTitle}
            isCinemaMode={isCinemaMode}
            onToggleCinemaMode={() => setIsCinemaMode(!isCinemaMode)}
            servers={movie.episodes || []}
            currentServerIndex={currentServerIndex}
            onSelectServer={handleSelectServer}
            hasPrevEpisode={hasPrevEpisode}
            hasNextEpisode={hasNextEpisode}
            onPrevEpisode={handlePrevEpisode}
            onNextEpisode={handleNextEpisode}
            canChangeEpisode={watchParty.canControlEpisode}
            isInWatchParty={isPartyActive}
            watchPartyCount={watchParty.members.length}
            onOpenWatchParty={handleOpenWatchParty}
            reactions={watchParty.reactions}
                {...hlsPlayerProps}
          />
        )}

        {/* Grid: Episode List & Movie Quick Info (or Watch Party Panel in Cinema Mode) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
          {/* Episode List (Takes 2 cols on lg) */}
          <div className="lg:col-span-2 space-y-6">
            <EpisodeList
              servers={movie.episodes || []}
              currentServerIndex={currentServerIndex}
              currentEpisode={currentEpisode}
              onSelectEpisode={handleSelectEpisode}
              canChangeEpisode={watchParty.canControlEpisode}
            />

            {/* Note & Tip for Streaming */}
            <div className="rounded-xl bg-zinc-900/40 border border-zinc-800/60 p-4 text-xs text-zinc-400 space-y-1.5">
              <div className="flex items-center gap-1.5 text-amber-400 font-semibold">
                <Sparkles className="w-4 h-4" />
                <span>Mẹo xem phim mượt mà:</span>
              </div>
              <p>
                Nếu video bị đứng hoặc tải chậm, bạn có thể nhấn nút{' '}
                <strong className="text-zinc-300">Tải lại</strong> hoặc chuyển sang máy chủ/nguồn phát khác ngay trên thanh công cụ dưới khung phim.
              </p>
              <p>
                Trang web hoàn toàn <strong className="text-zinc-300">không chặn trình duyệt có AdBlock</strong>. Bạn có thể bật nút <strong className="text-zinc-300">Chặn Pop-up</strong> để hạn chế tự mở tab quảng cáo (và tắt lại nếu nguồn phát báo lỗi sandbox).
              </p>
            </div>
          </div>

          {/* Sidebar: Watch Party Panel in Cinema Mode + Quick Movie Info */}
          <div className="space-y-4">
            {isPartyActive && isCinemaMode && (
              <div className="h-[460px]">
                <WatchPartyPanel
                  roomId={roomParam!}
                  inviteUrl={inviteUrl}
                  isConnected={watchParty.isConnected}
                  isHost={watchParty.isHost}
                  allowGuestControl={watchParty.allowGuestControl}
                  myId={identity?.id ?? null}
                  members={watchParty.members}
                  messages={watchParty.messages}
                  onSendMessage={watchParty.sendChatMessage}
                  onSendReaction={watchParty.sendReaction}
                  onToggleAllowGuestControl={watchParty.toggleAllowGuestControl}
                  onLeaveRoom={handleLeaveRoom}
                  isTimerRunning={watchParty.isTimerRunning}
                  elapsedSeconds={watchParty.elapsedSeconds}
                  onStartCountdown={watchParty.startSyncCountdown}
                  onPauseTimer={watchParty.pauseRoomTimer}
                  onResumeTimer={watchParty.resumeRoomTimer}
                  onSeekTimer={watchParty.seekRoomTimer}
                  onResetTimer={watchParty.resetRoomTimer} autoSyncActive={isAutoSyncActive}
                />
              </div>
            )}

            <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800/80 p-5 space-y-4">
              <div className="flex gap-4 items-start">
                <img
                  src={movie.thumb_url || movie.poster_url}
                  alt={movie.name}
                  className="w-20 h-28 object-cover rounded-xl border border-zinc-800 flex-shrink-0 shadow-md"
                />
                <div className="space-y-1">
                  <h3 className="font-bold text-base text-white line-clamp-2 leading-snug">
                    {movie.name}
                  </h3>
                  <p className="text-xs text-zinc-400 italic line-clamp-1">
                    {movie.original_name}
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {movie.quality && <Badge variant="amber">{movie.quality}</Badge>}
                    {movie.language && <Badge variant="blue">{movie.language}</Badge>}
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs text-zinc-400 border-t border-zinc-800 pt-3">
                {movie.year && (
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">Năm phát hành:</span>
                    <span className="text-zinc-200 font-medium">{movie.year}</span>
                  </div>
                )}
                {movie.time && (
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">Thời lượng:</span>
                    <span className="text-zinc-200 font-medium">{movie.time}</span>
                  </div>
                )}
                {movie.current_episode && (
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">Trạng thái:</span>
                    <span className="text-rose-400 font-semibold">{movie.current_episode}</span>
                  </div>
                )}
              </div>

              {movie.description && (
                <div className="border-t border-zinc-800 pt-3">
                  <p className="text-xs text-zinc-400 line-clamp-4 leading-relaxed">
                    {movie.description}
                  </p>
                </div>
              )}

              <div className="pt-2">
                <Link
                  to={`/phim/${movie.slug}`}
                  className="w-full py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5 transition-colors border border-zinc-700/50"
                >
                  <Info className="w-3.5 h-3.5" />
                  Xem thông tin chi tiết đầy đủ
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Watch Party Create / Manage / Join Modal */}
      <WatchPartyModal
        isOpen={modalOpen}
        mode={modalMode}
        roomId={roomParam}
        inviteUrl={inviteUrl}
        isHost={watchParty.isHost}
        allowGuestControl={watchParty.allowGuestControl}
        membersCount={watchParty.members.length}
        isLoggedIn={Boolean(user)}
        defaultGuestName={guestProfile?.name || randomGuestName}
        defaultGuestAvatar={guestProfile?.avatar || 'panda'}
        onClose={() => setModalOpen(false)}
        onCreateRoom={handleCreateRoom}
        onJoinRoomByCode={handleJoinRoomByCode}
        onConfirmJoinGuest={handleConfirmJoinGuest}
        onCancelJoinPrompt={handleCancelJoinPrompt}
        onToggleAllowGuestControl={watchParty.toggleAllowGuestControl}
        onLeaveRoom={handleLeaveRoom}
      />

      {/* First-time Watch Party Full + Chat Guide Popup */}
      <WatchPartyGuideModal
        isOpen={guideModalOpen}
        onDismiss={handleDismissGuide}
      />
    </div>
  );
}
