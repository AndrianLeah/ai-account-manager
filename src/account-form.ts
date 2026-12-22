// The form of an account: its name, its app when it is new, and how it looks.
import { art, paint } from './art.ts'
import type { ChangedAccount, NewAccount } from './backend.ts'
import { colourPicker } from './colour-picker.ts'
import { segments } from './controls.ts'
import { $, $$, $as, find, makeButton, showNearest, touched } from './dom.ts'
import { INITIALS, LookChoice, type AvatarKind } from './look.ts'
import { ARROWS } from './navigation.ts'
import type { Account, App, AppId, Look } from './rust.ts'
import type { Data } from './store.ts'

const KINDS: { id: AvatarKind; name: string }[] = [
  { id: 'character', name: 'Characters' },
  { id: 'abstract', name: 'Abstract' },
  { id: INITIALS, name: 'Initials' },
]
const RADIO = '[role=radio]'
const CHOSEN = '[aria-checked="true"]'
/** What an account of its own means, where it isn't plain. */
const ABOUT: Partial<Record<AppId, string>> = {
  vscode:
    'You sign in to Claude and GitHub once, only for this account. It starts with a copy of your settings, and shares your extensions.',
}

/** One of a group where one is chosen. `choice` is what it chooses. */
const radio = (name: string, choice: string, ...content: Node[]) =>
  makeButton({ role: 'radio', title: name, 'aria-label': name, data: { choice } }, ...content)
const choiceOf = (button: HTMLElement) => button.dataset.choice ?? ''

/** Marks the chosen one. Tab reaches it, or the first when none is; the arrows reach the others. */
function mark(group: HTMLElement, chosen: string | null) {
  const buttons = $$(RADIO, group)
  for (const button of buttons) button.setAttribute('aria-checked', String(button.dataset.choice === chosen))
  const reached = find(CHOSEN, group) ?? buttons[0]
  for (const button of buttons) button.tabIndex = button === reached ? 0 : -1
}

/** Choosing with a click or with the arrows. */
function choosing(group: HTMLElement, choose: (choice: string) => void) {
  group.addEventListener('click', (event) => {
    const button = touched(event, RADIO)
    if (button) choose(choiceOf(button))
  })
  group.addEventListener('keydown', (event) => {
    const [way, from] = [ARROWS[event.key], touched(event, RADIO)]
    if (!way || !from) return
    event.preventDefault()
    const buttons = $$(RADIO, group)
    const inLine = buttons.filter((b) => b.offsetTop === buttons[0]?.offsetTop).length
    const next = buttons[buttons.indexOf(from) + way[0] + way[1] * inLine]
    if (!next) return
    choose(choiceOf(next))
    const chosen = find(CHOSEN, group)
    chosen?.focus()
    showNearest(chosen)
  })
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
    normal.hidden = app.normal_listed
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

/** How the account looks. `name` gives the letters of the initials. */
function lookChoice(root: HTMLElement, offer: Data, start: Look, name: () => string) {
  const part = (selector: string) => $(selector, root)
  const [tiles, standard, recent] = [part('.avatars'), part('[data-colours=standard]'), part('[data-colours=recent]')]
  const custom = $as(HTMLInputElement, '[name=custom]', root)
  const choice = new LookChoice(offer, start)
  const kinds = segments('Kind of avatar', KINDS, (kind) => {
    choice.chooseKind(kind)
    draw()
    showNearest(find(CHOSEN, tiles))
  })
  part('[data-part=avatar] .field-name').after(kinds.node)

  const picker = colourPicker(part('.colour-picker'), part('.own-colour'), {
    current: () => choice.colour,
    change: (colour) => {
      choice.colour = colour
      draw()
    },
    closed: () => {
      choice.keepColour()
      draw()
    },
  })

  const swatch = (name: string, colour: string) => paint(radio(name, colour), colour)
  standard.append(...offer.colours.map((c) => swatch(c.name, c.value)))
  let kindShown: AvatarKind | null = null

  function draw() {
    const { kind, isInitials, customised, asksColour, colour, avatar } = choice
    part('.preview').replaceChildren(paint(art(avatar, name()), colour))
    kinds.set(kind)
    tiles.hidden = isInitials
    part('[data-part=custom]').hidden = isInitials
    part('[data-part=colour-name]').hidden = !isInitials
    part('.colour-choice').hidden = !asksColour
    custom.checked = customised
    if (kind !== kindShown && !isInitials) {
      const ofKind = offer.avatars.filter((a) => a.kind === kind)
      tiles.replaceChildren(...ofKind.map(({ id }) => radio(id.charAt(0).toUpperCase() + id.slice(1), id, art(id))))
      kindShown = kind
    }
    for (const tile of $$(RADIO, tiles)) paint($('.art', tile), choice.colourBehind(choiceOf(tile)))
    recent.replaceChildren(...choice.recent.map((c) => swatch(c, c)))
    part('.own-colours .caption').hidden = !choice.recent.length
    mark(tiles, avatar)
    for (const group of [standard, recent]) mark(group, picker.isOpen ? null : colour)
  }

  choosing(tiles, (id) => {
    choice.chooseAvatar(id)
    draw()
  })
  for (const group of [standard, recent]) {
    choosing(group, (colour) => {
      picker.close()
      choice.colour = colour
      draw()
      find(CHOSEN, group)?.focus()
    })
  }
  custom.onchange = () => {
    picker.close()
    choice.customise(custom.checked)
    draw()
    if (custom.checked) showNearest(part('.colour-choice'))
  }
  // A click elsewhere, or Escape, closes the panel before anything else.
  root.addEventListener('click', (event) => {
    if (!touched(event, '.colour-picker, .own-colour')) picker.close()
  })
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !picker.isOpen) return
    event.preventDefault()
    picker.close({ backToButton: true })
  })
  draw()
  return { draw, look: () => choice.look }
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
    showNearest(find(`.avatars ${CHOSEN}`, root))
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
