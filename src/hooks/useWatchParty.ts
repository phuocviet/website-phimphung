import { useState, useEffect, useRef, useCallback } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type {
  EpisodeSyncPayload,
  FloatingReaction,
  PartyChatMessage,
  PartyIdentity,
  PartyMember,
  PlaybackAction,
  PlaybackSyncPayload,
  RoomSettingsPayload,
  RoomTimerState,
  TimerSyncPayload,
  WatchPartyRole,
} from '../types/watchParty';

const GUEST_PROFILE_KEY = 'phem_guest_profile';
const PARTY_CLIENT_ID_KEY = 'phem_party_client_id';
const MAX_CHAT_MESSAGES = 100;
const REACTION_DURATION_MS = 2800;
const REACTION_THROTTLE_MS = 250;

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PHEM-${suffix}`;
}

export function getOrCreateClientTabId(): string {
  try {
    const existing = sessionStorage.getItem(PARTY_CLIENT_ID_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem(PARTY_CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return Math.random().toString(36).slice(2, 10);
  }
}

export function loadGuestProfile(): { name: string; avatar: string } | null {
  try {
    const raw = sessionStorage.getItem(GUEST_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<{ name: string; avatar: string }>;
    if (typeof parsed.name === 'string' && parsed.name.trim()) {
      return {
        name: parsed.name.trim(),
        avatar: typeof parsed.avatar === 'string' && parsed.avatar ? parsed.avatar : 'panda',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveGuestProfile(profile: { name: string; avatar: string }): void {
  try {
    sessionStorage.setItem(
      GUEST_PROFILE_KEY,
      JSON.stringify({
        name: profile.name.trim(),
        avatar: profile.avatar || 'panda',
      })
    );
  } catch {
    // Ignore storage errors (e.g. restricted browsing mode)
  }
}

function createMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createSystemMessage(text: string): PartyChatMessage {
  return {
    id: createMessageId(),
    senderId: 'system',
    senderName: 'Hệ thống',
    senderRole: 'host',
    text,
    createdAt: Date.now(),
    isSystem: true,
  };
}

function formatSyncTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function computeElapsedSeconds(state: RoomTimerState, nowMs = Date.now()): number {
  if (!state.isRunning || !state.referenceTime) return Math.max(0, state.positionSec);
  const delta = Math.max(0, (nowMs - state.referenceTime) / 1000);
  return state.positionSec + delta;
}

interface UseWatchPartyOptions {
  roomId: string | null;
  identity: PartyIdentity | null;
  initialIsHost: boolean;
  initialAllowGuestControl?: boolean;
  currentMovieSlug: string;
  currentEpisodeSlug: string;
  currentEpisodeName: string;
  currentServerIndex: number;
  onRemoteEpisodeSync: (payload: EpisodeSyncPayload) => void;
  onRemoteTimerNotice?: (message: string) => void;
  onRemotePlayback?: (payload: PlaybackSyncPayload) => void;
  getPlaybackState?: () => { time: number; paused: boolean } | null;
}

export function useWatchParty({
  roomId,
  identity,
  initialIsHost,
  initialAllowGuestControl = false,
  currentMovieSlug,
  currentEpisodeSlug,
  currentEpisodeName,
  currentServerIndex,
  onRemoteEpisodeSync,
  onRemoteTimerNotice,
  onRemotePlayback,
  getPlaybackState,
}: UseWatchPartyOptions) {
  const [isConnected, setIsConnected] = useState(false);
  const [isHost, setIsHost] = useState(initialIsHost);
  const [allowGuestControl, setAllowGuestControl] = useState(initialAllowGuestControl);
  const [members, setMembers] = useState<PartyMember[]>([]);
  const [messages, setMessages] = useState<PartyChatMessage[]>([]);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [timerState, setTimerState] = useState<RoomTimerState>({
    positionSec: 0,
    referenceTime: 0,
    isRunning: false,
  });
  const [displaySeconds, setDisplaySeconds] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const reactionTimersRef = useRef<number[]>([]);
  const countdownTimerRef = useRef<number | null>(null);
  const lastReactionAtRef = useRef(0);
  const prevMembersRef = useRef<Map<string, PartyMember>>(new Map());
  const hasSyncedOnceRef = useRef(false);
  const joinedAtRef = useRef<number>(Date.now());
  const isHostRef = useRef(initialIsHost);
  const allowGuestControlRef = useRef(initialAllowGuestControl);
  const timerStateRef = useRef<RoomTimerState>({
    positionSec: 0,
    referenceTime: 0,
    isRunning: false,
  });

  const identityRef = useRef<PartyIdentity | null>(identity);
  const movieSlugRef = useRef(currentMovieSlug);
  const episodeSlugRef = useRef(currentEpisodeSlug);
  const episodeNameRef = useRef(currentEpisodeName);
  const serverIndexRef = useRef(currentServerIndex);
  const onRemoteEpisodeSyncRef = useRef(onRemoteEpisodeSync);
  const onRemoteTimerNoticeRef = useRef(onRemoteTimerNotice);
  const onRemotePlaybackRef = useRef(onRemotePlayback);
  const getPlaybackStateRef = useRef(getPlaybackState);

  useEffect(() => {
    onRemotePlaybackRef.current = onRemotePlayback;
    getPlaybackStateRef.current = getPlaybackState;
  }, [onRemotePlayback, getPlaybackState]);

  useEffect(() => {
    identityRef.current = identity;
  }, [identity]);

  useEffect(() => {
    movieSlugRef.current = currentMovieSlug;
  }, [currentMovieSlug]);

  useEffect(() => {
    episodeSlugRef.current = currentEpisodeSlug;
  }, [currentEpisodeSlug]);

  useEffect(() => {
    episodeNameRef.current = currentEpisodeName;
  }, [currentEpisodeName]);

  useEffect(() => {
    serverIndexRef.current = currentServerIndex;
  }, [currentServerIndex]);

  useEffect(() => {
    onRemoteEpisodeSyncRef.current = onRemoteEpisodeSync;
  }, [onRemoteEpisodeSync]);

  useEffect(() => {
    onRemoteTimerNoticeRef.current = onRemoteTimerNotice;
  }, [onRemoteTimerNotice]);

  useEffect(() => {
    timerStateRef.current = timerState;
    setDisplaySeconds(computeElapsedSeconds(timerState));
  }, [timerState]);

  // Tick elapsed room time every second while running
  useEffect(() => {
    if (!timerState.isRunning) return;
    const interval = window.setInterval(() => {
      setDisplaySeconds(computeElapsedSeconds(timerStateRef.current));
    }, 500);
    return () => window.clearInterval(interval);
  }, [timerState.isRunning]);

  const clearCountdownTimer = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  }, []);

  const runCountdown = useCallback(
    (targetTimeMs: number, startAtSec: number) => {
      clearCountdownTimer();
      const tick = () => {
        const remainingMs = targetTimeMs - Date.now();
        if (remainingMs <= 0) {
          clearCountdownTimer();
          setCountdown(null);
          const nextState: RoomTimerState = {
            positionSec: startAtSec,
            referenceTime: targetTimeMs,
            isRunning: true,
          };
          timerStateRef.current = nextState;
          setTimerState(nextState);
          setDisplaySeconds(computeElapsedSeconds(nextState));
          return;
        }
        setCountdown(Math.min(3, Math.ceil(remainingMs / 1000)));
      };
      tick();
      countdownTimerRef.current = window.setInterval(tick, 100);
    },
    [clearCountdownTimer]
  );

  useEffect(() => {
    isHostRef.current = isHost;
  }, [isHost]);

  useEffect(() => {
    allowGuestControlRef.current = allowGuestControl;
  }, [allowGuestControl]);

  const appendMessage = useCallback((msg: PartyChatMessage) => {
    setMessages((prev) => {
      if (prev.some((existing) => existing.id === msg.id)) return prev;
      const next = [...prev, msg];
      return next.length > MAX_CHAT_MESSAGES ? next.slice(next.length - MAX_CHAT_MESSAGES) : next;
    });
  }, []);

  const pushReaction = useCallback((reaction: FloatingReaction) => {
    setReactions((prev) => [...prev, reaction].slice(-25));
    const timer = window.setTimeout(() => {
      setReactions((prev) => prev.filter((item) => item.id !== reaction.id));
      reactionTimersRef.current = reactionTimersRef.current.filter((id) => id !== timer);
    }, REACTION_DURATION_MS);
    reactionTimersRef.current.push(timer);
  }, []);

  // Keep local host & guest control defaults aligned when starting a new room
  useEffect(() => {
    if (!roomId) {
      setIsHost(false);
      isHostRef.current = false;
      setAllowGuestControl(false);
      allowGuestControlRef.current = false;
      return;
    }
    setIsHost(initialIsHost);
    isHostRef.current = initialIsHost;
    setAllowGuestControl(initialAllowGuestControl);
    allowGuestControlRef.current = initialAllowGuestControl;
  }, [roomId, initialIsHost, initialAllowGuestControl]);

  const identityId = identity?.id ?? null;

  useEffect(() => {
    if (!supabase || !roomId || !identityId) {
      setIsConnected(false);
      setMembers([]);
      setMessages([]);
      setReactions([]);
      clearCountdownTimer();
      setCountdown(null);
      const resetState: RoomTimerState = { positionSec: 0, referenceTime: 0, isRunning: false };
      timerStateRef.current = resetState;
      setTimerState(resetState);
      setDisplaySeconds(0);
      prevMembersRef.current = new Map();
      hasSyncedOnceRef.current = false;
      return;
    }

    const client = supabase;
    joinedAtRef.current = Date.now();
    hasSyncedOnceRef.current = false;
    prevMembersRef.current = new Map();
    setMessages([]);
    setReactions([]);

    const channel = client.channel(`watch-party:${roomId}`, {
      config: {
        broadcast: { self: false },
        presence: { key: identityId },
      },
    });
    channelRef.current = channel;

    const sendCurrentEpisodeSync = (updatedByName: string) => {
      if (!episodeSlugRef.current) return;
      const payload: EpisodeSyncPayload = {
        movieSlug: movieSlugRef.current,
        episodeSlug: episodeSlugRef.current,
        episodeName: episodeNameRef.current,
        serverIndex: serverIndexRef.current,
        updatedBy: updatedByName,
        allowGuestControl: allowGuestControlRef.current,
      };
      channel.send({
        type: 'broadcast',
        event: 'sync_episode',
        payload,
      });
    };

    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState<PartyMember>();
      const memberMap = new Map<string, PartyMember>();

      Object.values(state).forEach((entries) => {
        entries.forEach((entry) => {
          if (entry && entry.id) {
            const existing = memberMap.get(entry.id);
            if (!existing || entry.joinedAt < existing.joinedAt) {
              memberMap.set(entry.id, entry);
            }
          }
        });
      });

      const sorted = Array.from(memberMap.values()).sort((a, b) => {
        if (a.role !== b.role) return a.role === 'host' ? -1 : 1;
        return a.joinedAt - b.joinedAt;
      });

      setMembers(sorted);

      if (hasSyncedOnceRef.current) {
        const prevMap = prevMembersRef.current;
        sorted.forEach((member) => {
          if (!prevMap.has(member.id) && member.id !== identityId) {
            appendMessage(createSystemMessage(`👋 ${member.name} đã tham gia phòng`));
          }
        });
        prevMap.forEach((prevMember, prevId) => {
          if (!memberMap.has(prevId) && prevId !== identityId) {
            appendMessage(createSystemMessage(`💨 ${prevMember.name} đã rời phòng`));
          }
        });
      } else {
        hasSyncedOnceRef.current = true;
      }

      prevMembersRef.current = memberMap;

      // Auto-promote the earliest member if there is no active host
      const hasActiveHost = sorted.some((member) => member.role === 'host');
      if (!hasActiveHost && sorted.length > 0 && sorted[0].id === identityId && !isHostRef.current) {
        const me = identityRef.current;
        if (me) {
          isHostRef.current = true;
          setIsHost(true);
          channel.track({
            id: me.id,
            name: me.name,
            avatar: me.avatar,
            role: 'host' satisfies WatchPartyRole,
            joinedAt: joinedAtRef.current,
          });
          appendMessage(createSystemMessage(`👑 ${me.name} đã trở thành chủ phòng`));
        }
      }
    });

    channel.on('broadcast', { event: 'request_sync' }, () => {
      if (!isHostRef.current) return;
      const me = identityRef.current;
      sendCurrentEpisodeSync(me?.name || 'Chủ phòng');
      // Push current video playback state (HLS auto-sync) for late joiners
      const playback = getPlaybackStateRef.current?.();
      if (playback && me) {
        const playbackPayload: PlaybackSyncPayload = {
          action: 'heartbeat',
          time: playback.time,
          paused: playback.paused,
          sentAt: Date.now(),
          episodeSlug: episodeSlugRef.current,
          senderId: me.id,
          updatedBy: me.name,
        };
        channel.send({ type: 'broadcast', event: 'sync_playback', payload: playbackPayload });
      }
      // Also push current room timer so late-joining guests see the host's elapsed time
      const curTimer = timerStateRef.current;
      if (curTimer.isRunning || curTimer.positionSec > 0) {
        const timerPayload: TimerSyncPayload = {
          action: curTimer.isRunning ? 'start' : 'pause',
          positionSec: curTimer.positionSec,
          referenceTime: curTimer.referenceTime,
          isRunning: curTimer.isRunning,
          updatedBy: me?.name || 'Chủ phòng',
        };
        channel.send({
          type: 'broadcast',
          event: 'sync_timer',
          payload: timerPayload,
        });
      }
    });

    channel.on('broadcast', { event: 'sync_playback' }, ({ payload }) => {
      const data = payload as PlaybackSyncPayload | undefined;
      if (!data || typeof data.time !== 'number' || !data.episodeSlug) return;
      if (data.action === 'play') {
        appendMessage(createSystemMessage(`▶️ ${data.updatedBy} đã phát · ${formatSyncTime(data.time)}`));
      } else if (data.action === 'pause') {
        appendMessage(createSystemMessage(`⏸️ ${data.updatedBy} tạm dừng · ${formatSyncTime(data.time)}`));
      } else if (data.action === 'seek') {
        appendMessage(createSystemMessage(`⏩ ${data.updatedBy} tua tới ${formatSyncTime(data.time)}`));
      }
      onRemotePlaybackRef.current?.(data);
    });

    channel.on('broadcast', { event: 'sync_timer' }, ({ payload }) => {
      const data = payload as TimerSyncPayload | undefined;
      if (!data) return;

      if (data.action === 'countdown') {
        runCountdown(data.referenceTime, data.positionSec);
        const text = `⏱️ ${data.updatedBy} bắt đầu đếm ngược 3-2-1 để cùng bấm Play ở ${formatSyncTime(data.positionSec)}`;
        appendMessage(createSystemMessage(text));
        onRemoteTimerNoticeRef.current?.(text);
        return;
      }

      clearCountdownTimer();
      setCountdown(null);
      const nextState: RoomTimerState = {
        positionSec: Math.max(0, data.positionSec),
        referenceTime: data.referenceTime,
        isRunning: Boolean(data.isRunning),
      };
      timerStateRef.current = nextState;
      setTimerState(nextState);
      setDisplaySeconds(computeElapsedSeconds(nextState));

      if (data.action === 'seek') {
        const text = `⏩ ${data.updatedBy} đang ở mốc ${formatSyncTime(data.positionSec)} — hãy tua tới ${formatSyncTime(data.positionSec)}`;
        appendMessage(createSystemMessage(text));
        onRemoteTimerNoticeRef.current?.(text);
      } else if (data.action === 'pause') {
        const text = `⏸️ ${data.updatedBy} tạm dừng đồng hồ ở ${formatSyncTime(data.positionSec)}`;
        appendMessage(createSystemMessage(text));
      } else if (data.action === 'reset') {
        appendMessage(createSystemMessage(`🔄 ${data.updatedBy} đã đặt lại đồng hồ về 00:00`));
      }
    });

    channel.on('broadcast', { event: 'sync_episode' }, ({ payload }) => {
      const data = payload as EpisodeSyncPayload | undefined;
      if (!data || !data.episodeSlug) return;

      const episodeChanged =
        data.episodeSlug !== episodeSlugRef.current ||
        data.serverIndex !== serverIndexRef.current;

      setAllowGuestControl(Boolean(data.allowGuestControl));
      allowGuestControlRef.current = Boolean(data.allowGuestControl);
      onRemoteEpisodeSyncRef.current(data);

      if (episodeChanged) {
        appendMessage(
          createSystemMessage(`🎬 ${data.updatedBy} đã chuyển sang Tập ${data.episodeName}`)
        );
      }
    });

    channel.on('broadcast', { event: 'room_settings' }, ({ payload }) => {
      const data = payload as RoomSettingsPayload | undefined;
      if (!data || typeof data.allowGuestControl !== 'boolean') return;

      setAllowGuestControl(data.allowGuestControl);
      allowGuestControlRef.current = data.allowGuestControl;
      appendMessage(
        createSystemMessage(
          data.allowGuestControl
            ? '🔓 Mọi người đều có thể đổi tập'
            : '🔒 Chỉ chủ phòng mới được đổi tập'
        )
      );
    });

    channel.on('broadcast', { event: 'chat' }, ({ payload }) => {
      const msg = payload as PartyChatMessage | undefined;
      if (!msg || !msg.id || !msg.text) return;
      appendMessage(msg);
    });

    channel.on('broadcast', { event: 'reaction' }, ({ payload }) => {
      const reaction = payload as FloatingReaction | undefined;
      if (!reaction || !reaction.id || !reaction.emoji) return;
      pushReaction(reaction);
    });

    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        setIsConnected(true);
        const me = identityRef.current;
        if (me) {
          const initialRole: WatchPartyRole = isHostRef.current ? 'host' : 'guest';
          await channel.track({
            id: me.id,
            name: me.name,
            avatar: me.avatar,
            role: initialRole,
            joinedAt: joinedAtRef.current,
          });
          appendMessage(
            createSystemMessage(
              initialRole === 'host'
                ? `✨ Bạn đã tạo phòng ${roomId}`
                : `✨ Bạn đã vào phòng ${roomId}`
            )
          );
          if (initialRole === 'guest') {
            channel.send({
              type: 'broadcast',
              event: 'request_sync',
              payload: { requesterId: me.id },
            });
          }
        }
      } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        setIsConnected(false);
      }
    });

    return () => {
      reactionTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      reactionTimersRef.current = [];
      clearCountdownTimer();
      channelRef.current = null;
      setIsConnected(false);
      void client.removeChannel(channel);
    };
  }, [roomId, identityId, appendMessage, pushReaction, runCountdown, clearCountdownTimer]);

  const canControlEpisode = !roomId || isHost || allowGuestControl;

  const sendChatMessage = useCallback(
    (rawText: string) => {
      const text = rawText.trim();
      const me = identityRef.current;
      if (!text || !roomId || !me || !channelRef.current) return;

      const msg: PartyChatMessage = {
        id: createMessageId(),
        senderId: me.id,
        senderName: me.name,
        senderAvatar: me.avatar,
        senderRole: isHostRef.current ? 'host' : 'guest',
        text: text.slice(0, 400),
        createdAt: Date.now(),
      };

      appendMessage(msg);
      void channelRef.current.send({
        type: 'broadcast',
        event: 'chat',
        payload: msg,
      });
    },
    [roomId, appendMessage]
  );

  const sendReaction = useCallback(
    (emoji: string) => {
      const me = identityRef.current;
      if (!emoji || !roomId || !me || !channelRef.current) return;

      const now = Date.now();
      if (now - lastReactionAtRef.current < REACTION_THROTTLE_MS) return;
      lastReactionAtRef.current = now;

      const reaction: FloatingReaction = {
        id: createMessageId(),
        emoji,
        senderName: me.name,
        x: 68 + Math.floor(Math.random() * 24),
      };

      pushReaction(reaction);
      void channelRef.current.send({
        type: 'broadcast',
        event: 'reaction',
        payload: reaction,
      });
    },
    [roomId, pushReaction]
  );

  const broadcastEpisodeChange = useCallback(
    (episodeSlug: string, episodeName: string, serverIndex: number) => {
      const me = identityRef.current;
      if (!roomId || !me || !channelRef.current) return;
      if (!isHostRef.current && !allowGuestControlRef.current) return;

      const payload: EpisodeSyncPayload = {
        movieSlug: movieSlugRef.current,
        episodeSlug,
        episodeName,
        serverIndex,
        updatedBy: me.name,
        allowGuestControl: allowGuestControlRef.current,
      };

      void channelRef.current.send({
        type: 'broadcast',
        event: 'sync_episode',
        payload,
      });
      appendMessage(createSystemMessage(`🎬 ${me.name} đã chuyển sang Tập ${episodeName}`));
    },
    [roomId, appendMessage]
  );

  const toggleAllowGuestControl = useCallback(() => {
    const me = identityRef.current;
    if (!roomId || !isHostRef.current || !me || !channelRef.current) return;

    const next = !allowGuestControlRef.current;
    allowGuestControlRef.current = next;
    setAllowGuestControl(next);

    const payload: RoomSettingsPayload = {
      allowGuestControl: next,
      updatedBy: me.name,
    };

    void channelRef.current.send({
      type: 'broadcast',
      event: 'room_settings',
      payload,
    });
    appendMessage(
      createSystemMessage(
        next ? '🔓 Mọi người đều có thể đổi tập' : '🔒 Chỉ chủ phòng mới được đổi tập'
      )
    );
  }, [roomId, appendMessage]);

  const broadcastPlayback = useCallback(
    (action: PlaybackAction, time: number, paused: boolean) => {
      const me = identityRef.current;
      if (!roomId || !me || !channelRef.current) return;
      if (!isHostRef.current && !allowGuestControlRef.current) return;
      const payload: PlaybackSyncPayload = {
        action,
        time,
        paused,
        sentAt: Date.now(),
        episodeSlug: episodeSlugRef.current,
        senderId: me.id,
        updatedBy: me.name,
      };
      void channelRef.current.send({ type: 'broadcast', event: 'sync_playback', payload });
    },
    [roomId]
  );

  const sendTimerEvent = useCallback(
    (payload: TimerSyncPayload) => {
      if (!channelRef.current) return;
      void channelRef.current.send({
        type: 'broadcast',
        event: 'sync_timer',
        payload,
      });
    },
    []
  );

  const startSyncCountdown = useCallback(
    (startAtSec?: number) => {
      const me = identityRef.current;
      if (!roomId || !isHostRef.current || !me) return;
      const targetSec =
        typeof startAtSec === 'number'
          ? Math.max(0, startAtSec)
          : Math.floor(computeElapsedSeconds(timerStateRef.current));
      const targetTimeMs = Date.now() + 3150;
      runCountdown(targetTimeMs, targetSec);
      const payload: TimerSyncPayload = {
        action: 'countdown',
        positionSec: targetSec,
        referenceTime: targetTimeMs,
        isRunning: true,
        updatedBy: me.name,
      };
      sendTimerEvent(payload);
      appendMessage(
        createSystemMessage(
          `⏱️ ${me.name} bắt đầu đếm ngược 3-2-1 để cùng bấm Play ở ${formatSyncTime(targetSec)}`
        )
      );
    },
    [roomId, runCountdown, sendTimerEvent, appendMessage]
  );

  const pauseRoomTimer = useCallback(() => {
    const me = identityRef.current;
    if (!roomId || !isHostRef.current || !me) return;
    clearCountdownTimer();
    setCountdown(null);
    const frozenSec = Math.floor(computeElapsedSeconds(timerStateRef.current));
    const nextState: RoomTimerState = {
      positionSec: frozenSec,
      referenceTime: Date.now(),
      isRunning: false,
    };
    timerStateRef.current = nextState;
    setTimerState(nextState);
    setDisplaySeconds(frozenSec);
    sendTimerEvent({
      action: 'pause',
      positionSec: frozenSec,
      referenceTime: nextState.referenceTime,
      isRunning: false,
      updatedBy: me.name,
    });
    appendMessage(createSystemMessage(`⏸️ ${me.name} tạm dừng đồng hồ ở ${formatSyncTime(frozenSec)}`));
  }, [roomId, clearCountdownTimer, sendTimerEvent, appendMessage]);

  const resumeRoomTimer = useCallback(() => {
    const me = identityRef.current;
    if (!roomId || !isHostRef.current || !me) return;
    clearCountdownTimer();
    setCountdown(null);
    const curSec = Math.floor(computeElapsedSeconds(timerStateRef.current));
    const now = Date.now();
    const nextState: RoomTimerState = {
      positionSec: curSec,
      referenceTime: now,
      isRunning: true,
    };
    timerStateRef.current = nextState;
    setTimerState(nextState);
    setDisplaySeconds(curSec);
    sendTimerEvent({
      action: 'start',
      positionSec: curSec,
      referenceTime: now,
      isRunning: true,
      updatedBy: me.name,
    });
  }, [roomId, clearCountdownTimer, sendTimerEvent]);

  const seekRoomTimer = useCallback(
    (seconds: number) => {
      const me = identityRef.current;
      if (!roomId || !isHostRef.current || !me) return;
      clearCountdownTimer();
      setCountdown(null);
      const safeSec = Math.max(0, Math.floor(seconds));
      const now = Date.now();
      const wasRunning = timerStateRef.current.isRunning;
      const nextState: RoomTimerState = {
        positionSec: safeSec,
        referenceTime: now,
        isRunning: wasRunning,
      };
      timerStateRef.current = nextState;
      setTimerState(nextState);
      setDisplaySeconds(safeSec);
      sendTimerEvent({
        action: 'seek',
        positionSec: safeSec,
        referenceTime: now,
        isRunning: wasRunning,
        updatedBy: me.name,
      });
      appendMessage(
        createSystemMessage(
          `⏩ ${me.name} báo mốc thời gian ${formatSyncTime(safeSec)} — hãy tua tới ${formatSyncTime(safeSec)}`
        )
      );
    },
    [roomId, clearCountdownTimer, sendTimerEvent, appendMessage]
  );

  const resetRoomTimer = useCallback(() => {
    const me = identityRef.current;
    if (!roomId || !isHostRef.current || !me) return;
    clearCountdownTimer();
    setCountdown(null);
    const nextState: RoomTimerState = {
      positionSec: 0,
      referenceTime: Date.now(),
      isRunning: false,
    };
    timerStateRef.current = nextState;
    setTimerState(nextState);
    setDisplaySeconds(0);
    sendTimerEvent({
      action: 'reset',
      positionSec: 0,
      referenceTime: nextState.referenceTime,
      isRunning: false,
      updatedBy: me.name,
    });
    appendMessage(createSystemMessage(`🔄 ${me.name} đã đặt lại đồng hồ về 00:00`));
  }, [roomId, clearCountdownTimer, sendTimerEvent, appendMessage]);

  return {
    isConnected,
    isHost,
    allowGuestControl,
    canControlEpisode,
    members,
    messages,
    reactions,
    isTimerRunning: timerState.isRunning,
    elapsedSeconds: displaySeconds,
    countdown,
    sendChatMessage,
    sendReaction,
    broadcastEpisodeChange,
    broadcastPlayback,
    toggleAllowGuestControl,
    startSyncCountdown,
    pauseRoomTimer,
    resumeRoomTimer,
    seekRoomTimer,
    resetRoomTimer,
  };
}
