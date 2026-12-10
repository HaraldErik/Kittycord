# Voice Details Socket (Kittycord)

Kittycord can expose your current Discord voice call on a local socket, so other programs on your computer
(status bars like Quickshell/Waybar/EWW, widgets, scripts, stream overlays) can show who is in the call, who is
speaking, and toggle your mute/deafen.

It is **off by default**. Turn it on in **Discord Settings → Kittycord Settings → Kitty Integrations → Expose
Voice Details Socket**. It starts and stops instantly, no restart needed.

## Where

| Platform                    | Path                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------- |
| Linux                       | `$XDG_RUNTIME_DIR/kittycord-voice.sock` (usually `/run/user/1000/kittycord-voice.sock`) |
| Linux, Flatpak              | `$XDG_RUNTIME_DIR/app/<flatpak id>/kittycord-voice.sock`                                |
| Linux, no `XDG_RUNTIME_DIR` | `/tmp/kittycord-voice.sock`                                                             |
| macOS                       | `$TMPDIR/kittycord-voice.sock`                                                          |
| Windows                     | named pipe `\\.\pipe\kittycord-voice-<username>`                                        |

The exact path is also shown under the setting.

## Privacy

- Nothing is sent over the network. It is a Unix socket (named pipe on Windows) on your own machine.
- On Linux/macOS the socket file is `chmod 600`, so only your own user account can connect.
- Any program running as your user can read your call while the setting is on. Turn it off if you don't use it.

## Protocol

Newline-delimited JSON (one JSON object per line, UTF-8). Keep the connection open to get live updates.

### Messages from Kittycord

**`state`**: sent right after you connect, after every change (someone joins/leaves, starts/stops speaking, mutes,
...), and as a reply to `get`. Speaking changes are batched to at most one message per 50 ms.

```json
{
    "type": "state",
    "version": 1,
    "inCall": true,
    "channel": { "id": "123", "name": "General", "guildId": "456", "guildName": "My Server" },
    "self": { "id": "789", "mute": false, "deaf": false },
    "users": [
        {
            "id": "789",
            "username": "kitty",
            "displayName": "Kitty",
            "avatarUrl": "https://cdn.discordapp.com/avatars/789/abc.png?size=64",
            "speaking": true,
            "mute": false,
            "deaf": false,
            "selfMute": false,
            "selfDeaf": false,
            "selfVideo": false,
            "selfStream": false,
            "isSelf": true
        }
    ]
}
```

| Field                              | Meaning                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------ |
| `version`                          | Protocol version. Bumped only on breaking changes; new fields may be added at any time.          |
| `inCall`                           | `false` when you are not in a voice channel or call. `channel` is then `null` and `users` empty. |
| `channel.guildId` / `guildName`    | `null` for DM and group DM calls.                                                                |
| `self.mute` / `self.deaf`          | Your own mute/deafen, also valid outside calls.                                                  |
| `users`                            | Everyone in your current call, you first, then by name.                                          |
| `users[].displayName`              | Server nickname, else global display name, else username.                                        |
| `users[].avatarUrl`                | Absolute https URL of a 64px avatar (static, also for animated avatars).                         |
| `users[].speaking`                 | Currently transmitting voice.                                                                    |
| `users[].mute` / `deaf`            | Server muted/deafened by a moderator.                                                            |
| `users[].selfMute` / `selfDeaf`    | Muted/deafened themselves.                                                                       |
| `users[].selfVideo` / `selfStream` | Camera on / screen sharing.                                                                      |

**`ok`** / **`error`**: reply to a command.

```json
{ "type": "ok", "command": "toggle-mute" }
{ "type": "error", "error": "unknown command: foo" }
```

### Commands you can send

One command per line:

| Command         | Effect                                                |
| --------------- | ----------------------------------------------------- |
| `get`           | Send the current `state` again.                       |
| `toggle-mute`   | Toggle your microphone mute (same as `--toggle-mic`). |
| `toggle-deafen` | Toggle deafen (same as `--toggle-deafen`).            |

The resulting state change arrives as a normal `state` message.

## Examples

Shell (needs `socat`):

```sh
# live stream of states
socat - UNIX-CONNECT:$XDG_RUNTIME_DIR/kittycord-voice.sock

# toggle mute
echo toggle-mute | socat - UNIX-CONNECT:$XDG_RUNTIME_DIR/kittycord-voice.sock
```

Python:

```python
import json, os, socket

s = socket.socket(socket.AF_UNIX)
s.connect(os.path.join(os.environ["XDG_RUNTIME_DIR"], "kittycord-voice.sock"))
for line in s.makefile():
    msg = json.loads(line)
    if msg["type"] == "state":
        speaking = [u["displayName"] for u in msg["users"] if u["speaking"]]
        print(msg["channel"]["name"] if msg["inCall"] else "not in call", speaking)
```

Quickshell (QML):

```qml
import Quickshell.Io

Socket {
    id: voice
    path: Quickshell.env("XDG_RUNTIME_DIR") + "/kittycord-voice.sock"
    connected: true
    parser: SplitParser {
        onRead: line => {
            const msg = JSON.parse(line);
            if (msg.type === "state") console.log(msg.inCall, msg.users.length);
        }
    }
    // voice.write("toggle-mute\n"); voice.flush();
}
```

If Kittycord is not running or the setting is off, connecting fails. Clients should retry every few seconds.
