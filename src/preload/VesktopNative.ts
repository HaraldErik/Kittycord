/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2023 Vendicated and Vencord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { Node } from "@vencord/venmic";
import { ipcRenderer } from "electron/renderer";
import type { IpcMessage, IpcResponse } from "main/ipcCommands";
import type { Settings } from "shared/settings";
import type { KeybindStatus } from "shared/utils/keybind";

import { IpcEvents } from "../shared/IpcEvents";
import { KittyBadgesIpc } from "../shared/kittyBadges";
import { invoke, sendSync } from "./typedIpc";

type SpellCheckerResultCallback = (word: string, suggestions: string[]) => void;

const spellCheckCallbacks = new Set<SpellCheckerResultCallback>();

ipcRenderer.on(IpcEvents.SPELLCHECK_RESULT, (_, w: string, s: string[]) => {
    spellCheckCallbacks.forEach(cb => cb(w, s));
});

let onDevtoolsOpen = () => {};
let onDevtoolsClose = () => {};

ipcRenderer.on(IpcEvents.DEVTOOLS_OPENED, () => onDevtoolsOpen());
ipcRenderer.on(IpcEvents.DEVTOOLS_CLOSED, () => onDevtoolsClose());

export const VesktopNative = {
    kittyBadges: {
        loginStart: () =>
            ipcRenderer.invoke(KittyBadgesIpc.LOGIN_START) as Promise<{ userCode: string; expiresAt: number }>,
        loginStatus: () =>
            ipcRenderer.invoke(KittyBadgesIpc.LOGIN_STATUS) as Promise<import("shared/kittyBadges").LoginStatus>,
        loginCancel: () => ipcRenderer.invoke(KittyBadgesIpc.LOGIN_CANCEL) as Promise<void>,
        logout: () => ipcRenderer.invoke(KittyBadgesIpc.LOGOUT) as Promise<void>,
        deleteAccount: () => ipcRenderer.invoke(KittyBadgesIpc.DELETE_ACCOUNT) as Promise<boolean>,
        me: () => ipcRenderer.invoke(KittyBadgesIpc.ME) as Promise<import("shared/kittyBadges").MeResponse | null>,
        set: (action: "add" | "remove", badge: string) =>
            ipcRenderer.invoke(KittyBadgesIpc.SET, action, badge) as Promise<
                import("shared/kittyBadges").MeResponse | null
            >,
        lookup: (users: string[]) =>
            ipcRenderer.invoke(KittyBadgesIpc.LOOKUP, users) as Promise<import("shared/kittyBadges").BadgeLookup>,
        catalog: () =>
            ipcRenderer.invoke(KittyBadgesIpc.CATALOG) as Promise<import("shared/kittyBadges").CatalogBadge[]>
    },
    app: {
        relaunch: () => invoke<void>(IpcEvents.RELAUNCH),
        getVersion: () => sendSync<void>(IpcEvents.GET_VERSION),
        getGitHash: () => sendSync<string>(IpcEvents.GET_GIT_HASH),
        isDevBuild: () => IS_DEV,
        setBadgeCount: (count: number) => invoke<void>(IpcEvents.SET_BADGE_COUNT, count),
        supportsWindowsTransparency: () => sendSync<boolean>(IpcEvents.SUPPORTS_WINDOWS_TRANSPARENCY),
        getEnableHardwareAcceleration: () => sendSync<boolean>(IpcEvents.GET_ENABLE_HARDWARE_ACCELERATION),
        hasNvencDriver: () => sendSync<boolean>(IpcEvents.HAS_NVENC_DRIVER),
        isOutdated: () => invoke<boolean>(IpcEvents.UPDATER_IS_OUTDATED),
        openUpdater: () => invoke<void>(IpcEvents.UPDATER_OPEN),
        getPlatformSpoofInfo: () =>
            sendSync<{
                spoofed: boolean;
                originalPlatform: string;
                spoofedPlatform: string | null;
            }>(IpcEvents.GET_PLATFORM_SPOOF_INFO),
        getRendererCss: () => invoke<string>(IpcEvents.GET_VESKTOP_RENDERER_CSS),
        onRendererCssUpdate: (cb: (newCss: string) => void) => {
            if (!IS_DEV) return;

            ipcRenderer.on(IpcEvents.VESKTOP_RENDERER_CSS_UPDATE, (_e, newCss: string) => cb(newCss));
        }
    },
    autostart: {
        isEnabled: () => sendSync<boolean>(IpcEvents.AUTOSTART_ENABLED),
        enable: () => invoke<void>(IpcEvents.ENABLE_AUTOSTART),
        disable: () => invoke<void>(IpcEvents.DISABLE_AUTOSTART)
    },
    fileManager: {
        isUsingCustomVencordDir: () => sendSync<boolean>(IpcEvents.IS_USING_CUSTOM_VENCORD_DIR),
        showCustomVencordDir: () => invoke<void>(IpcEvents.SHOW_CUSTOM_VENCORD_DIR),
        selectEquicordDir: (value?: null) =>
            invoke<"cancelled" | "invalid" | "ok">(IpcEvents.SELECT_VENCORD_DIR, value),
        chooseUserAsset: (asset: string, value?: null) =>
            invoke<"cancelled" | "invalid" | "ok" | "failed">(IpcEvents.CHOOSE_USER_ASSET, asset, value)
    },
    settings: {
        get: () => sendSync<Settings>(IpcEvents.GET_SETTINGS),
        set: (settings: Settings, path?: string) => invoke<void>(IpcEvents.SET_SETTINGS, settings, path)
    },
    spellcheck: {
        getAvailableLanguages: () => sendSync<string[]>(IpcEvents.SPELLCHECK_GET_AVAILABLE_LANGUAGES),
        onSpellcheckResult(cb: SpellCheckerResultCallback) {
            spellCheckCallbacks.add(cb);
        },
        offSpellcheckResult(cb: SpellCheckerResultCallback) {
            spellCheckCallbacks.delete(cb);
        },
        replaceMisspelling: (word: string) => invoke<void>(IpcEvents.SPELLCHECK_REPLACE_MISSPELLING, word),
        addToDictionary: (word: string) => invoke<void>(IpcEvents.SPELLCHECK_ADD_TO_DICTIONARY, word)
    },
    win: {
        focus: () => invoke<void>(IpcEvents.FOCUS),
        close: (key?: string) => invoke<void>(IpcEvents.CLOSE, key),
        minimize: (key?: string) => invoke<void>(IpcEvents.MINIMIZE, key),
        maximize: (key?: string) => invoke<void>(IpcEvents.MAXIMIZE, key),
        flashFrame: (flag: boolean) => invoke<void>(IpcEvents.FLASH_FRAME, flag),
        setDevtoolsCallbacks: (onOpen: () => void, onClose: () => void) => {
            onDevtoolsOpen = onOpen;
            onDevtoolsClose = onClose;
        }
    },
    capturer: {
        getLargeThumbnail: (id: string) => invoke<string>(IpcEvents.CAPTURER_GET_LARGE_THUMBNAIL, id)
    },
    /** only available on Linux. */
    virtmic: {
        list: () =>
            invoke<
                { ok: false; isGlibCxxOutdated: boolean } | { ok: true; targets: Node[]; hasPipewirePulse: boolean }
            >(IpcEvents.VIRT_MIC_LIST),
        start: (include: Node[]) => invoke<void>(IpcEvents.VIRT_MIC_START, include),
        startSystem: (exclude: Node[]) => invoke<void>(IpcEvents.VIRT_MIC_START_SYSTEM, exclude),
        unmute: () => invoke<void>(IpcEvents.VIRT_MIC_UNMUTE),
        stop: () => invoke<void>(IpcEvents.VIRT_MIC_STOP)
    },
    keybinds: {
        getStatus: () => invoke<KeybindStatus>(IpcEvents.KEYBINDS_GET_STATUS),
        getSocketPath: () => sendSync<string>(IpcEvents.KEYBINDS_GET_SOCKET_PATH),
        retry: () => invoke<void>(IpcEvents.KEYBINDS_RETRY),
        requestPermission: () => invoke<void>(IpcEvents.KEYBINDS_REQUEST_PERMISSION),
        configurePortal: () => invoke<void>(IpcEvents.KEYBINDS_CONFIGURE_PORTAL)
    },
    clipboard: {
        copyImage: (imageBuffer: Uint8Array, imageSrc: string) =>
            invoke<void>(IpcEvents.CLIPBOARD_COPY_IMAGE, imageBuffer, imageSrc)
    },
    tray: {
        setVoiceState: (state: string) => invoke<void>(IpcEvents.VOICE_STATE_CHANGED, state),
        setVoiceCallState: (inCall: boolean) => invoke<void>(IpcEvents.VOICE_CALL_STATE_CHANGED, inCall)
    },
    voice: {
        /** Kittycord: push the current voice call details to the main process (voice details socket) */
        sendDetails: (details: import("shared/kittyVoiceSocket").VoiceDetails) =>
            ipcRenderer.send(IpcEvents.VOICE_DETAILS_UPDATE, details),
        getSocketPath: () => sendSync<string>(IpcEvents.GET_VOICE_SOCKET_PATH),
        onToggleSelfMute: (listener: (...args: any[]) => void) => {
            ipcRenderer.on(IpcEvents.TOGGLE_SELF_MUTE, listener);
        },
        onToggleSelfDeaf: (listener: (...args: any[]) => void) => {
            ipcRenderer.on(IpcEvents.TOGGLE_SELF_DEAF, listener);
        },
        onToggleVAD: (listener: (...args: any[]) => void) => {
            ipcRenderer.on(IpcEvents.TOGGLE_VAD, listener);
        }
    },
    debug: {
        launchGpu: () => invoke<void>(IpcEvents.DEBUG_LAUNCH_GPU),
        launchWebrtcInternals: () => invoke<void>(IpcEvents.DEBUG_LAUNCH_WEBRTC_INTERNALS)
    },
    rpc: {
        ready: () => invoke<void>(IpcEvents.RPC_READY),
        send: (id: string, json: string) => invoke<void>(IpcEvents.RPC_SEND, id, json),
        close: (id: string, code: number, message?: string) => invoke<void>(IpcEvents.RPC_CLOSE, id, code, message)
    },
    commands: {
        onCommand(cb: (message: IpcMessage) => void) {
            ipcRenderer.on(IpcEvents.IPC_COMMAND, (_, message) => cb(message));
        },
        respond: (response: IpcResponse) => ipcRenderer.send(IpcEvents.IPC_COMMAND, response)
    }
};
