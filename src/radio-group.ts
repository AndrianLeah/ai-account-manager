// A group of pictures or colours where one is chosen, with a click or with the arrows.
import { $$, find, makeButton, showNearest, touched } from './dom.ts'
import { ARROWS } from './navigation.ts'

export const RADIO = '[role=radio]'
export const CHOSEN = '[aria-checked="true"]'

/** One of a group where one is chosen. `choice` is what it chooses. */
export const radio = (name: string, choice: string, ...content: Node[]) =>
  makeButton({ role: 'radio', title: name, 'aria-label': name, data: { choice } }, ...content)
export const choiceOf = (button: HTMLElement) => button.dataset.choice ?? ''

/** Marks the chosen one. Tab reaches it, or the first when none is; the arrows reach the others. */
export function mark(group: HTMLElement, chosen: string | null) {
  const buttons = $$(RADIO, group)
  for (const button of buttons) button.setAttribute('aria-checked', String(button.dataset.choice === chosen))
  const reached = find(CHOSEN, group) ?? buttons[0]
  for (const button of buttons) button.tabIndex = button === reached ? 0 : -1
}

/** Choosing with a click or with the arrows. */
export function choosing(group: HTMLElement, choose: (choice: string) => void) {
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
