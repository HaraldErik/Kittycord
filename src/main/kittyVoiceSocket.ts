/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Kittycord "Expose Voice Details Socket" (off by default).
//
// When enabled, a local Unix socket streams the current voice call as newline delimited JSON, so status
// bars, widgets and scripts can show who is in the call, who is speaking, and toggle mute/deafen.
// Nothing leaves the machine: the socket lives in $XDG_RUNTIME_DIR (owner-only) and is chmod 600.
// Protocol: docs/voice-socket.md

import { chmodSync, rmSync } from "fs";
import { createServer, Server, Socket } from "net";
import { dirname, join } from "path";
import { createInterface } from "readline";

import { app } from "electron";
import { IpcEvents } from "shared/IpcEvents";
import {
    EMPTY_VOICE_DETAILS,
    VOICE_SOCKET_PROTOCOL_VERSION,
    VoiceDetails,
    VoiceStateMessage
} from "shared/kittyVoiceSocket";

import { SOCKET_PATH } from "./constants";
import { mainWin } from "./mainWindow";
import { Settings } from "./settings";
import { handleSync } from "./utils/ipcWrappers";

export const VOICE_SOCKET_PATH =
    process.platform === "win32"
        ? SOCKET_PATH.replace(/equibop-/, "kittycord-voice-")
        : join(dirname(SOCKET_PATH), "kittycord-voice.sock");

let server: Server | undefined;
const clients = new Set<Socket>();
let latest: VoiceDetails = EMPTY_VOICE_DETAILS;

function stateLine() {
    const msg: VoiceStateMessage = { type: "state", version: VOICE_SOCKET_PROTOCOL_VERSION, ...latest };
    return JSON.stringify(msg) + "\n";
}

function reply(socket: Socket, obj: Record<string, unknown>) {
    if (!socket.destroyed) socket.write(JSON.stringify(obj) + "\n");
}

function runCommand(socket: Socket, line: string) {
    const command = line.trim();
    switch (command) {
        case "get":
            if (!socket.destroyed) socket.write(stateLine());
            return;
        case "toggle-mute":
            mainWin?.webContents.send(IpcEvents.TOGGLE_SELF_MUTE);
            return reply(socket, { type: "ok", command });
        case "toggle-deafen":
            mainWin?.webContents.send(IpcEvents.TOGGLE_SELF_DEAF);
            return reply(socket, { type: "ok", command });
        default:
            return reply(socket, { type: "error", error: `unknown command: ${command}` });
    }
}

function start() {
    if (server) return;
    if (process.platform !== "win32") rmSync(VOICE_SOCKET_PATH, { force: true });

    server = createServer(socket => {
        clients.add(socket);
        socket.on("error", () => {});
        socket.on("close", () => clients.delete(socket));

        socket.write(stateLine());
        createInterface({ input: socket }).on("line", line => {
            if (line.trim()) runCommand(socket, line);
        });
    });

    server.on("error", err => console.error("[Kittycord] Voice details socket failed:", err));
    server.listen(VOICE_SOCKET_PATH, () => {
        if (process.platform !== "win32") {
            try {
                chmodSync(VOICE_SOCKET_PATH, 0o600);
            } catch {}
        }
        console.log("[Kittycord] Voice details socket listening on", VOICE_SOCKET_PATH);
    });
}

function stop() {
    if (!server) return;
    for (const c of clients) c.destroy();
    clients.clear();
    server.close();
    server = undefined;
    if (process.platform !== "win32") rmSync(VOICE_SOCKET_PATH, { force: true });
}

function broadcast() {
    if (!clients.size) return;
    const line = stateLine();
    for (const c of clients) if (!c.destroyed) c.write(line);
}

export function initVoiceSocket() {
    handleSync(IpcEvents.GET_VOICE_SOCKET_PATH, () => VOICE_SOCKET_PATH);

    // renderer -> main, fire and forget (sent on every voice change while the setting is on)
    handleSync(IpcEvents.VOICE_DETAILS_UPDATE, (_e, details: VoiceDetails) => {
        if (!details || typeof details !== "object") return;
        latest = details;
        broadcast();
    });

    if (Settings.store.kittyVoiceSocket) start();
    Settings.addChangeListener("kittyVoiceSocket", enabled => {
        if (enabled) start();
        else {
            latest = EMPTY_VOICE_DETAILS;
            stop();
        }
    });
}

app.on("will-quit", stop);
