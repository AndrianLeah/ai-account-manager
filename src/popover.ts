// The menus that open over the window, one at a time.
import { $, find, touched } from './dom.ts'

const EDGE = 8

/** `opener` is a selector: drawing the accounts again makes new buttons. */
let opened: { popover: HTMLElement; opener: string } | null = null

/** Says which button's menu is open, also on one that has just been drawn again. */
export function markOpener() {
  if (opened) find(opened.opener)?.setAttribute('aria-expanded', 'true')
}

export function closePopover({ backToOpener = false } = {}) {
  if (!opened) return
  const { popover, opener } = opened
  opened = null
  popover.hidden = true
  find(opener)?.removeAttribute('aria-expanded')
  if (backToOpener) find(opener)?.focus()
}

/** Shows it with its corner at x, y, or as near as the window allows. */
export function openPopover(selector: string, opener: string, x: number, y: number) {
  closePopover()
  const popover = $(selector)
  opened = { popover, opener }
  popover.hidden = false
  markOpener()
  const { width, height } = popover.getBoundingClientRect()
  const inside = (wanted: number, length: number, room: number) =>
    `${Math.max(EDGE, Math.min(wanted, room - length - EDGE))}px`
  popover.style.left = inside(x, width, innerWidth)
  popover.style.top = inside(y, height, innerHeight)
}

// Before anything else sees the click: on what opened it, it only closes.
document.addEventListener(
  'click',
  (event) => {
    if (!opened || (event.target instanceof Node && opened.popover.contains(event.target))) return
    const again = touched(event, opened.opener)
    closePopover()
    if (again) event.stopPropagation()
  },
  true,
)
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closePopover({ backToOpener: true })
})
