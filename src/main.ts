// Starts the window: draws what Rust says, and asks again every moment, since accounts are opened
// and closed outside of it too.
import './accounts-page.ts'
import { addAccount, giveUpOnLateOnes } from './actions.ts'
import { windowAction, type WindowAction } from './backend.ts'
import { $, find } from './dom.ts'
import './keyboard.ts'
import { openPopover } from './popover.ts'
import { checkUpdate } from './settings-page.ts'
import { onChange, refresh, setView, store, update } from './store.ts'

const POLL = 1500
const WINDOW_BUTTONS: WindowAction[] = ['minimize', 'toggleMaximize', 'close']

onChange(({ data: { system, view }, page }) => {
  document.body.classList.toggle('mac', system === 'macos')
  document.body.classList.toggle('no-sidebar', !view.sidebar)
  $('#view-tools').hidden = page !== 'accounts'
  $('#options-button').hidden = view.layout !== 'grid'
})

$('#hide-sidebar').onclick = () => setView({ sidebar: false })
$('#show-sidebar').onclick = () => setView({ sidebar: true })
$('#new-account').onclick = addAccount
for (const row of ['#settings-row', '#update-row']) $(row).onclick = () => update({ page: 'settings' })
for (const name of WINDOW_BUTTONS) $(`[data-window=${name}]`).onclick = () => windowAction(name)
$('#options-button').onclick = () => {
  const { right, bottom } = $('#options-button').getBoundingClientRect()
  openPopover('#options', '#options-button', right - 260, bottom + 6)
}
// The browser's own menu has nothing to do here.
document.addEventListener('contextmenu', (event) => event.preventDefault())

await refresh()
if (store.data?.view.check_at_start) void checkUpdate({ asked: false })
if (find('.centred')) find('.account-open')?.focus({ focusVisible: false })

let waiting = false // a slow answer must not pile up more questions
setInterval(async () => {
  if (document.hidden || waiting) return
  waiting = true
  try {
    await refresh()
    giveUpOnLateOnes()
  } finally {
    waiting = false
  }
}, POLL)
