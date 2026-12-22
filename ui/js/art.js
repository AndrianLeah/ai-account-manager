// An account's picture on the screen.
import { isDark } from './colour.js'
import { make } from './dom.js'
import { INITIALS, initials } from './look.js'

/** Gives an element a colour, and what is written on it a readable one. */
export function paint(node, colour) {
  node.style.setProperty('--own', colour)
  node.classList.toggle('on-dark', isDark(colour))
  node.classList.toggle('on-light', !isDark(colour))
  return node
}

const picture = (src) =>
  make('span', { class: 'art', 'aria-hidden': 'true' }, make('img', { src, alt: '', draggable: 'false' }))

/** The program's own character, the crab of its icon. */
export const crab = () => picture('icon/crab.svg')

/** The picture alone. It takes the colour of what it is in, unless it is painted too. */
export function art(avatar, name = '') {
  if (avatar === INITIALS) {
    const letters = initials(name)
    const text = make('span', letters.length > 1 ? { class: 'two' } : {}, letters.join('') || '?')
    return make('span', { class: 'art', 'aria-hidden': 'true' }, text)
  }
  return picture(`avatars/${avatar}.svg`)
}
