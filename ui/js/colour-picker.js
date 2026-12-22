// The panel for any colour. It works in hue, saturation and value, so that a colour keeps its hue
// on the way to grey or black.
import { fromHsv, readCode, toHsv } from './colour.js'
import { $ } from './dom.js'
import { ARROWS } from './navigation.js'

const within = (n) => Math.max(0, Math.min(1, n))

/**
 * `button` opens and closes the panel; `current` is asked for the colour to start from, `change`
 * gets every colour on the way, and `closed` hears when the user is done.
 */
export function colourPicker(panel, button, { current, change, closed }) {
  const [shade, hue, code] = [$('.shade', panel), $('.hue', panel), $('[name=code]', panel)]
  let hsv

  function draw() {
    const [h, s, v] = hsv
    shade.style.setProperty('--hue', `hsl(${h} 100% 50%)`)
    shade.style.setProperty('--x', `${s * 100}%`)
    shade.style.setProperty('--y', `${(1 - v) * 100}%`)
    shade.setAttribute('aria-valuenow', Math.round(v * 100))
    shade.setAttribute('aria-valuetext', `Saturation ${Math.round(s * 100)}%, brightness ${Math.round(v * 100)}%`)
    hue.value = h
  }
  function mix(next) {
    hsv = next
    code.value = fromHsv(hsv)
    draw()
    change(code.value)
  }
  function show(shown) {
    panel.hidden = !shown
    button.setAttribute('aria-expanded', shown)
  }
  function open() {
    hsv = toHsv(current())
    code.value = current()
    show(true)
    draw()
    shade.focus({ preventScroll: true })
    button.scrollIntoView({ block: 'nearest' })
  }
  function close({ backToButton = false } = {}) {
    if (panel.hidden) return
    show(false)
    closed()
    if (backToButton) button.focus()
  }

  button.onclick = () => (panel.hidden ? open() : close())
  hue.oninput = () => mix([Number(hue.value), hsv[1], hsv[2]])
  code.oninput = () => {
    const typed = readCode(code.value)
    if (!typed) return
    hsv = toHsv(typed)
    draw()
    change(typed)
  }
  code.onblur = () => (code.value = current())
  code.onkeydown = (event) => {
    if (event.key !== 'Enter') return
    event.preventDefault() // it would send the form
    close({ backToButton: true })
  }
  shade.onpointerdown = shade.onpointermove = (event) => {
    if (event.type === 'pointerdown') shade.setPointerCapture(event.pointerId)
    else if (!shade.hasPointerCapture(event.pointerId)) return
    const { x, y, width, height } = shade.getBoundingClientRect()
    mix([hsv[0], within((event.clientX - x) / width), within(1 - (event.clientY - y) / height)])
  }
  shade.onkeydown = (event) => {
    const way = ARROWS[event.key]
    if (!way) return
    event.preventDefault()
    const step = event.shiftKey ? 0.1 : 0.02
    mix([hsv[0], within(hsv[1] + way[0] * step), within(hsv[2] - way[1] * step)])
  }

  return {
    close,
    get isOpen() {
      return !panel.hidden
    },
  }
}
