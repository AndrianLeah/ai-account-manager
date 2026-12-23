// The form of an account: its name, its app when it is new, and how it looks.
import type { ChangedAccount, NewAccount } from './backend.ts'
import { segments } from './controls.ts'
import { $, $$, $as } from './dom.ts'
import { lookChoice } from './look-form.ts'
import type { Account, App, AppId, Look } from './rust.ts'
import type { Data } from './store.ts'

/** What an account of its own means, where it isn't plain. */
const ABOUT: Partial<Record<AppId, string>> = {
  vscode:
    'You sign in to Claude and GitHub once, only for this account. It starts with a copy of your settings, and shares your extensions.',
}

/** Which app the account is for, and whether it is the sign-in that app already has. */
function appChoice(root: HTMLElement, apps: App[], start: App) {
  const [field, normal] = [$('[data-part=app]', root), $('[data-part=normal]', root)]
  const box = $as(HTMLInputElement, 'input', normal)
  const about = $('[data-part=about-app]', field)
  let app = start
  const choice = segments('App', apps, choose)
  function choose(id: AppId) {
    app = apps.find((a) => a.id === id) ?? app
    choice.set(id)
    normal.hidden = !app.normal_free
    box.checked = false
    $('.field-name', normal).textContent = `Use the sign-in ${app.name} already has`
    tellAbout()
  }
  function tellAbout() {
    about.textContent = box.checked ? '' : (ABOUT[app.id] ?? '')
    choice.node.hidden = apps.length < 2
    field.hidden = apps.length < 2 && !about.textContent
  }
  box.onchange = tellAbout
  about.before(choice.node)
  choose(app.id)
  return () => ({ app: app.id, normal: !normal.hidden && box.checked })
}

/** What a dialog asks for, where it starts, and what was chosen in it by the time it is sent. */
interface Form<Values> {
  body: HTMLElement
  focus: HTMLElement
  values: () => Values
}

function accountForm(offer: Data, name: string, look: Look): Form<Omit<ChangedAccount, 'id'>> {
  const root = $('.account-form', document.importNode($as(HTMLTemplateElement, '#account-form').content, true))
  const input = $as(HTMLInputElement, '[name=name]', root)
  input.maxLength = offer.max_name
  input.value = name
  const chosen = lookChoice(root, offer, look, () => input.value)
  input.oninput = chosen.draw
  // Its chosen tile can only be brought into view once it is on the screen.
  requestAnimationFrame(() => {
    input.select()
    chosen.showChosen()
  })
  return { body: root, focus: input, values: () => ({ name: input.value, look: chosen.look() }) }
}

/** The form of a new account, for one of these apps, from the app `start`. */
export function newForm(offer: Data, apps: App[], start: App): Form<NewAccount> {
  const form = accountForm(offer, '', offer.free_look)
  const chosen = appChoice(form.body, apps, start)
  return { ...form, values: () => ({ ...form.values(), ...chosen() }) }
}

/** The form of an account there is already: its app stays what it is. */
export function editForm(offer: Data, { name, avatar, colour }: Account) {
  const form = accountForm(offer, name, { avatar, colour })
  for (const part of $$('[data-part=app], [data-part=normal]', form.body)) part.hidden = true
  return form
}
