// The settings page, and the update check it holds.
import { backend } from './backend.js'
import { $ } from './dom.js'
import { tell } from './messages.js'
import { onChange } from './store.js'

/** The newer version there is, if one was found. */
let newer = null

function say(text, tone = '') {
  $('#update-text').textContent = text
  $('#update-text').className = tone
}

/** At startup nobody asked: being offline is not worth a message. */
export async function checkUpdate({ asked }) {
  const button = $('#update-button')
  if (asked) {
    button.disabled = true
    say('Checking…')
  }
  try {
    const { result, version } = await backend.checkUpdate()
    newer = result === 'newer' ? version : null
    if (newer) say(`Version ${newer} is available.`, 'good')
    else if (asked) say('You have the latest version.', 'good')
  } catch (error) {
    if (asked) say(String(error), 'problem')
  }
  button.textContent = newer ? 'Open download page' : 'Check for updates'
  button.disabled = false
  $('#update-row').hidden = !newer
}

$('#update-button').onclick = () => {
  if (newer) backend.showUpdate().catch((error) => tell("That didn't work", String(error)))
  else checkUpdate({ asked: true })
}

onChange(({ data, page }) => {
  $('#settings-page').hidden = page !== 'settings'
  $('#settings-row').setAttribute('aria-current', page === 'settings')
  $('#version').textContent = `Version ${data.version}`
})
