# Account Launcher

Opens Claude Desktop and Codex with the account you choose, several at the same time: work in one window, personal in another.

Each account gets a folder of its own, where the app keeps that account's sign-in and settings. You sign in once per account.

Each one also gets a face: a character, an abstract picture or its initials, on any colour you like.

![The 56 avatars](avatars/avatars.webp)

*Unofficial: not made or approved by Anthropic or OpenAI. It relies on how their apps work today, so an update of theirs may break it.*

## Install

Download the installer for your system from the latest release:

| System | File |
|---|---|
| Windows 10 and 11 | `.exe` |
| macOS (Apple silicon and Intel) | `.dmg` |
| Debian, Ubuntu | `.deb` |
| Fedora, openSUSE | `.rpm` |
| Other Linux | `.AppImage` |

The installers aren't signed with a paid certificate, so the system warns you the first time. On Windows choose **More info**, then **Run anyway**. On a Mac, open **System Settings**, then **Privacy & Security**, and choose **Open Anyway**.

| | Windows | macOS | Linux |
|---|---|---|---|
| Claude | from the Microsoft Store | yes | yes (Debian and Ubuntu, beta) |
| Codex | from the Microsoft Store | yes | there is no desktop app |

## Security

- **Sign-ins are never read.** They stay where Claude and Codex write them. The launcher only knows names and folders, in `~/.account-launcher/accounts.json`.
- **One connection.** The launcher asks GitHub for the number of its latest release, and sends nothing about you. You can turn the automatic check off. It never downloads or installs anything.
- **The window can't go online.** It shows only the launcher's own files, and can call only the launcher's own commands: no files, no shell, no network.
- **New Codex accounts** are told to keep their sign-in in the system's credential store when there is one, not in a text file.

What it can't do: protect accounts from a program that already runs as you on the same computer. That program could read the folders of Claude and Codex directly, launcher or not.

## When something goes wrong

- **An account's folder was deleted:** the account says *Folder missing*. Open it to sign in again, or remove it.
- **The list of accounts is damaged or gone:** the previous copy is restored. Without one, the accounts are found again from their folders. A damaged file is kept beside the new one.
- **You removed an account by mistake:** its folder is in the bin.
- **An app isn't found on Windows though it is installed:** turn it on in Settings, Apps, Advanced app settings, App execution aliases.

## Good to know

- Claude Code's own folder (`~/.claude`) is shared by every Claude account: rules, settings and memory are the same.
- Links that open Claude or Codex, sign-in ones included, may open in the wrong account's window. If a sign-in does, use the code sent by email instead.

## Build

You need [Rust](https://rustup.rs), Node.js and [Tauri's system libraries](https://tauri.app/start/prerequisites/).

```sh
npm ci
npm run dev                      # run it
npm run build                    # make the installer for this system
cargo test --manifest-path src-tauri/Cargo.toml
```

`node avatars/build.mjs` draws the avatars again from `avatars/avatars.js`. It needs VectorCraft; the result is in the repository, so building the launcher doesn't.

`ACCOUNT_LAUNCHER_FOLDER` points the launcher to another folder, to try things without touching your accounts.
