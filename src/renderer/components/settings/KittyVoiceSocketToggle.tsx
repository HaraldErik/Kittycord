/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SettingsComponent } from "./Settings";
import { VesktopSettingsSwitch } from "./VesktopSettingsSwitch";

export const KittyVoiceSocketToggle: SettingsComponent = ({ settings }) => {
    const path = VesktopNative.voice.getSocketPath();

    return (
        <VesktopSettingsSwitch
            title="Expose Voice Details Socket"
            description={
                "Off by default. Lets other apps on this computer (status bars, widgets, scripts) read your current voice " +
                "call: channel name, who is in it, who is speaking, mute/deafen state and avatars, and toggle your " +
                "mute/deafen. Everything stays local: it is a Unix socket only your user account can open. " +
                `Socket: ${path} (see docs/voice-socket.md in the Kittycord repo). Applies instantly.`
            }
            value={settings.kittyVoiceSocket}
            onChange={v => (settings.kittyVoiceSocket = v)}
        />
    );
};
