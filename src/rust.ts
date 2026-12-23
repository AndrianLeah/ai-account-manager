// What Rust and the window say to each other. `tests/unit/rust.test.ts` compares this with Rust.

export type AppId = 'claude' | 'codex' | 'vscode'
export type Status = 'running' | 'closed' | 'new' | 'missing' | 'unavailable'
export type Kind = 'character' | 'abstract'
export type Layout = 'list' | 'grid'
export type Size = 'small' | 'medium' | 'large'

export interface Look {
  /** The id of a picture, or `initials`. */
  avatar: string
  /** As `#rrggbb`. Null: the one the picture comes with. */
  colour: string | null
}

export interface Account extends Look {
  id: string
  name: string
  app: AppId
  /** Whether it is the sign-in that the app uses normally, instead of one with its own folder. */
  normal: boolean
  status: Status
}

export interface App {
  id: AppId
  name: string
  installed: boolean
  /** Whether it has a sign-in of its own that is not on the list. */
  normal_free: boolean
}

export interface Avatar {
  id: string
  kind: Kind
  colour: string
}

export interface Colour {
  name: string
  value: string
}

export interface View {
  layout: Layout
  centred: boolean
  size: Size
  sidebar: boolean
  check_at_start: boolean
}

export interface Everything {
  accounts: Account[]
  apps: App[]
  avatars: Avatar[]
  free_look: Look
  colours: Colour[]
  /** The user's own colours, the last one first. */
  recent: string[]
  max_recent: number
  max_name: number
  view: View
  version: string
  system: string
  /** How this system calls the place where deleted files go. */
  bin: string
  /** Something to tell the user, once. */
  notice: string | null
}

/** `installs`: it can be installed from here. Otherwise its page is opened. */
export interface Newer {
  result: 'newer'
  version: string
  installs: boolean
}
export type Answer = { result: 'latest' } | Newer

/** All that the window can ask for: what each command takes, and what it answers. */
export interface Commands {
  state: () => Everything
  open: (account: { id: string }) => void
  add: (account: { name: string; app: AppId; normal: boolean; look: Look }) => string
  edit: (account: { id: string; name: string; look: Look }) => void
  remove: (account: { id: string }) => void
  set_view: (change: { view: View }) => void
  check_update: () => Answer
  show_update: () => void
  install_update: () => void
}
