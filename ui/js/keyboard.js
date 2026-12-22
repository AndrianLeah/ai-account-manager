// The arrows move between accounts, and in an account's menu.
import { $, $$ } from './dom.js'
import { ARROWS, nearest } from './navigation.js'

document.addEventListener('keydown', (event) => {
  const way = ARROWS[event.key]
  if (!way || event.defaultPrevented || $('#dialog').open) return
  const menu = $('#account-menu')
  const reachable = menu.hidden ? $$('#accounts-page:not([hidden]) .account-open') : $$('button', menu)
  const from = document.activeElement
  if (!reachable.length || from.closest('.sidebar, header, #options')) return
  event.preventDefault()
  if (!reachable.includes(from)) return reachable[0].focus()
  const boxes = new Map(reachable.map((node) => [node.getBoundingClientRect(), node]))
  boxes.get(nearest(from.getBoundingClientRect(), [...boxes.keys()], way))?.focus()
})
