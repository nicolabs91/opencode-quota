# OpenCode Quota 0.1.0

See how much of your OpenAI and Claude subscription is left without typing a command.
The 22 px strip stays at the bottom right. Click either provider to open a 244 × 244
panel with reset times in your time zone, a countdown and an icon-only refresh button.

## Quick Install (Windows)

Tested with **OpenCode Desktop 2.6.1** on Windows. Open **PowerShell** as your
usual Windows user, paste this command and press **Enter**:

```powershell
& "$env:LOCALAPPDATA\Programs\ai.opencode.desktop\opencode-cli.exe" plugin add "github:nicolabs91/opencode-quota#v0.1.0"
```

Open **OpenCode Desktop**. Look for **OpenAI** and **Claude** in the bottom-right
corner. Click either name to see your remaining quota and reset times.

- **OpenAI:** Sign in with your ChatGPT account in OpenCode.
- **Claude:** Sign in with Claude Code on the same PC.
- **Remote server:** Install the plugin on that server too. The active server
  supplies the quota readings.

<details>
<summary>PowerShell can't find opencode-cli.exe?</summary>

The command above uses the default Windows installation folder. If `opencode`
is already on your PATH, use this shorter command instead:

```powershell
opencode plugin add "github:nicolabs91/opencode-quota#v0.1.0"
```

Otherwise, use the [manual setup](#manual-setup) below.
</details>

<details>
<summary>Update or uninstall on Windows</summary>

To uninstall, run:

```powershell
& "$env:LOCALAPPDATA\Programs\ai.opencode.desktop\opencode-cli.exe" plugin remove "github:nicolabs91/opencode-quota#v0.1.0"
```

To switch releases, remove the installed version first, then run Quick Install
with the tag from the [latest release](https://github.com/nicolabs91/opencode-quota/releases/latest).
Use the tag you originally installed in the removal command.
</details>

## Preview

![Light theme with sample data](docs/panel-light.png)
![Dark theme with sample data](docs/panel-dark.png)

The screenshots show sample data in OpenCode Web. Desktop uses native OpenCode theme
tokens. Web uses the colors exposed by the page and follows its light/dark setting.

## Manual setup

If you used Quick Install, skip this section. Otherwise, add the GitHub release
to `plugins` in `%USERPROFILE%\.config\opencode\opencode.json`, keeping your
other entries. Only one installation of OpenCode Quota is needed.

```json
{
  "plugins": ["github:nicolabs91/opencode-quota#v0.1.0"]
}
```

For Desktop, install on the app's own server. When connecting to another server,
install there too: the active server supplies the numbers. The terminal extension
adds a short readout to the home and prompt footers. Web needs the adapter below.

Alternatively, clone the repository, check out a release and use the absolute path
to its directory in `plugins`. No build step is required.

## Reading the panel

- **5h / 7d** show remaining percentages. The numbers come from the provider.
  `~` marks stale values; `—` means unknown. Manual refresh respects a 10-second
  minimum interval and provider rate limits. Normal checks are cached for five minutes.
- **Chart** shows the last observed percentage in each of seven rolling 24-hour
  periods, oldest first. Dim marks indicate missing days. Forecasts linearly
  extrapolate the last 24 hours within the current reset window. They require at
  least four readings spanning 30 minutes and two percentage points of consumption.
  An estimate appears only if exhaustion is projected before the reset.
- **Settings** cycles through automatic, Dutch and English, three color palettes,
  low-quota alerts and visible providers. These settings are shared on the server.
  At least one subscription stays visible. Alerts appear on crossing 20%, 10% or
  5% in an open client. The plugin never selects or recommends a model.
- **Local Qwen** is optional. Its status checks the local model list without
  generating text. It does not measure GPU load or prove a model is loaded.

## Authentication and privacy

OpenAI uses OpenCode's active OAuth connection and its token resolver. Claude
uses the local Claude CLI OAuth file (`~/.claude/.credentials.json` or
`CLAUDE_CONFIG_DIR`). API billing keys and OS keychain-only Claude installs
are not supported. Provider usage endpoints can change. If access is revoked,
sign back in through the provider's CLI.

Optional `~/.config/opencode-quota-v2/local.json` on the server:

```json
{ "claudeStatus": true, "qwen": true }
```

`claudeStatus` allows the official CLI at `~/.local/bin/claude` (or `claude.exe`)
to run `--safe-mode --init-only --no-session-persistence -p` near expiry.
This starts no conversation. `qwen` checks `http://127.0.0.1:18082/v1/models`
using the local key file `~/.secrets/qwen_local`. Leave both disabled unless
these local services are yours.

Provider tokens stay on the server. `~/.config/opencode-quota-v2/usage.json`
contains preferences and quota samples grouped by hashed account identifiers.
History is collected while clients poll. Authenticated users of the same OpenCode
server can see the active account's usage and change the shared preferences.

## Optional web adapter

For a local checkout, run `python3 web/serve.py` as an unprivileged user.
It serves only the boot module from `127.0.0.1:4096` with the quota UI appended.
Route **only** `/boot.js` to `127.0.0.1:4197` on the same HTTPS host.
For example, with an existing Tailscale Serve route for OpenCode:

```bash
tailscale serve --bg --set-path=/boot.js http://127.0.0.1:4197
```

The adapter relies on internal web APIs and must be trusted like the web app.
Check compatibility after OpenCode upgrades. Remove its route before stopping it:

```bash
tailscale serve --https=443 --set-path=/boot.js off
```

## Updates and tests

Pinned GitHub installs stay on the specified release. For optional automatic
updates of a dedicated clone, verify `docs/allowed_signers` independently, copy
it to `~/.config/opencode-quota-v2/allowed_signers`, and schedule `python3 update.py`
as the owner during idle periods. It checks SSH-signed stable 0.x release tags,
requires a clean fast-forward and records `refs/quota/previous` before updating.
Review changes to the adapter separately; restart its Python service when needed.

Release key fingerprint: `SHA256:7kyvsFKkorrKWPBEa4zLH869T0i1QWwp7xdx7Bel8OI`.

```bash
node --test test/*.cjs test/*.mjs
```
