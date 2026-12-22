// The accounts, as a grid of cards or as a list, and the filters in the sidebar.
import { art, crab, paint } from './art.ts'
import { accountMenu, addAccount, openAccount } from './actions.ts'
import { $, find, icon, make, makeButton } from './dom.ts'
import { shownColour } from './look.ts'
import type { Account, Status } from './rust.ts'
import { appName, onChange, store, update, type Data, type Filter } from './store.ts'

const STATUS: Record<Status | 'opening', string> = {
  running: 'Running',
  opening: 'Opening…',
  closed: 'Closed',
  new: 'Not signed in',
  missing: 'Folder missing',
  unavailable: 'App not found',
}

const statusOf = ({ id, status }: Account) => (store.opening.has(id) && status !== 'running' ? 'opening' : status)

function accountItem(account: Account, { avatars, view }: Data) {
  const { id, name } = account
  const app = appName(account.app)
  const status = statusOf(account)
  const colour = shownColour(avatars, account)
  const open = makeButton(
    {
      class: 'account-open',
      title: `${name}\n${app} · ${STATUS[status]}`,
      data: { open: id },
      on: { click: () => openAccount(id) },
    },
    paint(art(account.avatar, name), colour),
    make('span', { class: 'account-name' }, name),
    make(
      'span',
      { class: 'account-about' },
      make('span', { class: 'account-app' }, app),
      make('span', { class: 'account-status' }, STATUS[status]),
    ),
    make('span', { class: 'account-go button primary', 'aria-hidden': 'true' }, status === 'running' ? 'Show' : 'Open'),
  )
  const more: HTMLElement = makeButton(
    {
      class: 'account-more icon-button',
      'aria-label': `More for ${name}`,
      'aria-haspopup': 'menu',
      data: { more: id },
      on: {
        click: () => {
          const { left, bottom } = more.getBoundingClientRect()
          accountMenu(id, left, bottom + 4)
        },
      },
    },
    icon('more'),
  )
  const item = make('div', { class: `account account-${view.layout === 'grid' ? 'card' : 'line'}` }, open, more)
  item.dataset.status = status
  item.addEventListener('contextmenu', (event) => accountMenu(id, event.clientX, event.clientY))
  return paint(item, colour)
}

/** Where the first account will be: a card like the others, with the program's own character. */
function firstCard() {
  const add = makeButton(
    { class: 'account-open', data: { add: 'first' }, on: { click: addAccount } },
    crab(),
    make('span', { class: 'account-name' }, 'New account'),
    make('span', { class: 'account-about' }, 'There are no accounts here yet.'),
    icon('plus'),
  )
  return make('div', { class: 'account account-card ours' }, add)
}

function filterRow({ id, name }: { id: Filter; name: string }, count: number) {
  const { page, filter } = store
  return makeButton(
    {
      class: 'row',
      'aria-current': page === 'accounts' && filter === id,
      data: { filter: id },
      on: { click: () => update({ page: 'accounts', filter: id }) },
    },
    icon(id === 'all' ? 'people' : id),
    make('span', {}, name),
    make('small', {}, String(count)),
  )
}

/** The `data-` attributes of what the keyboard is on. */
const focused = () => (document.activeElement instanceof HTMLElement ? document.activeElement.dataset : {})

/** Drawing again makes new elements: the keyboard stays on the one it was on. */
function keepingFocus(draw: () => void) {
  const [name, id] = Object.entries(focused())[0] ?? []
  draw()
  if (name && id && !focused()[name]) find(`[data-${name}="${CSS.escape(id)}"]`)?.focus()
}

onChange(({ data, page }) => {
  const { accounts, apps, view } = data
  const used = apps.filter((app) => accounts.some((a) => a.app === app.id))
  if (!used.some((app) => app.id === store.filter)) store.filter = 'all'
  const of = (id: Filter) => accounts.filter((a) => id === 'all' || a.app === id)
  const filters = [{ id: 'all' as const, name: 'All' }, ...(used.length > 1 ? used : [])]
  const shown = of(store.filter)

  $('#accounts-page').hidden = page !== 'accounts'
  $('#accounts-page .page-inner').classList.toggle('centred', view.layout === 'grid' && view.centred)
  $('#accounts').className = `accounts ${view.layout === 'grid' || !shown.length ? `grid ${view.size}` : 'list'}`
  keepingFocus(() => {
    $('#filters').replaceChildren(...filters.map((filter) => filterRow(filter, of(filter.id).length)))
    $('#accounts').replaceChildren(...(shown.length ? shown.map((a) => accountItem(a, data)) : [firstCard()]))
  })
})
