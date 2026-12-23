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

test('what the update check answers has just the types that the window expects', () => {
  const rust = part(read('src-tauri/src/update.rs'), /fn the_window_is_told_in_these_words\(\) \{([\s\S]*?)\n {4}\}/)
  const answers = words(rust, /r#"(.*?)"#/g)
  assert.equal(answers.length, 2)
  const check = (answer: string) =>
    problems(`import type { Answer } from './rust.ts'\nexport const said: Answer = ${answer}`)
  for (const answer of answers) assert.deepEqual(check(answer), [], answer)
  assert.equal(check('{"result":"newer","version":"2.0.0"}').length, 1)
})

test('every command takes what the window gives it, and answers what it expects', () => {
  /** What a type of Rust's is called in the window. The other names are the same in both. */
  const names: Partial<Record<string, string>> = { String: 'string', bool: 'boolean', App: 'AppId', '()': 'void' }
  const type = (rust: string) => names[rust] ?? rust.replace(/^update::/, '')
  const fromTauri = ['Shared', 'AppHandle'] // these don't come from the window
  const command = /#\[tauri::command\(async\)\]\s*pub fn (\w+)\((.*?)\) -> (?:Result<(.+), String>|(\w+)) \{/g
  const real = [...read('src-tauri/src/commands.rs').matchAll(command)].map(([, name, taken = '', ...answer]) => {
    const all = [...taken.matchAll(/(\w+): (\w+)/g)].filter(([, , kind = '']) => !fromTauri.includes(kind))
    const given = all.map(([, argument, kind = '']) => `${argument}: ${type(kind)}`).join('; ')
    return `${name}: ${given} => ${type(answer.join(''))}`
  })
  assert.equal(real.length, 9)

  const known = part(types, /export interface Commands \{([\s\S]*?)\n\}/)
  const expected = [...known.matchAll(/^ {2}(\w+): \((?:\w+: \{ (.*?) \})?\) => (.+)$/gm)]
  assert.deepEqual(
    expected.map(([, name, taken = '', answer]) => `${name}: ${taken} => ${answer}`),
    real,
  )
})
