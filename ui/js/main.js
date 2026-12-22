// Starts the window: draws what Rust says, and asks again every moment, since accounts are opened
// and closed outside of it too.
import './accounts-page.js'
import { addAccount, giveUpOnLateOnes } from './actions.js'
import { windowAction } from './backend.js'
import { $, $$ } from './dom.js'
import './keyboard.js'
import { openPopover } from './popover.js'
import { checkUpdate } from './settings-page.js'
import { onChange, refresh, setView, store, update } from './store.js'

const POLL = 1500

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
for (const button of $$('[data-window]')) button.onclick = () => windowAction(button.dataset.window)
$('#options-button').onclick = () => {
  const { right, bottom } = $('#options-button').getBoundingClientRect()
  openPopover($('#options'), '#options-button', right - 260, bottom + 6)
}
// The browser's own menu has nothing to do here.
document.addEventListener('contextmenu', (event) => event.preventDefault())

await refresh()
if (store.data?.view.check_at_start) checkUpdate({ asked: false })
if ($('.centred')) $('.account-open')?.focus({ focusVisible: false })

let waiting = false // a slow answer must not pile up more questions
setInterval(async () => {
  if (document.hidden || waiting) return
  waiting = true
  await refresh()
  giveUpOnLateOnes()
  waiting = false
}, POLL)
