// The settings of the accounts screen. Each can be in more than one place (the settings page, the
// top bar, the grid's options): wherever the page has a `data-control`, its control goes in.
import { $$, icon, make, makeButton } from './dom.js'
import { onChange, setView } from './store.js'

/** One of a few choices. `set` says which one is on. */
export function segments(label, choices, choose) {
  const node = make('div', { class: 'segments', role: 'group', 'aria-label': label })
  for (const { id, name, icon: picture } of choices) {
    const button = makeButton({ data: { choice: id }, on: { click: () => choose(id) } }, picture ? icon(picture) : name)
    if (picture) {
      node.classList.add('icons')
      button.title = name
      button.setAttribute('aria-label', name)
    }
    node.append(button)
  }
  const set = (chosen, disabled = false) => {
    for (const button of node.children) {
      button.setAttribute('aria-pressed', button.dataset.choice === chosen)
      button.disabled = disabled
    }
  }
  return { node, set }
}

function toggle(change) {
  const node = make('input', { type: 'checkbox', class: 'switch', on: { change: () => change(node.checked) } })
  const set = (on, disabled = false) => {
    node.checked = on
    node.disabled = disabled
  }
  return { node, set }
}

const LAYOUTS = [
  { id: 'list', name: 'List' },
  { id: 'grid', name: 'Grid' },
]
const SIZES = [
  { id: 'small', name: 'Small' },
  { id: 'medium', name: 'Medium' },
  { id: 'large', name: 'Large' },
]
const setLayout = (layout) => setView({ layout })
const gridOnly = true

const CONTROLS = {
  layout: { of: 'layout', make: () => segments('Layout', LAYOUTS, setLayout) },
  'layout-icons': {
    of: 'layout',
    make: () =>
      segments(
        'Layout',
        LAYOUTS.map((layout) => ({ ...layout, icon: layout.id })),
        setLayout,
      ),
  },
  size: { of: 'size', gridOnly, make: () => segments('Card size', SIZES, (size) => setView({ size })) },
  centred: { of: 'centred', gridOnly, make: () => toggle((centred) => setView({ centred })) },
  check_at_start: { of: 'check_at_start', make: () => toggle((on) => setView({ check_at_start: on })) },
}

for (const place of $$('[data-control]')) {
  const { of, gridOnly: onlyInGrid, make: makeControl } = CONTROLS[place.dataset.control]
  const { node, set } = makeControl()
  place.replaceWith(node)
  onChange(({ data: { view } }) => set(view[of], Boolean(onlyInGrid) && view.layout !== 'grid'))
}
