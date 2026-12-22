// `src/rust.ts` says by hand what Rust sends to the window and takes from it: here the two are compared.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const path = (name) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const read = (name) => readFileSync(path(name), 'utf8')
const types = read('src/rust.ts')
const words = (text, each) => [...text.matchAll(each)].map((m) => m[1])

/** What TypeScript has to say about some code that is next to the window's own. */
function problems(code) {
  const file = path('src/said.ts')
  const { config } = ts.readConfigFile(path('tsconfig.json'), ts.sys.readFile)
  const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, path('.'))
  const host = ts.createCompilerHost(options)
  const { getSourceFile } = host
  host.getSourceFile = (name, ...more) =>
    name.endsWith('src/said.ts') ? ts.createSourceFile(name, code, ...more) : getSourceFile(name, ...more)
  const program = ts.createProgram([file], { ...options, noEmit: true }, host)
  return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))
}

test('what Rust says has just the types that the window expects', () => {
  const said = JSON.parse(read('tests/ui/state.json'))
  const check = (value) =>
    problems(`import type { Everything } from './rust.ts'\nexport const said: Everything = ${JSON.stringify(value)}`)
  assert.deepEqual(check(said), [])
  // The check itself has to see something new, something gone and something of another type.
  assert.equal(check({ ...said, more: 1 }).length, 1)
  assert.equal(check({ ...said, view: { ...said.view, size: undefined } }).length, 1)
  assert.equal(check({ ...said, max_name: '40' }).length, 1)
})

test('every word that Rust chooses from is one the window knows', () => {
  const rust = {
    AppId: ['App', 'src-tauri/src/app/mod.rs'],
    Status: ['Status', 'src-tauri/src/accounts/account.rs'],
    Kind: ['Kind', 'src-tauri/src/accounts/look.rs'],
    Layout: ['Layout', 'src-tauri/src/accounts/view.rs'],
    Size: ['Size', 'src-tauri/src/accounts/view.rs'],
  }
  for (const [type, [name, file]] of Object.entries(rust)) {
    const [, variants] = read(file).match(new RegExp(`pub enum ${name} \\{([^}]*)\\}`))
    const [, known] = types.match(new RegExp(`export type ${type} = (.*)`))
    assert.deepEqual(
      words(known, /'(\w+)'/g),
      words(variants, /^\s*([A-Z]\w*),/gm).map((variant) => variant.toLowerCase()),
      type,
    )
  }
})

test('every command takes what the window gives it', () => {
  const [, known] = types.match(/export interface Commands \{([\s\S]*?)\n\}/)
  const expected = [...known.matchAll(/^ {2}(\w+): \((?:\w+: \{(.*?)\})?\) =>/gm)].map(([, name, taken = '']) => [
    name,
    words(taken, /(\w+): /g),
  ])
  const commands = read('src-tauri/src/commands.rs').matchAll(
    /#\[tauri::command\(async\)\]\s*pub fn (\w+)\((.*?)\) *(?:->|\{)/g,
  )
  const own = ['accounts', 'program'] // from Tauri, not from the window
  const real = [...commands].map(([, name, taken]) => [
    name,
    words(taken, /(\w+): /g).filter((argument) => !own.includes(argument)),
  ])
  assert.equal(real.length, 9)
  assert.deepEqual(expected, real)
})
