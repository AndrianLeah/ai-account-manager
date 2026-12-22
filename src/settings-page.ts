// The settings page, and the updates it holds.
import { backend } from './backend.ts'
import { $, $as } from './dom.ts'
import { tell } from './messages.ts'
import type { Newer } from './rust.ts'
import { onChange } from './store.ts'

const button = $as(HTMLButtonElement, '#update-button')
const say = (text: string) => ($('#update-text').textContent = text)

/** The newer version there is, if one was found. */
let newer: Newer | null = null

/** At startup nobody asked: being offline is not worth a message. */
export async function checkUpdate({ asked }: { asked: boolean }) {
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
async function install(version: string) {
  button.disabled = true
  say(`Downloading ${version}. Its installer then replaces this window.`)
  try {
    await backend.installUpdate()
  } catch (error) {
    say(String(error))
    button.disabled = false
  }
}

button.onclick = () => {
  if (!newer) return checkUpdate({ asked: true })
  if (newer.installs) return install(newer.version)
  return backend.showUpdate().catch((error: unknown) => tell("That didn't work", String(error)))
}

onChange(({ data, page }) => {
  $('#settings-page').hidden = page !== 'settings'
  $('#settings-row').setAttribute('aria-current', String(page === 'settings'))
  $('#version').textContent = `Version ${data.version}.`
})
