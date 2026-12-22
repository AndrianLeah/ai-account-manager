import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { at, list, read } from '../files.ts'

const readme = read('README.md')
const found = (pattern: RegExp) => [...readme.matchAll(pattern)].map(([, name = '']) => name)

test('every file the README points to is there', () => {
  const files = [...found(/\]\(([^)#]+)/g), ...found(/(?:src|srcset)="([^"]+)"/g)]
  for (const file of files.filter((name) => !/^https?:|^\.\.\//.test(name))) assert.ok(existsSync(at(file)), file)
})

test('every picture of the README is used, dark and light, and said in words', () => {
  const pictures = list('design/pictures/', '.webp')
  assert.ok(pictures.length)
  for (const name of pictures) {
    const other = name.replace(/dark|light/, (theme) => (theme === 'dark' ? 'light' : 'dark'))
    assert.ok(readme.includes(`${name}"`), `${name} isn't used`)
    assert.ok(pictures.includes(other), `${other} is missing`)
  }
  assert.equal(found(/<img alt="([^"]{10,})"/g).length, found(/(<img )/g).length)
})
