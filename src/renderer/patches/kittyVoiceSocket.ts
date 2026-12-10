/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Kittycord "Expose Voice Details Socket", renderer half: collects the current call from Discord's stores
// and pushes it to the main process, which serves it on a local socket (src/main/kittyVoiceSocket.ts).
// Only runs while the setting is on. Protocol: docs/voice-socket.md

import { onceReady } from "@equicord/types/webpack";
import {
    ChannelStore,
    GuildMemberStore,
    GuildStore,
    MediaEngineStore,
    SelectedChannelStore,
    SpeakingStore,
    UserStore,
    VoiceStateStore
} from "@equicord/types/webpack/common";
import { Settings } from "renderer/settings";
import { EMPTY_VOICE_DETAILS, VoiceDetails, VoiceUser } from "shared/kittyVoiceSocket";

function absoluteUrl(url: string) {
    if (!url) return "";
    if (url.startsWith("//")) return "https:" + url;
    if (url.startsWith("/")) return "https://discord.com" + url;
    return url;
}

function channelName(channel: any, selfId: string): string {
    if (channel.name) return channel.name;
    const names = (channel.recipients ?? [])
        .filter((id: string) => id !== selfId)
        .map((id: string) => {
            const u = UserStore.getUser(id);
            return u?.globalName || u?.username;
        })
        .filter(Boolean);
    return names.length ? names.join(", ") : "Call";
}

function collect(): VoiceDetails {
    const me = UserStore.getCurrentUser();
    const self = {
        id: me?.id ?? null,
        mute: Boolean((MediaEngineStore as any).isSelfMute?.()),
        deaf: Boolean((MediaEngineStore as any).isSelfDeaf?.())
    };

    const channelId = SelectedChannelStore.getVoiceChannelId();
    const channel = channelId ? ChannelStore.getChannel(channelId) : null;
    if (!me || !channelId || !channel) return { ...EMPTY_VOICE_DETAILS, self };

    const guildId: string | null = channel.guild_id || null;
    const states = VoiceStateStore.getVoiceStatesForChannel(channelId) ?? {};

    const users: VoiceUser[] = [];
    for (const [userId, state] of Object.entries(states) as [string, any][]) {
        const user = UserStore.getUser(userId);
        if (!user) continue;
        const nick = guildId ? GuildMemberStore.getMember(guildId, userId)?.nick : null;
        const isSelf = userId === me.id;
        users.push({
            id: userId,
            username: user.username,
            displayName: nick || (user as any).globalName || user.username,
            avatarUrl: absoluteUrl(user.getAvatarURL(guildId, 64, false)),
            speaking: SpeakingStore.isSpeaking(userId),
            mute: Boolean(state.mute),
            deaf: Boolean(state.deaf),
            selfMute: isSelf ? self.mute : Boolean(state.selfMute),
            selfDeaf: isSelf ? self.deaf : Boolean(state.selfDeaf),
            selfVideo: Boolean(state.selfVideo),
            selfStream: Boolean(state.selfStream),
            isSelf
        });
    }
    users.sort((a, b) => Number(b.isSelf) - Number(a.isSelf) || a.displayName.localeCompare(b.displayName));

    return {
        inCall: true,
        channel: {
            id: channelId,
            name: channelName(channel, me.id),
            guildId,
            guildName: guildId ? (GuildStore.getGuild(guildId)?.name ?? null) : null
        },
        self,
        users
    };
}

let lastSent = "";
let pending: ReturnType<typeof setTimeout> | null = null;

function push() {
    pending = null;
    if (!Settings.store.kittyVoiceSocket) {
        lastSent = "";
        return;
    }
    try {
        const details = collect();
        const json = JSON.stringify(details);
        if (json === lastSent) return;
        lastSent = json;
        VesktopNative.voice.sendDetails(details);
    } catch (err) {
        console.error("[Kittycord] Voice details socket: failed to collect voice state", err);
    }
}

// Speaking flips many times a second, so batch store changes into one update per 50 ms
function schedule() {
    if (!pending) pending = setTimeout(push, 50);
}

onceReady.then(() => {
    for (const store of [VoiceStateStore, SelectedChannelStore, MediaEngineStore, SpeakingStore]) {
        (store as any).addChangeListener?.(schedule);
    }
    Settings.addChangeListener("kittyVoiceSocket", enabled => {
        lastSent = "";
        if (enabled) schedule();
    });
    schedule();
});
