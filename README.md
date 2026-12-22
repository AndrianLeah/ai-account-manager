# AI Account Manager

**Use several Claude, Codex or VS Code accounts on one computer, at the same time.** Work in one window, personal in another, without signing out.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="design/pictures/accounts-dark.webp">
  <img alt="The window of AI Account Manager, with six accounts as coloured cards. Three of them are running." src="design/pictures/accounts-light.webp" width="800">
</picture>

_Unofficial: not made or approved by Anthropic, OpenAI or Microsoft. It relies on how their apps work today, so an update of theirs may break it._

## Why

Claude Desktop and Codex remember one account. VS Code shares its GitHub sign-in between all its windows, and its Claude extension knows one account. To use another, you have to sign out and sign in again, every time.

With this program you sign in **once** per account. After that, one click opens the account you want.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="design/pictures/how-it-works-dark.webp">
  <img alt="You choose an account, it has a folder of its own, and the app opens with that account. Work and Personal are open at the same time." src="design/pictures/how-it-works-light.webp" width="800">
</picture>

1. Each account has **a folder of its own** on your computer.
2. When you choose an account, the program starts Claude, Codex or VS Code and tells it which folder to use.
3. The app finds that account's sign-in there, and opens in **a window of its own**.

The program never sees your password or your sign-in. Only the apps do, as always.

## Install

Download the file for your computer from the [latest release](../../releases/latest) and open it:

| System                          | File        |
| ------------------------------- | ----------- |
| Windows 10 and 11               | `.exe`      |
| macOS (Apple silicon and Intel) | `.dmg`      |
| Debian, Ubuntu                  | `.deb`      |
| Fedora, openSUSE                | `.rpm`      |
| Other Linux                     | `.AppImage` |

The installers aren't signed with a paid certificate, so the system warns you the first time. On Windows choose **More info**, then **Run anyway**. On a Mac, open **System Settings**, then **Privacy & Security**, and choose **Open Anyway**.

What it can open:

|         | Windows                  | macOS | Linux                         |
| ------- | ------------------------ | ----- | ----------------------------- |
| Claude  | from the Microsoft Store | yes   | yes (Debian and Ubuntu, beta) |
| Codex   | from the Microsoft Store | yes   | there is no desktop app       |
| VS Code | yes                      | yes   | yes (`.deb`, `.rpm` or Snap)  |

So far it has been used on Windows only. The automatic tests run on macOS and Linux too, but nobody has tried it there yet: if something is wrong, [tell me](../../issues).

## How to use it

### 1. Add an account

The accounts you already use are on the list from the start, one for each app. To add another, choose **New account**, give it a name and a face, and press **Add and open**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="design/pictures/new-account-dark.webp">
  <img alt="The New account form: a name, the app, and an avatar to choose." src="design/pictures/new-account-light.webp" width="420">
</picture>

### 2. Sign in, just once

The app opens in a new window. Sign in there with that account, the way you always do. The next time, you are already in.

The sign-in page opens in your browser, which may already be signed in to another account: check which one the page shows before you confirm.

### 3. Open the account you want

Click an account and it opens. Click another, and both stay open.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="design/pictures/both-open-dark.webp">
  <img alt="Two accounts, Work and Personal, both running." src="design/pictures/both-open-light.webp" width="640">
</picture>

A click on one that is already **Running** brings its window to the front. To rename an account, change its look or remove it, right-click it.

## VS Code accounts

Each one is a VS Code of its own: its own **GitHub sign-in**, its own **account in the Claude extension**, its own history. Opening one never signs another out.

- **It starts like the VS Code you have.** Your settings, keyboard shortcuts, snippets and rules for Claude (`~/.claude/CLAUDE.md`) are copied once, when you add the account. From then on they are separate.
- **Extensions are shared.** Install one, and every account has it.
- **Always open it from here.** VS Code's own icon opens the VS Code you had before.
- **`git push` is separate.** Git may keep using the GitHub account saved on the computer, whichever VS Code you are in.

## Make it yours

Choose one of 40 characters, 16 abstract pictures or the account's initials, on any colour you like.

<img alt="The 56 avatars, each on its own colour" src="design/avatars/avatars.webp" width="480">

Show the accounts as cards, in three sizes, or as a list. Light or dark follows your computer.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="design/pictures/list-dark.webp">
  <img alt="The same accounts as a list." src="design/pictures/list-light.webp" width="640">
</picture>

## Updates

When there is a newer version, **Settings** shows an **Update** button. Nothing is downloaded until you press it. Then the installer opens, and you confirm each step. On Linux, the download page opens instead.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="design/pictures/update-dark.webp">
  <img alt="The card in Settings says that a newer version is available, with the Update button." src="design/pictures/update-light.webp" width="560">
</picture>

## Security

In short: your sign-ins stay where the apps keep them, nothing about you is sent anywhere, and what you remove goes to the bin.

What it can't do: protect accounts from a program that already runs as you on the same computer. That program could read the apps' folders directly.

<details>
<summary>All the details</summary>

- **Sign-ins are never read.** They stay where the apps write them. This program only knows names and folders, in `~/.ai-account-manager/accounts.json`.
- **It connects only to GitHub, for its own updates.** It asks for the number of the latest release, and sends nothing about you. You can turn the automatic check off.
- **An update is your choice.** It is downloaded only when you press **Update** in Settings, compared with the fingerprint GitHub published, and handed to its installer, which asks you to confirm each step. On Linux, Settings opens the download page instead.
- **The window can't go online.** It shows only the program's own files, and can call only the program's own commands: no files, no shell, no network.
- **Accounts stay apart.** Started from a terminal inside one of the apps, it doesn't pass on what they tell their own tools, such as whose session it is.
- **Only an account's own folder is ever deleted,** to the bin, whatever the list says.
- **New Codex accounts** are told to keep their sign-in in the system's credential store when there is one, not in a text file.
- **New VS Code accounts** get a copy of your settings, shortcuts, snippets and `CLAUDE.md`, and of nothing else: not of the files where VS Code and Claude keep sign-ins, nor of `mcp.json`. A key that you wrote in your settings yourself is copied with them. Settings that choose a Claude account aren't copied.

</details>

## When something goes wrong

- **An account's folder was deleted:** the account says _Folder missing_. Open it to sign in again, or remove it.
- **The list of accounts is damaged or gone:** the previous copy is restored. Without one, the accounts are found again from their folders. A damaged file is kept beside the new one.
- **You removed an account by mistake:** its folder is in the bin.
- **Claude or Codex isn't found on Windows though it is installed:** turn it on in Settings, Apps, Advanced app settings, App execution aliases.

## Good to know

- Claude Code's own folder (`~/.claude`) is shared by every Claude Desktop account: rules, settings and memory are the same. Each VS Code account has a folder of its own.
- Links that open Claude or Codex, sign-in ones included, may open in the wrong account's window. If a sign-in does, use the code sent by email instead. `vscode://` links open the VS Code you had before.
- GitHub keeps [ten sign-ins](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/token-expiration-and-revocation) per person and app, on all your computers together. If you use the same GitHub account in more copies of VS Code than that, it ends one of the others.
- **Why not Antigravity?** It keeps its Google sign-in under one fixed name for the whole computer, so two accounts would overwrite each other. The ways around it make it store the sign-in in a plain text file, which isn't safe.

## For developers

You need [Rust](https://rustup.rs), [Node.js](https://nodejs.org) 22.18 or newer and [Tauri's system libraries](https://tauri.app/start/prerequisites/).

```sh
npm ci
npm run dev      # run it
npm run build    # make the installer for this system
npm run check    # everything that has to pass
```

`AI_ACCOUNT_MANAGER_FOLDER` points it to another folder, to try things without touching your accounts.

How the code is organised, its design system and its tests are in [AGENTS.md](AGENTS.md).
