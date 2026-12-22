// The accounts, as a grid of cards or as a list, and the filters in the sidebar.
import { art, crab, paint } from './art.js'
import { accountMenu, addAccount, openAccount } from './actions.js'
import { $, icon, make, makeButton } from './dom.js'
import { shownColour } from './look.js'
import { appById, onChange, store, update } from './store.js'

const STATUS = {
  running: 'Running',
  opening: 'Opening…',
  closed: 'Closed',
  new: 'Not signed in',
  missing: 'Folder missing',
  unavailable: 'App not found',
}

const statusOf = ({ id, status }) => (store.opening.has(id) && status !== 'running' ? 'opening' : status)

function accountItem(account) {
  const { data } = store
  const { id, name } = account
  const app = appById(account.app).name
  const status = statusOf(account)
  const colour = shownColour(data.avatars, account)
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
  const more = makeButton(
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
  const item = make('div', { class: `account account-${data.view.layout === 'grid' ? 'card' : 'line'}` }, open, more)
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

function filterRow({ id, name }, count) {
  const { page, filter } = store
  return makeButton(
    {
      class: 'row',
      'aria-current': page === 'accounts' && filter === id,
      data: { filter: id },
      on: { click: () => update({ page: 'accounts', filter: id }) },
    },
    icon(id === 'all' ? 'people' : 'app'),
    make('span', {}, name),
    make('small', {}, String(count)),
  )
}

/** Drawing again makes new elements: the keyboard stays on the one it was on. */
function keepingFocus(draw) {
  const [[name, id] = []] = Object.entries(document.activeElement?.dataset ?? {})
  draw()
  if (id && !document.activeElement?.dataset[name]) $(`[data-${name}="${CSS.escape(id)}"]`)?.focus()
}

onChange(({ data, page }) => {
  const { accounts, apps, view } = data
  const used = apps.filter((app) => accounts.some((a) => a.app === app.id))
  if (!used.some((app) => app.id === store.filter)) store.filter = 'all'
  const of = (id) => accounts.filter((a) => id === 'all' || a.app === id)
  const filters = [{ id: 'all', name: 'All' }, ...(used.length > 1 ? used : [])]
  const shown = of(store.filter)

  $('#accounts-page').hidden = page !== 'accounts'
  $('#accounts-page .page-inner').classList.toggle('centred', view.layout === 'grid' && view.centred)
  $('#accounts').className = `accounts ${view.layout === 'grid' || !shown.length ? `grid ${view.size}` : 'list'}`
  keepingFocus(() => {
    $('#filters').replaceChildren(...filters.map((filter) => filterRow(filter, of(filter.id).length)))
    $('#accounts').replaceChildren(...(shown.length ? shown.map(accountItem) : [firstCard()]))
  })
})
