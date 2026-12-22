// What the window knows: Rust's last answer, and where the user is. Everything on screen is drawn
// from here, again, whenever it changes.
import { backend } from './backend.js'
import { showNotice, toast } from './messages.js'

export const store = {
  /** Rust's last answer: accounts, apps, avatars, colours, view… */
  data: null,
  page: 'accounts',
  /** An app's id, or `all`. */
  filter: 'all',
  /** Accounts asked to open and not running yet: id → when to stop waiting. */
  opening: new Map(),
}

export const accountById = (id) => store.data.accounts.find((a) => a.id === id)
export const appById = (id) => store.data.apps.find((a) => a.id === id)

const listeners = []
export const onChange = (listener) => listeners.push(listener)

let drawn = ''
/** Changes where the user is, or just draws again. Nothing is drawn when nothing is different. */
export function update(change = {}) {
  Object.assign(store, change)
  if (!store.data) return
  const { data, page, filter, opening } = store
  const now = JSON.stringify([data, page, filter, [...opening.keys()]])
  if (now === drawn) return
  drawn = now
  for (const listener of listeners) listener(store)
}

let latest = null
/** Asks Rust how things are. An answer that a newer question has overtaken is left out. */
export function refresh() {
  const question = (async () => {
    let answer
    try {
      answer = await backend.state()
    } catch (error) {
      return toast(String(error))
    }
    const { notice, ...data } = answer
    if (notice) showNotice(notice)
    if (question !== latest) return latest
    update({ data })
  })()
  latest = question
  return question
}

/** Shows the change at once and saves it. If it can't be saved, it goes back. */
export async function setView(change) {
  const view = { ...store.data.view, ...change }
  latest = null
  update({ data: { ...store.data, view } })
  try {
    await backend.setView(view)
  } catch (error) {
    toast(String(error))
  }
  return refresh()
}
