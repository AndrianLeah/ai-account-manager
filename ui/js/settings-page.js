// The settings page, and the updates it holds.
import { backend } from './backend.js'
import { $ } from './dom.js'
import { tell } from './messages.js'
import { onChange } from './store.js'

/** The newer version there is, if one was found, and whether it can be installed from here. */
let newer = null

const say = (text) => ($('#update-text').textContent = text)

/** At startup nobody asked: being offline is not worth a message. */
export async function checkUpdate({ asked }) {
  const button = $('#update-button')
  if (asked) {
    button.disabled = true
    say('Checking…')
  }
  try {
    const answer = await backend.checkUpdate()
    newer = answer.result === 'newer' ? answer : null
    if (newer) say(`A newer one, ${newer.version}, is available.`)
    else if (asked) say('You have the latest version.')
  } catch (error) {
    if (asked) say(String(error))
  }
  button.textContent = !newer ? 'Check for updates' : newer.installs ? 'Update' : 'Open download page'
  button.disabled = false
  $('#update-row').hidden = !newer
}

/** Only a click gets here. The installer asks for the rest itself, and the program closes for it. */
async function install() {
  const button = $('#update-button')
  button.disabled = true
  say(`Downloading ${newer.version}. Its installer then replaces this window.`)
  try {
    await backend.installUpdate()
  } catch (error) {
    say(String(error))
    button.disabled = false
  }
}

$('#update-button').onclick = () => {
  if (!newer) checkUpdate({ asked: true })
  else if (newer.installs) install()
  else backend.showUpdate().catch((error) => tell("That didn't work", String(error)))
}

onChange(({ data, page }) => {
  $('#settings-page').hidden = page !== 'settings'
  $('#settings-row').setAttribute('aria-current', page === 'settings')
  $('#version').textContent = `Version ${data.version}.`
})
