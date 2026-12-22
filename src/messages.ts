// What the window says: a dialog that waits for an answer, a line that goes away by itself, and a
// notice that stays until it is dismissed.
import { $, $as } from './dom.ts'
import { closePopover } from './popover.ts'

const TOAST_TIME = 5000

let timer: number | undefined
export function toast(text: string) {
  const node = $('#toast')
  node.textContent = text
  node.classList.add('shown')
  clearTimeout(timer)
  timer = setTimeout(() => node.classList.remove('shown'), TOAST_TIME)
}

export function showNotice(text: string) {
  const notice = $('#notice')
  $('p', notice).textContent = text
  $('button', notice).onclick = () => (notice.hidden = true)
  notice.hidden = false
}

interface Question {
  title: string
  text?: string
  /** What the button that does it says. */
  action: string
  /** Whether it takes something away. */
  danger?: boolean
  cancel?: boolean
  /** What goes between the text and the buttons. */
  body?: HTMLElement
  /** What the user starts from. */
  focus?: HTMLElement
  /** May throw: its message is shown and the dialog stays. */
  submit?: () => Promise<unknown>
}

/** Asks something in the one dialog there is, and says whether it was done. */
export function ask(question: Question): Promise<boolean> {
  const { title, text = '', action, danger = false, cancel = true, body, focus, submit } = question
  const dialog = $as(HTMLDialogElement, '#dialog')
  if (dialog.open) return Promise.resolve(false)
  closePopover()
  const ok = $as(HTMLButtonElement, '#dialog-ok')
  const [back, problem] = [$('#dialog-cancel'), $('#dialog-error')]
  $('#dialog-title').textContent = title
  $('#dialog-text').textContent = text
  $('#dialog-body').replaceChildren(...(body ? [body] : []))
  problem.textContent = ''
  ok.textContent = action
  ok.className = `button ${danger ? 'danger' : 'primary'}`
  back.hidden = !cancel

  return new Promise((resolve) => {
    let done = false
    $('form', dialog).onsubmit = async (event) => {
      event.preventDefault()
      if (ok.disabled) return
      ok.disabled = true
      try {
        await submit?.()
        done = true
        dialog.close()
      } catch (error) {
        problem.textContent = String(error)
        focus?.focus()
      }
      ok.disabled = false
    }
    back.onclick = () => dialog.close()
    dialog.onclose = () => resolve(done)
    dialog.showModal()
    // What takes something away isn't what Enter does first.
    ;(focus ?? (danger ? back : ok)).focus()
  })
}

/** Says something. While the user is answering something else, it doesn't get in the way. */
export function tell(title: string, text: string) {
  if ($as(HTMLDialogElement, '#dialog').open) toast(`${title}. ${text}`)
  else void ask({ title, text, action: 'OK', cancel: false })
}
