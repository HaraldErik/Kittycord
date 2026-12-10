/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Kittycord "Expose Voice Details Socket". Shared between the renderer (collects the data)
// and the main process (serves it on a local socket). Protocol docs: docs/voice-socket.md

export const VOICE_SOCKET_PROTOCOL_VERSION = 1;

export interface VoiceUser {
    id: string;
    username: string;
    /** Server nickname, else global display name, else username */
    displayName: string;
    /** 64px avatar, always an absolute https URL */
    avatarUrl: string;
    speaking: boolean;
    /** Server muted / deafened by a moderator */
    mute: boolean;
    deaf: boolean;
    selfMute: boolean;
    selfDeaf: boolean;
    selfVideo: boolean;
    selfStream: boolean;
    /** true for the Kittycord user themself */
    isSelf: boolean;
}

export interface VoiceChannelInfo {
    id: string;
    name: string;
    /** null for DM / group DM calls */
    guildId: string | null;
    guildName: string | null;
}

export interface VoiceDetails {
    inCall: boolean;
    channel: VoiceChannelInfo | null;
    /** Local mute/deafen state of the Kittycord user (works outside calls too) */
    self: { id: string | null; mute: boolean; deaf: boolean };
    /** Everyone in the current call, the user first */
    users: VoiceUser[];
}

export interface VoiceStateMessage extends VoiceDetails {
    type: "state";
    version: number;
}

export const EMPTY_VOICE_DETAILS: VoiceDetails = {
    inCall: false,
    channel: null,
    self: { id: null, mute: false, deaf: false },
    users: []
};
