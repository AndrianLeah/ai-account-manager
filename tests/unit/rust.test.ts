// `src/rust.ts` says by hand what Rust sends to the window and takes from it: here the two are compared.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { at, read, said } from '../files.ts'

const types = read('src/rust.ts')
const words = (text: string, each: RegExp) => [...text.matchAll(each)].map(([, word = '']) => word)
/** The first group of a pattern that has to be there. */
function part(text: string, pattern: RegExp): string {
  const found = pattern.exec(text)?.[1]
  assert.ok(found, String(pattern))
  return found
}

/** What TypeScript has to say about some code that is next to the window's own. */
function problems(code: string): string[] {
  const file = fileURLToPath(at('src/said.ts'))
  const { config } = ts.readConfigFile(fileURLToPath(at('tsconfig.json')), (name) => ts.sys.readFile(name)) as {
    config: { compilerOptions: object }
  }
  const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, fileURLToPath(at('.')))
  const host = ts.createCompilerHost(options)
  const fromDisk = host.getSourceFile.bind(host)
  host.getSourceFile = (name, target, ...more) =>
    name.endsWith('src/said.ts') ? ts.createSourceFile(name, code, target) : fromDisk(name, target, ...more)
  const program = ts.createProgram([file], options, host)
  return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))
}

test('what Rust says has just the types that the window expects', () => {
  const real = said()
  const check = (value: object) =>
    problems(`import type { Everything } from './rust.ts'\nexport const said: Everything = ${JSON.stringify(value)}`)
  assert.deepEqual(check(real), [])
  // The check itself has to see something new, something gone and something of another type.
  assert.equal(check({ ...real, more: 1 }).length, 1)
  assert.equal(check({ ...real, view: { ...real.view, size: undefined } }).length, 1)
  assert.equal(check({ ...real, max_name: '40' }).length, 1)
})

test('every word that Rust chooses from is one the window knows', () => {
  const rust = {
    AppId: ['App', 'src-tauri/src/app/mod.rs'],
    Status: ['Status', 'src-tauri/src/accounts/account.rs'],
    Kind: ['Kind', 'src-tauri/src/accounts/look.rs'],
    Layout: ['Layout', 'src-tauri/src/accounts/view.rs'],
    Size: ['Size', 'src-tauri/src/accounts/view.rs'],
  } satisfies Record<string, [string, string]>
  for (const [type, [name, file]] of Object.entries(rust)) {
    const variants = words(part(read(file), new RegExp(`pub enum ${name} \\{([^}]*)\\}`)), /^\s*([A-Z]\w*),/gm)
    const known = words(part(types, new RegExp(`export type ${type} = (.*)`)), /'(\w+)'/g)
    assert.deepEqual(
      known,
      variants.map((variant) => variant.toLowerCase()),
      type,
    )
  }
})

test('every command takes what the window gives it', () => {
  const known = part(types, /export interface Commands \{([\s\S]*?)\n\}/)
  const expected = [...known.matchAll(/^ {2}(\w+): \((?:\w+: \{(.*?)\})?\) =>/gm)].map(([, name, taken = '']) => [
    name,
    words(taken, /(\w+): /g),
  ])
  const command = /#\[tauri::command\(async\)\]\s*pub fn (\w+)\((.*?)\) *(?:->|\{)/g
  const own = ['accounts', 'program'] // from Tauri, not from the window
  const real = [...read('src-tauri/src/commands.rs').matchAll(command)].map(([, name, taken = '']) => [
    name,
    words(taken, /(\w+): /g).filter((argument) => !own.includes(argument)),
  ])
  assert.equal(real.length, 9)
  assert.deepEqual(expected, real)
})
