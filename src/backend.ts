// The only place that reaches outside the page: the commands Rust accepts, and the window's buttons.
import type { Commands, View } from './rust.ts'

type Taken<Command extends keyof Commands> = Parameters<Commands[Command]>
export type NewAccount = Taken<'add'>[0]
export type ChangedAccount = Taken<'edit'>[0]
export type WindowAction = 'minimize' | 'toggleMaximize' | 'close'

declare global {
  interface Window {
    __TAURI__: {
      core: {
        invoke: <C extends keyof Commands>(command: C, ...taken: Taken<C>) => Promise<ReturnType<Commands[C]>>
      }
      window: { getCurrentWindow: () => Record<WindowAction, () => Promise<void>> }
    }
  }
}
const { core, window: windows } = window.__TAURI__

export const backend = {
  state: () => core.invoke('state'),
  open: (id: string) => core.invoke('open', { id }),
  add: (account: NewAccount) => core.invoke('add', account),
  edit: (account: ChangedAccount) => core.invoke('edit', account),
  remove: (id: string) => core.invoke('remove', { id }),
  setView: (view: View) => core.invoke('set_view', { view }),
  checkUpdate: () => core.invoke('check_update'),
  showUpdate: () => core.invoke('show_update'),
  installUpdate: () => core.invoke('install_update'),
}

export const windowAction = (name: WindowAction) => windows.getCurrentWindow()[name]()
