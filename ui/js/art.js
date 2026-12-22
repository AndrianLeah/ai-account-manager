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

/** The picture alone. It takes the colour of what it is in, unless it is painted too. */
export function art(avatar, name = '') {
  if (avatar === INITIALS) {
    const letters = initials(name)
    const text = make('span', letters.length > 1 ? { class: 'two' } : {}, letters.join('') || '?')
    return make('span', { class: 'art', 'aria-hidden': 'true' }, text)
  }
  const picture = make('img', { src: `avatars/${avatar}.svg`, alt: '', draggable: 'false' })
  return make('span', { class: 'art', 'aria-hidden': 'true' }, picture)
}
