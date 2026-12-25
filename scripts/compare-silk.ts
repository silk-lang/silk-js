// Highlights every Silk source in a silk-lang/silk checkout with both the TextMate grammar and
// the TanStack tokenizer, and fails on any character they classify differently.
//
//   bun scripts/compare-silk.ts [path/to/silk]   (default: ../silk)
//
// Sources with a line longer than Shiki tokenizes are skipped, such as the generated word
// dictionaries, whose one data line is over a megabyte.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Glob } from 'bun'
import { disagreements } from '../test/agreement.ts'

const CATEGORIES = new Set(['comment', 'string', 'number', 'literal', 'keyword', 'operator', 'type', 'function'])

const LONGEST_LINE = 100_000

const root = process.argv[2] ?? '../silk'
let files = 0
let failures = 0
for (const path of new Glob('{compiler,stdlib,lsp,tools,examples}/**/*.silk').scanSync(root)) {
  const code = readFileSync(join(root, path), 'utf8')
  if (code.split('\n').some((line) => line.length > LONGEST_LINE)) continue
  files += 1
  for (const difference of disagreements(code, CATEGORIES)) {
    failures += 1
    console.error(
      `${path}:${difference.line} ${JSON.stringify(difference.text)} is ${difference.textMate ?? 'plain'} in TextMate but ${difference.tanstack ?? 'plain'} in TanStack`,
    )
  }
}
console.log(`Compared ${files} files from ${root}: ${failures} differences`)
process.exit(failures === 0 ? 0 : 1)
