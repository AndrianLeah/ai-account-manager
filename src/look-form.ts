// The part of an account's form about how it looks: the pictures, the colours and the preview.
import { art, paint } from './art.ts'
import { colourPicker } from './colour-picker.ts'
import { segments } from './controls.ts'
import { $, $$, $as, find, showNearest, touched } from './dom.ts'
import { INITIALS, LookChoice, type AvatarKind } from './look.ts'
import { CHOSEN, choiceOf, choosing, mark, radio, RADIO } from './radio-group.ts'
import type { Look } from './rust.ts'
import type { Data } from './store.ts'

const KINDS: { id: AvatarKind; name: string }[] = [
  { id: 'character', name: 'Characters' },
  { id: 'abstract', name: 'Abstract' },
  { id: INITIALS, name: 'Initials' },
]

/** How the account looks. `name` gives the letters of the initials. */
export function lookChoice(root: HTMLElement, offer: Data, start: Look, name: () => string) {
  const part = (selector: string) => $(selector, root)
  const [tiles, standard, recent] = [part('.avatars'), part('[data-colours=standard]'), part('[data-colours=recent]')]
  const custom = $as(HTMLInputElement, '[name=custom]', root)
  const choice = new LookChoice(offer, start)
  const showChosen = () => showNearest(find(CHOSEN, tiles))
  const kinds = segments('Kind of avatar', KINDS, (kind) => {
    choice.chooseKind(kind)
    draw()
    showChosen()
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
  return { draw, showChosen, look: () => choice.look }
}
