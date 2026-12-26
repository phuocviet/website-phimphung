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
