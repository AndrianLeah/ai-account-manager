// How an account looks, without the screen: an avatar (a picture, or the initials) and a colour.

/** The avatar that shows the first letters of the name instead of a picture. */
export const INITIALS = 'initials'

/** The first letters of the first two words. By character, so that an emoji stays whole. */
export function initials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
  return words.map((word) => [...new Intl.Segmenter().segment(word)][0].segment.toUpperCase())
}

const colourOf = (avatars, id) => avatars.find((a) => a.id === id)?.colour

/** The colour an account is shown in: a picture without one of the user's is on its own. */
export const shownColour = (avatars, { avatar, colour }) => colour ?? colourOf(avatars, avatar)

/** What is being chosen in the form. Every choice keeps the rest, so going back finds it again. */
export class LookChoice {
  #avatars
  #standard
  #maxRecent
  #lastOfKind

  /** `offer` is what Rust says there is to choose from. */
  constructor(offer, look) {
    this.#avatars = offer.avatars
    this.#standard = offer.colours.map((c) => c.value)
    this.#maxRecent = offer.max_recent
    this.avatar = look.avatar
    this.colour = shownColour(offer.avatars, look)
    this.customised = !this.isInitials && look.colour != null
    this.recent = offer.recent
    this.#lastOfKind = { [INITIALS]: INITIALS }
    for (const id of [look.avatar, offer.free_look.avatar, ...offer.avatars.map((a) => a.id)]) {
      this.#lastOfKind[this.kindOf(id)] ??= id
    }
    if (look.colour) this.keepColour()
  }

  kindOf(id) {
    return this.#avatars.find((a) => a.id === id)?.kind ?? INITIALS
  }
  get kind() {
    return this.kindOf(this.avatar)
  }
  get isInitials() {
    return this.avatar === INITIALS
  }
  /** Initials have no colour of their own, so they always ask for one. */
  get asksColour() {
    return this.isInitials || this.customised
  }

  /** The colour behind a picture that is on offer. */
  colourBehind(id) {
    return this.customised ? this.colour : colourOf(this.#avatars, id)
  }
  chooseKind(kind) {
    this.chooseAvatar(this.#lastOfKind[kind])
  }
  chooseAvatar(id) {
    this.avatar = this.#lastOfKind[this.kindOf(id)] = id
    if (!this.asksColour) this.colour = colourOf(this.#avatars, id)
  }
  customise(on) {
    this.customised = on
    if (!on) this.colour = colourOf(this.#avatars, this.avatar)
  }
  /** Puts a colour of the user's own first among the recent ones. */
  keepColour() {
    if (this.#standard.includes(this.colour)) return
    this.recent = [this.colour, ...this.recent.filter((c) => c !== this.colour)].slice(0, this.#maxRecent)
  }

  /** What Rust saves: no colour for a picture on its own. */
  get look() {
    return { avatar: this.avatar, colour: this.asksColour ? this.colour : null }
  }
}
