// The form of an account: its name, its app when it is new, and how it looks.
import { art, paint } from './art.js'
import { colourPicker } from './colour-picker.js'
import { segments } from './controls.js'
import { $, $$, makeButton, showNearest } from './dom.js'
import { INITIALS, LookChoice } from './look.js'

const KINDS = [
  { id: 'character', name: 'Characters' },
  { id: 'abstract', name: 'Abstract' },
  { id: INITIALS, name: 'Initials' },
]
const CHOSEN = '[aria-checked="true"]'
/** What an account of its own means, where it isn't plain. */
const ABOUT = {
  vscode:
    'You sign in to Claude and GitHub once, only for this account. It starts with a copy of your settings, and shares your extensions.',
}

/** One of a group where one is chosen. `choice` is what it chooses. */
const radio = (name, choice, ...content) =>
  makeButton({ role: 'radio', title: name, 'aria-label': name, data: { choice } }, ...content)

/** Marks the chosen one. Tab reaches it, or the first when none is; the arrows reach the others. */
function mark(group, chosen) {
  const buttons = [...group.children]
  for (const button of buttons) button.setAttribute('aria-checked', button.dataset.choice === chosen)
  const reached = $(CHOSEN, group) ?? buttons[0]
  for (const button of buttons) button.tabIndex = button === reached ? 0 : -1
}

/** Choosing with a click or with the arrows. */
function choosing(group, choose) {
  group.addEventListener('click', (event) => {
    const button = event.target.closest('[role=radio]')
    if (button) choose(button.dataset.choice)
  })
  group.addEventListener('keydown', (event) => {
    const buttons = [...group.children]
    const inLine = buttons.filter((b) => b.offsetTop === buttons[0].offsetTop).length
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -inLine, ArrowDown: inLine }[event.key]
    if (!step) return
    event.preventDefault()
    const next = buttons[buttons.indexOf(event.target.closest('[role=radio]')) + step]
    if (!next) return
    choose(next.dataset.choice)
    const chosen = $(CHOSEN, group)
    chosen?.focus()
    showNearest(chosen)
  })
}

/** Which app the account is for, and whether it is the sign-in that app already has. */
function appChoice(root, apps, wanted) {
  const [field, normal] = [$('[data-part=app]', root), $('[data-part=normal]', root)]
  const box = $('input', normal)
  const about = $('[data-part=about-app]', field)
  let app = apps.find((a) => a.id === wanted) ?? apps[0]
  const choice = segments('App', apps, choose)
  function choose(id) {
    app = apps.find((a) => a.id === id)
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
function lookChoice(root, offer, start, name) {
  const part = (selector) => $(selector, root)
  const [tiles, standard, recent] = [part('.avatars'), part('[data-colours=standard]'), part('[data-colours=recent]')]
  const custom = part('[name=custom]')
  const choice = new LookChoice(offer, start)
  const kinds = segments('Kind of avatar', KINDS, (kind) => {
    choice.chooseKind(kind)
    draw()
    showNearest($(CHOSEN, tiles))
  })
  $('[data-part=avatar] .field-name', root).after(kinds.node)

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

  const swatch = (name, colour) => paint(radio(name, colour), colour)
  standard.append(...offer.colours.map((c) => swatch(c.name, c.value)))
  let kindShown = null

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
      tiles.replaceChildren(...ofKind.map(({ id }) => radio(id[0].toUpperCase() + id.slice(1), id, art(id))))
      kindShown = kind
    }
    for (const tile of tiles.children) paint(tile.firstChild, choice.colourBehind(tile.dataset.choice))
    recent.replaceChildren(...choice.recent.map((c) => swatch(c, c)))
    $('.own-colours .caption', root).hidden = !choice.recent.length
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
      $(CHOSEN, group)?.focus()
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
    if (!event.target.closest('.colour-picker, .own-colour')) picker.close()
  })
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !picker.isOpen) return
    event.preventDefault()
    picker.close({ backToButton: true })
  })
  draw()
  return { draw, look: () => choice.look }
}

/**
 * Makes the form for `ask`: what to show, where to start and, when it is sent, `values`. `offer`
 * is Rust's last answer. With `apps` it is a new account's, and starts from the app `app`.
 */
export function accountForm(offer, { name = '', look, apps, app }) {
  const root = $('#account-form').content.firstElementChild.cloneNode(true)
  const input = $('[name=name]', root)
  input.maxLength = offer.max_name
  input.value = name
  let chosenApp = () => ({})
  if (apps) chosenApp = appChoice(root, apps, app)
  else for (const part of $$('[data-part=app], [data-part=normal]', root)) part.hidden = true
  const chosenLook = lookChoice(root, offer, look, () => input.value)
  input.oninput = chosenLook.draw
  // Its chosen tile can only be brought into view once it is on the screen.
  requestAnimationFrame(() => {
    input.select()
    showNearest($(`.avatars ${CHOSEN}`, root))
  })
  return { body: root, focus: input, values: () => ({ name: input.value, look: chosenLook.look(), ...chosenApp() }) }
}
