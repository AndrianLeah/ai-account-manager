// Making and finding elements. Text always goes in as text, never as markup: a name can't bring
// anything with it.

export const $ = (selector, root = document) => root.querySelector(selector)
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]

/** `options`: class, data (dataset), on (events); anything else is an attribute. */
export function make(tag, { class: className, data, on, ...attributes } = {}, ...children) {
  const node = document.createElement(tag)
  if (className) node.className = className
  Object.assign(node.dataset, data)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  for (const [event, handler] of Object.entries(on ?? {})) node.addEventListener(event, handler)
  node.append(...children)
  return node
}

/** Without `type` a button inside a form would send it. */
export const makeButton = (options, ...children) => make('button', { type: 'button', ...options }, ...children)

const SVG = 'http://www.w3.org/2000/svg'
export function icon(name) {
  const svg = document.createElementNS(SVG, 'svg')
  const use = document.createElementNS(SVG, 'use')
  use.setAttribute('href', `#${name}`)
  svg.setAttribute('aria-hidden', 'true')
  svg.append(use)
  return svg
}

export const showNearest = (node) => node?.scrollIntoView({ block: 'nearest' })
