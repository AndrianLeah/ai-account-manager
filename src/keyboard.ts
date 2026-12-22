// The arrows move between accounts, and in an account's menu.
import { $, $$, $as } from './dom.ts'
import { ARROWS, nearest } from './navigation.ts'

document.addEventListener('keydown', (event) => {
  const way = ARROWS[event.key]
  if (!way || event.defaultPrevented || $as(HTMLDialogElement, '#dialog').open) return
  const menu = $('#account-menu')
  const reachable = menu.hidden ? $$('#accounts-page:not([hidden]) .account-open') : $$('button', menu)
  const from = document.activeElement
  if (!reachable.length || from?.closest('.sidebar, header, #options')) return
  event.preventDefault()
  const boxes = new Map(reachable.map((node) => [node.getBoundingClientRect(), node]))
  const here = reachable.find((node) => node === from)
  const box = here && nearest(here.getBoundingClientRect(), boxes.keys(), way)
  if (!here) reachable[0]?.focus()
  else if (box) boxes.get(box)?.focus()
})
