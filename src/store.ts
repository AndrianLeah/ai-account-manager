// What the window knows: Rust's last answer, and where the user is. Everything on screen is drawn
// from here, again, whenever it changes.
import { backend } from './backend.ts'
import { showNotice, toast } from './messages.ts'
import type { AppId, Everything, View } from './rust.ts'

/** Rust's answer, without the notice: that one is shown once and not kept. */
export type Data = Omit<Everything, 'notice'>
export type Filter = AppId | 'all'

interface Store {
  /** Null until the first answer. */
  data: Data | null
  page: 'accounts' | 'settings'
  filter: Filter
  /** Accounts asked to open and not running yet: id → when to stop waiting. */
  opening: Map<string, number>
}

export const store: Store = { data: null, page: 'accounts', filter: 'all', opening: new Map() }

export const accountById = (id: string) => store.data?.accounts.find((a) => a.id === id)
export const appName = (id: AppId) => store.data?.apps.find((a) => a.id === id)?.name ?? id

type Listener = (store: Store & { data: Data }) => void
const listeners: Listener[] = []
/** Nothing is heard before Rust's first answer. */
export const onChange = (listener: Listener) => listeners.push(listener)

let drawn = ''
/** Changes where the user is, or just draws again. Nothing is drawn when nothing is different. */
export function update(change: Partial<Store> = {}) {
  Object.assign(store, change)
  const { data, page, filter, opening } = store
  if (!data) return
  const now = JSON.stringify([data, page, filter, [...opening.keys()]])
  if (now === drawn) return
  drawn = now
  for (const listener of listeners) listener({ ...store, data })
}

let latest: Promise<void> | null = null
/** Asks Rust how things are. An answer that a newer question has overtaken is left out. */
export function refresh(): Promise<void> {
  const question: Promise<void> = hear(() => question === latest)
  latest = question
  return question
}
async function hear(isLatest: () => boolean): Promise<void> {
  let answer
  try {
    answer = await backend.state()
  } catch (error) {
    toast(String(error))
    return
  }
  const { notice, ...data } = answer
  if (notice) showNotice(notice)
  if (!isLatest()) return latest ?? undefined
  update({ data })
}

/** Shows the change at once and saves it. If it can't be saved, it goes back. */
export async function setView(change: Partial<View>) {
  if (!store.data) return
  const view = { ...store.data.view, ...change }
  latest = null
  update({ data: { ...store.data, view } })
  try {
    await backend.setView(view)
  } catch (error) {
    toast(String(error))
  }
  await refresh()
}
