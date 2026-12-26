import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { PlaybackAction, PlaybackSyncPayload } from '../types/watchParty';

const HEARTBEAT_MS = 4000;
const HEARTBEAT_DRIFT_SEC = 1.5;
const ACTION_DRIFT_SEC = 0.5;
const SEEK_DEBOUNCE_MS = 250;

interface UsePlaybackSyncOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  enabled: boolean;
  canControl: boolean;
  isHost: boolean;
  episodeSlug: string;
  broadcast: (action: PlaybackAction, time: number, paused: boolean) => void;
}

function computeTargetTime(payload: PlaybackSyncPayload, maxCompensationSec: number): number {
  if (payload.paused) return payload.time;
  const latency = (Date.now() - payload.sentAt) / 1000;
  return payload.time + Math.min(Math.max(latency, 0), maxCompensationSec);
}

/**
 * Keeps the local <video> in sync with the Watch Party:
 * - local play/pause/seek -> broadcast (when allowed to control)
 * - remote play/pause/seek/heartbeat -> apply locally (with echo suppression)
 */
export function usePlaybackSync({
  videoRef,
  enabled,
  canControl,
  isHost,
  episodeSlug,
  broadcast,
}: UsePlaybackSyncOptions) {
  const [needsUserGesture, setNeedsUserGesture] = useState(false);

  const enabledRef = useRef(enabled);
  const canControlRef = useRef(canControl);
  const episodeSlugRef = useRef(episodeSlug);
  const broadcastRef = useRef(broadcast);
  const pendingRef = useRef<PlaybackSyncPayload | null>(null);
  const lastRemoteRef = useRef<PlaybackSyncPayload | null>(null);
  const expectPlayRef = useRef(false);
  const expectPauseRef = useRef(false);
  const expectSeekRef = useRef(false);
  const seekTimerRef = useRef<number | null>(null);

  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) setNeedsUserGesture(false);
  }, [enabled]);
  useEffect(() => {
    canControlRef.current = canControl;
  }, [canControl]);
  useEffect(() => {
    episodeSlugRef.current = episodeSlug;
    pendingRef.current = null;
    setNeedsUserGesture(false);
  }, [episodeSlug]);
  useEffect(() => {
    broadcastRef.current = broadcast;
  }, [broadcast]);

  const applyPayload = useCallback(
    (payload: PlaybackSyncPayload, maxCompensationSec: number) => {
      const video = videoRef.current;
      if (!video) return;

      const target = computeTargetTime(payload, maxCompensationSec);
      const threshold = payload.action === 'heartbeat' ? HEARTBEAT_DRIFT_SEC : ACTION_DRIFT_SEC;

      if (Math.abs(video.currentTime - target) > threshold) {
        expectSeekRef.current = true;
        video.currentTime = target;
      }

      if (payload.paused && !video.paused) {
        expectPauseRef.current = true;
        video.pause();
      } else if (!payload.paused && video.paused) {
        expectPlayRef.current = true;
        video.play().then(
          () => setNeedsUserGesture(false),
          () => {
            // Browser autoplay policy blocked playback -> ask user for one click
            expectPlayRef.current = false;
            setNeedsUserGesture(true);
          }
        );
      }
    },
    [videoRef]
  );

  const applyRemote = useCallback(
    (payload: PlaybackSyncPayload) => {
      if (!enabledRef.current) return;
      lastRemoteRef.current = payload;

      const video = videoRef.current;
      if (payload.episodeSlug !== episodeSlugRef.current || !video || video.readyState < 1) {
        // Episode still switching or metadata not loaded yet -> apply on loadedmetadata
        pendingRef.current = payload;
        return;
      }
      applyPayload(payload, 3);
    },
    [videoRef, applyPayload]
  );

  const handleLoadedMetadata = useCallback(() => {
    const pending = pendingRef.current;
    if (!enabledRef.current || !pending || pending.episodeSlug !== episodeSlugRef.current) return;
    pendingRef.current = null;
    applyPayload(pending, 10);
  }, [applyPayload]);

  const resolveUserGesture = useCallback(() => {
    setNeedsUserGesture(false);
    const video = videoRef.current;
    if (!video) return;
    const last = lastRemoteRef.current;
    if (last && last.episodeSlug === episodeSlugRef.current) {
      applyPayload(last, 15);
    } else {
      expectPlayRef.current = true;
      void video.play().catch(() => setNeedsUserGesture(true));
    }
  }, [videoRef, applyPayload]);

  const handleLocalPlay = useCallback(() => {
    if (expectPlayRef.current) {
      expectPlayRef.current = false;
      return;
    }
    const video = videoRef.current;
    if (!enabledRef.current || !canControlRef.current || !video) return;
    setNeedsUserGesture(false);
    broadcastRef.current('play', video.currentTime, false);
  }, [videoRef]);

  const handleLocalPause = useCallback(() => {
    if (expectPauseRef.current) {
      expectPauseRef.current = false;
      return;
    }
    const video = videoRef.current;
    if (!enabledRef.current || !canControlRef.current || !video || video.ended) return;
    broadcastRef.current('pause', video.currentTime, true);
  }, [videoRef]);

  const handleLocalSeeked = useCallback(() => {
    if (expectSeekRef.current) {
      expectSeekRef.current = false;
      return;
    }
    if (!enabledRef.current || !canControlRef.current) return;
    if (seekTimerRef.current !== null) window.clearTimeout(seekTimerRef.current);
    seekTimerRef.current = window.setTimeout(() => {
      seekTimerRef.current = null;
      const video = videoRef.current;
      if (!video) return;
      broadcastRef.current('seek', video.currentTime, video.paused);
    }, SEEK_DEBOUNCE_MS);
  }, [videoRef]);

  const getLocalState = useCallback((): { time: number; paused: boolean } | null => {
    if (!enabledRef.current) return null;
    const video = videoRef.current;
    if (!video) return { time: 0, paused: true };
    return { time: video.currentTime, paused: video.paused };
  }, [videoRef]);

  // Host heartbeat keeps everyone aligned (late joiners, drift, buffering)
  useEffect(() => {
    if (!enabled || !isHost) return;
    const interval = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.paused || video.readyState < 2) return;
      broadcastRef.current('heartbeat', video.currentTime, false);
    }, HEARTBEAT_MS);
    return () => window.clearInterval(interval);
  }, [enabled, isHost, videoRef]);

  useEffect(() => {
    return () => {
      if (seekTimerRef.current !== null) window.clearTimeout(seekTimerRef.current);
    };
  }, []);

  return {
    needsUserGesture,
    applyRemote,
    getLocalState,
    resolveUserGesture,
    handleLocalPlay,
    handleLocalPause,
    handleLocalSeeked,
    handleLoadedMetadata,
  };
}
