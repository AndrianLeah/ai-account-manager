// The menus that open over the window, one at a time.
import { $ } from './dom.js'

const EDGE = 8

/** `opener` is a selector: drawing the accounts again makes new buttons. */
let opened = null

export function closePopover({ backToOpener = false } = {}) {
  if (!opened) return
  const { popover, opener } = opened
  opened = null
  popover.hidden = true
  $(opener)?.removeAttribute('aria-expanded')
  if (backToOpener) $(opener)?.focus()
}

/** Shows it with its corner at x, y, or as near as the window allows. */
export function openPopover(popover, opener, x, y) {
  closePopover()
  opened = { popover, opener }
  popover.hidden = false
  $(opener)?.setAttribute('aria-expanded', 'true')
  const { width, height } = popover.getBoundingClientRect()
  const inside = (wanted, length, room) => `${Math.max(EDGE, Math.min(wanted, room - length - EDGE))}px`
  popover.style.left = inside(x, width, innerWidth)
  popover.style.top = inside(y, height, innerHeight)
}

// Before anything else sees the click: on what opened it, it only closes.
document.addEventListener(
  'click',
  (event) => {
    if (!opened || opened.popover.contains(event.target)) return
    const again = event.target.closest(opened.opener)
    closePopover()
    if (again) event.stopPropagation()
  },
  true,
)
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closePopover({ backToOpener: true })
})
