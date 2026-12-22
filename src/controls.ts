// The settings of the accounts screen. Each can be in more than one place (the settings page, the
// top bar, the grid's options): wherever the page has a `data-control`, its control goes in.
import { $$, icon, make, makeButton } from './dom.ts'
import type { Layout, Size, View } from './rust.ts'
import { onChange, setView } from './store.ts'

interface Control<Value> {
  node: HTMLElement
  set: (value: Value, disabled?: boolean) => void
}
interface Choice<Id> {
  id: Id
  name: string
  icon?: string
}

/** One of a few choices. `set` says which one is on. */
export function segments<Id extends string>(
  label: string,
  choices: Choice<Id>[],
  choose: (id: Id) => unknown,
): Control<Id> {
  const node = make('div', { class: 'segments', role: 'group', 'aria-label': label })
  const buttons = choices.map(({ id, name, icon: picture }) => {
    const button = makeButton({ data: { choice: id }, on: { click: () => choose(id) } }, picture ? icon(picture) : name)
    if (picture) {
      node.classList.add('icons')
      button.title = name
      button.setAttribute('aria-label', name)
    }
    return button
  })
  node.append(...buttons)
  const set = (chosen: Id, disabled = false) => {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.choice === chosen))
      button.disabled = disabled
    }
  }
  return { node, set }
}

function toggle(change: (on: boolean) => unknown): Control<boolean> {
  const node = make('input', { type: 'checkbox', class: 'switch' })
  node.onchange = () => change(node.checked)
  const set = (on: boolean, disabled = false) => {
    node.checked = on
    node.disabled = disabled
  }
  return { node, set }
}

const LAYOUTS: Choice<Layout>[] = [
  { id: 'list', name: 'List' },
  { id: 'grid', name: 'Grid' },
]
const SIZES: Choice<Size>[] = [
  { id: 'small', name: 'Small' },
  { id: 'medium', name: 'Medium' },
  { id: 'large', name: 'Large' },
]
const setLayout = (layout: Layout) => setView({ layout })
const onlyInGrid = (view: View) => view.layout !== 'grid'

/** Puts a control in a place, where it shows its part of the view. */
function put<Value>(
  place: Element,
  { node, set }: Control<Value>,
  value: (view: View) => Value,
  disabled?: (view: View) => boolean,
) {
  place.replaceWith(node)
  onChange(({ data: { view } }) => set(value(view), disabled?.(view)))
}

const CONTROLS: Partial<Record<string, (place: Element) => void>> = {
  layout: (place) => put(place, segments('Layout', LAYOUTS, setLayout), (view) => view.layout),
  'layout-icons': (place) => {
    const pictures = LAYOUTS.map((layout) => ({ ...layout, icon: layout.id }))
    put(place, segments('Layout', pictures, setLayout), (view) => view.layout)
  },
  size: (place) => {
    const sizes = segments('Card size', SIZES, (size) => setView({ size }))
    put(place, sizes, (view) => view.size, onlyInGrid)
  },
  centred: (place) => {
    const centre = toggle((centred) => setView({ centred }))
    put(place, centre, (view) => view.centred, onlyInGrid)
  },
  check_at_start: (place) => {
    const check = toggle((on) => setView({ check_at_start: on }))
    put(place, check, (view) => view.check_at_start)
  },
}

for (const place of $$('[data-control]')) CONTROLS[place.dataset.control ?? '']?.(place)
