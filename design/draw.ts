// Runs a drawing script in VectorCraft, with the design system's colours in it, then saves the
// drawing and exports its artboards.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { accountColours, artwork } from './tokens.ts'

export const CLI = process.env.VECTORCRAFT_CLI ?? 'C:/Program Files/VectorCraft/vectorcraft-cli.exe'

export const root = fileURLToPath(new URL('../', import.meta.url))

/** The colours by the name a script calls them: TERRACOTTA, INK… */
export const colours: Partial<Record<string, string>> = Object.fromEntries(
  Object.entries({ ...accountColours, ...artwork }).map(([name, hex]) => [name.toUpperCase(), hex]),
)

/** Gives a folder for temporary files and deletes it at the end. */
export function withFolder(use: (folder: string) => void) {
  const folder = mkdtempSync(join(tmpdir(), 'ai-account-manager-'))
  try {
    use(folder)
  } finally {
    rmSync(folder, { recursive: true })
  }
}

/** Every path starts from the project's folder. */
interface Drawing {
  script: string
  drawing: string
  /** The side of the document, in points. */
  size: number
  /** The files to export, one for each artboard. */
  artboards: string[]
}

export function draw({ script, drawing, size, artboards }: Drawing) {
  withFolder((folder) => {
    const file = (name: string) => join(folder, name)
    const named = Object.entries(colours).map(([name, hex]) => `var ${name} = '${hex ?? ''}';`)
    writeFileSync(file('script.js'), `${named.join(' ')}\n${readFileSync(join(root, script), 'utf8')}`)
    const steps = [
      { command: 'file.new', params: { width: size, height: size, name: 'Drawing' } },
      { command: 'script.run', params: { path: file('script.js') } },
      { command: 'document.save', params: { path: join(root, drawing) } },
      ...artboards.map((name, artboard) => ({
        command: 'document.export',
        params: { path: join(root, name), artboard, includeArtboardFill: false },
      })),
    ]
    writeFileSync(file('steps.json'), JSON.stringify(steps))
    execFileSync(CLI, ['run', '--commands', file('steps.json')], { stdio: ['ignore', 'ignore', 'inherit'] })
  })
}
