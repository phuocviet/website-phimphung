export type WatchPartyRole = 'host' | 'guest';

export interface PartyIdentity {
  id: string;
  name: string;
  avatar: string;
}

export interface PartyMember {
  id: string;
  name: string;
  avatar: string;
  role: WatchPartyRole;
  joinedAt: number;
}

export interface PartyChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  senderRole: WatchPartyRole;
  text: string;
  createdAt: number;
  isSystem?: boolean;
}

export interface FloatingReaction {
  id: string;
  emoji: string;
  senderName: string;
  x: number;
}

export interface EpisodeSyncPayload {
  movieSlug: string;
  episodeSlug: string;
  episodeName: string;
  serverIndex: number;
  updatedBy: string;
  allowGuestControl: boolean;
}

export interface RoomSettingsPayload {
  allowGuestControl: boolean;
  updatedBy: string;
}

export type TimerSyncAction = 'countdown' | 'start' | 'pause' | 'seek' | 'reset';

export interface TimerSyncPayload {
  action: TimerSyncAction;
  /** Elapsed playback seconds at referenceTime */
  positionSec: number;
  /** Unix timestamp (ms) when positionSec was recorded (or when countdown ends) */
  referenceTime: number;
  /** Whether the room timer is currently ticking */
  isRunning: boolean;
  updatedBy: string;
}

export type PlaybackAction = 'play' | 'pause' | 'seek' | 'heartbeat';

export interface PlaybackSyncPayload {
  action: PlaybackAction;
  /** Video currentTime (seconds) at sentAt */
  time: number;
  paused: boolean;
  /** Unix timestamp (ms) when the event was sent */
  sentAt: number;
  episodeSlug: string;
  senderId: string;
  updatedBy: string;
}

export interface RoomTimerState {
  positionSec: number;
  referenceTime: number;
  isRunning: boolean;
}
