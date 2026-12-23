# Working on AI Account Manager

It opens Claude Desktop, Codex and VS Code with the account the user chooses. Every account has a folder of its own, where the app itself keeps the sign-in.

## What must stay true

- Sign-ins are never read, copied or saved. The list holds names, folders and looks.
- The only connections are the ones in `src-tauri/src/update.rs`, to GitHub: the update check, and the installer of a newer version once the user chooses **Update**. Every address is made there. An installer is opened only if its SHA-256 is the one GitHub published, and never silently: it asks the user for each step.
- The window reaches nothing by itself. A new command goes in `commands.rs`, `build.rs`, `capabilities/default.json` and `src/rust.ts`; tests compare the four.
- A folder is deleted only through `may_discard` and only to the bin. A path from the list is never trusted.
- An app is started only through `app/launch.rs`, which leaves out what one of the apps told this program.
- An app counts as running while it holds the lock in the folder this program looks at, so it has to be started in the way that makes it use that folder. Codex on Windows names its normal folder after the program that starts it: the normal one is opened by its id, as from the Start menu, and never through its alias, which would open a second Codex that is never seen running.
- One odd value in the list costs only itself. What a newer version wrote there is kept, or starts again, and never makes the list count as damaged.
- Every VS Code account has its own `--user-data-dir`, `--shared-data-dir` and `CLAUDE_CONFIG_DIR`. Copies that share the second delete each other's GitHub sign-in, and copies that share the third show each other's Claude account.
- A new account starts only with the copies that `app/vscode.rs` names, never with a file where an app keeps sign-ins.
- An app that is installed isn't an app that has been used. The list and the form offer a normal sign-in only for the ones in `App::used`.
- Never try things on real accounts: use `AI_ACCOUNT_MANAGER_FOLDER`, or the tests.

## Where things are

| Folder                    | What it holds                                                                          |
| ------------------------- | -------------------------------------------------------------------------------------- |
| `src-tauri/src/accounts/` | the list of accounts: `file.rs` reads, saves and repairs it, `look.rs` the looks       |
| `src-tauri/src/app/`      | the apps: where they keep an account, and how to start them with it                    |
| `src-tauri/src/system/`   | what Windows, macOS and Linux do differently, behind the same names                    |
| `src-tauri/src/`          | `commands.rs` what the window can ask, `window.rs` the window, `update.rs`             |
| `src/`                    | the window in TypeScript, one thing per file. Only `backend.ts` talks to Rust          |
| `ui/`                     | what the program carries: the page, the pictures, and `js/`, which is made from `src/` |
| `ui/styles/`              | `tokens.css` is made; `components.css` is shared; the rest is one file per part        |
| `design/`                 | the design system, its mockup, the avatars and the icon                                |

Logic that needs no screen (`colour.ts`, `look.ts`, `navigation.ts`) stays free of it, so that it can be tested alone.

`tsc` makes `ui/js/` by only taking the types away; building, running and testing the window do that first. It isn't in the repository, so never change it by hand. `src/rust.ts` has the types of all that Rust and the window say to each other. Give a thing its real type instead of going around the checks with `any`, `!` or `as`.

Scripts, tests and design tokens are TypeScript too, and Node runs them as they are. JavaScript is left only in `eslint.config.js` and in `design/avatars/avatars.js`, which VectorCraft runs.

## Adding an app

1. Look first, with a throwaway folder: which option or variable gives the app a folder of its own, which file it holds there while it runs, and which folder it uses when it is opened the normal way.
2. Add it to `App` in `app/mod.rs`. The compiler then names every place that has to know it, one system at a time. What is particular to it goes in a file of its own, as in `app/codex.rs` and `app/vscode.rs`.
3. Add it to `AppId` in `src/rust.ts`, and its icon to `ui/index.html` as `<symbol id="…">`, with the app's id. The tests fail until both are there.
4. Add it to `tests/window/run.ts`, with the stand-in in its place.

## Design system

`design/tokens.ts` holds every colour, distance, radius, type size, shadow and duration. After a change, `npm run design` makes from it:

- `design/tokens.json`, in the standard format for design tokens ([DTCG 2025.10](https://www.designtokens.org/tr/2025.10/format/)), which FigCraft imports into the mockup `design/ai-account-manager.figcraft`;
- `ui/styles/tokens.css`;
- `ui/colours.json`, which Rust reads too.

The rules, which `tests/unit/design.test.ts` checks:

- Styles use tokens, never a value of their own. Only the size of one single thing, such as a card, may be written where it is used.
- A look that is needed twice is a component in `components.css`. A screen places components and never restyles them.
- A control that is in more than one place is made once, in `src/controls.ts`.
- Change the mockup and the window together, and compare them at the same size. After a change to the tokens, import `design/tokens.json` into the mockup too (`variable.import`).
- The mockup has every screen and every state, dark and light, on the pages Foundations, Components, Screens and States. All of it is made from its components, so change the component and not the copy.
- The hermit crab is always the full engraving. The simpler drawings are only for very small sizes, such as 20 px in the bar.
- Every system has its own font, and some are wider: what has to be read is never cut off. If a line is too short for everything, leave out the less important part.
- The coral of the icon is only for what is about the program itself (`.ours`): the card for the first account and the one about the program in Settings.

`npm run pictures` takes the README's pictures again, from the real window with accounts that don't exist. Run it after a change that shows in them.

`node design/avatars/build.ts` draws the avatars again with VectorCraft, and `node design/icon/build.ts` the icon, whose drawing is `design/icon/icon.vectorcraft`, with its copies for the window in `ui/icon`. The results are in the repository, so building the program doesn't need them. Never change a file in `src-tauri/icons` or `ui/icon` by hand.

`design/social-preview.pcraft` (PhotoCraft) is the picture that links to the repository show. Export it as `design/social-preview.png`, which Git ignores, and upload that in Settings, General, Social preview.

The drawings themselves (`.figcraft`, `.vectorcraft`, `.pcraft`) are in Git LFS: run `git lfs install` once to get them.

## Tests

`npm run check` runs all of these but the last. Everything has to pass before a commit.

| Command               | What it checks                                                                                         |
| --------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm run lint`        | the types, and ESLint: also that text never becomes markup, and that only `backend.ts` leaves the page |
| `npm run format`      | puts the format right (Prettier, rustfmt)                                                              |
| `npm test`            | the logic without a screen, the design system's rules, and that `src/rust.ts` says what Rust does      |
| `npm run test:ui`     | the window in a browser, with a stand-in for Rust that answers from `tests/ui/state.json`              |
| `npm run test:rust`   | Clippy and the Rust tests, one of which keeps `state.json` the same as what Rust really says           |
| `npm run test:window` | the program that was built, on Windows, with stand-ins for the apps                                    |

When Rust tells the window something new, `UPDATE_FIXTURE=1 cargo test` updates `state.json`. The tests read the project's files through `tests/files.ts`.

A bug is fixed together with the test that would have caught it.

## Releasing

1. Write the version in `src-tauri/Cargo.toml` and what is new in `CHANGELOG.md`.
2. Run the **Release** workflow by hand (`gh workflow run release.yml`). It is a rehearsal: it builds every installer and publishes nothing.
3. When all of it has passed, push the version's tag, such as `v0.1.0`. The same workflow then publishes the release, and every program out there hears about it.

## Words

British English, short and plain, in the window as in the code. Comments say why, not what.
