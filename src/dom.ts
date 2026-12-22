// Making and finding elements. Text always goes in as text, never as markup: a name can't bring
// anything with it.

/** An element that has to be there, and of this kind: otherwise the page itself is wrong. */
export function $as<T extends HTMLElement>(kind: new () => T, selector: string, root: ParentNode = document): T {
  const node = root.querySelector(selector)
  if (!(node instanceof kind)) throw new Error(`The page has no ${kind.name} ${selector}`)
  return node
}
export const $ = (selector: string, root?: ParentNode) => $as(HTMLElement, selector, root)
export const $$ = (selector: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(selector)]
/** One that may not be there. */
export const find = (selector: string, root: ParentNode = document) => root.querySelector<HTMLElement>(selector)
/** What an event happened to, or the nearest thing around it, that matches. */
export const touched = (event: Event, selector: string) =>
  event.target instanceof Element ? event.target.closest<HTMLElement>(selector) : null

interface Options {
  class?: string
  /** Its `data-` attributes. */
  data?: Record<string, string>
  on?: { [E in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[E]) => unknown }
  type?: string
  role?: string
  title?: string
  src?: string
  alt?: string
  draggable?: 'false'
  [aria: `aria-${string}`]: string | boolean
}

export function make<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  { class: className, data, on, ...attributes }: Options = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag)
  if (className) node.className = className
  Object.assign(node.dataset, data)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value))
  for (const [event, handler] of Object.entries(on ?? {})) {
    // `Options` ties each handler to its event, which going through them all loses.
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
    node.addEventListener(event, handler as EventListener)
  }
  node.append(...children)
  return node
}

/** Without `type` a button inside a form would send it. */
export const makeButton = (options: Options, ...children: (Node | string)[]) =>
  make('button', { type: 'button', ...options }, ...children)

const SVG = 'http://www.w3.org/2000/svg'
export function icon(name: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg')
  const use = document.createElementNS(SVG, 'use')
  use.setAttribute('href', `#${name}`)
  svg.setAttribute('aria-hidden', 'true')
  svg.append(use)
  return svg
}

export const showNearest = (node: Element | null) => node?.scrollIntoView({ block: 'nearest' })
