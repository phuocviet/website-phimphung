import { useState, useEffect, useRef, useCallback } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type {
  EpisodeSyncPayload,
  FloatingReaction,
  PartyChatMessage,
  PartyIdentity,
  PartyMember,
  RoomSettingsPayload,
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
}: UseWatchPartyOptions) {
  const [isConnected, setIsConnected] = useState(false);
  const [isHost, setIsHost] = useState(initialIsHost);
  const [allowGuestControl, setAllowGuestControl] = useState(initialAllowGuestControl);
  const [members, setMembers] = useState<PartyMember[]>([]);
  const [messages, setMessages] = useState<PartyChatMessage[]>([]);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const reactionTimersRef = useRef<number[]>([]);
  const lastReactionAtRef = useRef(0);
  const prevMembersRef = useRef<Map<string, PartyMember>>(new Map());
  const hasSyncedOnceRef = useRef(false);
  const joinedAtRef = useRef<number>(Date.now());
  const isHostRef = useRef(initialIsHost);
  const allowGuestControlRef = useRef(initialAllowGuestControl);

  const identityRef = useRef<PartyIdentity | null>(identity);
  const movieSlugRef = useRef(currentMovieSlug);
  const episodeSlugRef = useRef(currentEpisodeSlug);
  const episodeNameRef = useRef(currentEpisodeName);
  const serverIndexRef = useRef(currentServerIndex);
  const onRemoteEpisodeSyncRef = useRef(onRemoteEpisodeSync);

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
      channelRef.current = null;
      setIsConnected(false);
      void client.removeChannel(channel);
    };
  }, [roomId, identityId, appendMessage, pushReaction]);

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

  return {
    isConnected,
    isHost,
    allowGuestControl,
    canControlEpisode,
    members,
    messages,
    reactions,
    sendChatMessage,
    sendReaction,
    broadcastEpisodeChange,
    toggleAllowGuestControl,
  };
}
