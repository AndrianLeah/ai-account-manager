import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { INITIALS, LookChoice, initials, shownColour } from '../../ui/js/look.js'

const offer = JSON.parse(readFileSync(new URL('../ui/state.json', import.meta.url)))
const own = (id) => offer.avatars.find((a) => a.id === id).colour
const abstract = offer.avatars.find((a) => a.kind === 'abstract').id
const choose = (look, more) => new LookChoice({ ...offer, ...more }, look)

test('the initials are the first letters of the first two words', () => {
  assert.deepEqual(initials(' work '), ['W'])
  assert.deepEqual(initials('Side  projects of mine'), ['S', 'P'])
  assert.deepEqual(initials('👩‍🚀 crew'), ['👩‍🚀', 'C'])
  assert.deepEqual(initials('émile'), ['É'])
  assert.deepEqual(initials('  '), [])
})

test('a picture is in its own colour unless the user chose one', () => {
  assert.equal(shownColour(offer.avatars, { avatar: 'fox', colour: null }), own('fox'))
  assert.equal(shownColour(offer.avatars, { avatar: 'fox', colour: '#123456' }), '#123456')
})

test('another picture brings its colour, until the user customises it', () => {
  const choice = choose({ avatar: 'fox', colour: null })
  assert.equal(choice.asksColour, false)
  choice.chooseAvatar('cat')
  assert.equal(choice.colour, own('cat'))
  assert.deepEqual(choice.look, { avatar: 'cat', colour: null })
  choice.customise(true)
  choice.colour = '#123456'
  choice.chooseAvatar('wolf')
  assert.deepEqual(choice.look, { avatar: 'wolf', colour: '#123456' })
  assert.equal(choice.colourBehind('cat'), '#123456')
  choice.customise(false)
  assert.deepEqual(choice.look, { avatar: 'wolf', colour: null })
  assert.equal(choice.colour, own('wolf'))
})

test('initials always have a colour', () => {
  const choice = choose({ avatar: 'fox', colour: null })
  choice.chooseKind(INITIALS)
  assert.equal(choice.asksColour, true)
  assert.deepEqual(choice.look, { avatar: INITIALS, colour: own('fox') })
})

test('going back to a kind finds what was chosen there', () => {
  const choice = choose({ avatar: 'fox', colour: null })
  choice.chooseKind('abstract')
  assert.equal(choice.avatar, abstract)
  choice.chooseKind(INITIALS)
  choice.chooseKind('character')
  assert.equal(choice.avatar, 'fox')
  assert.equal(choose({ avatar: INITIALS, colour: '#123456' }).kind, INITIALS)
})

test('own colours are kept once each, the last one first, and only so many', () => {
  const recent = Array.from({ length: offer.max_recent }, (_, n) => `#00000${n}`)
  const choice = choose({ avatar: 'fox', colour: null }, { recent })
  choice.colour = '#000003'
  choice.keepColour()
  assert.deepEqual(choice.recent.slice(0, 3), ['#000003', '#000000', '#000001'])
  assert.equal(choice.recent.length, offer.max_recent)
  choice.colour = '#abcdef'
  choice.keepColour()
  assert.equal(choice.recent.length, offer.max_recent)
  const before = choice.recent
  choice.colour = offer.colours[2].value
  choice.keepColour()
  assert.equal(choice.recent, before, 'a colour on offer is not one of their own')
})
