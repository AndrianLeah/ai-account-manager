// The only place that reaches outside the page: the commands Rust accepts, and the window's buttons.
const { core, window: windows } = window.__TAURI__

export const backend = {
  state: () => core.invoke('state'),
  open: (id) => core.invoke('open', { id }),
  add: ({ name, app, normal, look }) => core.invoke('add', { name, app, normal, look }),
  edit: ({ id, name, look }) => core.invoke('edit', { id, name, look }),
  remove: (id) => core.invoke('remove', { id }),
  setView: (view) => core.invoke('set_view', { view }),
  checkUpdate: () => core.invoke('check_update'),
  showUpdate: () => core.invoke('show_update'),
  installUpdate: () => core.invoke('install_update'),
}

/** minimize, toggleMaximize or close */
export const windowAction = (name) => windows.getCurrentWindow()[name]()
