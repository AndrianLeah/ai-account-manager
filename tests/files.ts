// The project's own files, for the tests. Every name starts from the project's folder.
import { readdirSync, readFileSync } from 'node:fs'
import type { Everything } from '../src/rust.ts'

export const at = (name: string) => new URL(`../${name}`, import.meta.url)
export const bytes = (name: string) => readFileSync(at(name))
export const read = (name: string) => readFileSync(at(name), 'utf8').replaceAll('\r\n', '\n')
export const list = (folder: string, end: string) =>
  readdirSync(at(folder))
    .filter((name) => name.endsWith(end))
    .map((name) => folder + name)

/** What the program really says: a Rust test keeps the file true, and `rust.test.ts` its types. */
export const said = () => JSON.parse(read('tests/ui/state.json')) as Everything
