/**
 * Silk for TanStack Highlight.
 *
 * TanStack Highlight does not read TextMate or tree-sitter grammars: a language is a tokenizer that
 * returns non-overlapping source ranges. This one is a single left-to-right scan that follows the
 * compiler's lexer (`lexSilkUnitForBuild` in silk-lang/silk's `compiler/src/lang/token_stream.silk`)
 * and assigns the same categories as the TextMate grammar used by VS Code and Shiki.
 * `test/agreement.test.ts` checks the two against each other.
 *
 * ```ts
 * import { createHighlighter } from '@tanstack/highlight/core'
 * import { silk } from 'silk-lang/tanstack'
 *
 * const highlighter = createHighlighter({ languages: [silk] })
 * ```
 */
import type { HighlightTokenClass, LanguageDefinition, TokenRange } from '@tanstack/highlight/core'

/** Words that are keywords wherever they appear, except as a member name after `.`. */
export const KEYWORDS: ReadonlySet<string> = new Set([
  'as', 'break', 'case', 'const', 'continue', 'default', 'do', 'else', 'enum', 'export', 'extern',
  'fn', 'for', 'goto', 'if', 'impl', 'import', 'inline', 'let', 'match', 'mut', 'pub', 'register',
  'restrict', 'return', 'sizeof', 'static', 'struct', 'switch', 'try', 'typedef', 'typeof', 'union',
  'unsafe', 'var', 'volatile', 'while',
])

const beforeWord = /[ \t]+[A-Za-z_]/y
const beforeWordOrClosure = /[ \t]+[A-Za-z_|]/y
const beforeOperand = /[ \t]+[A-Za-z_.(]/y

/** Words that are ordinary names unless the text after them matches, as the parser decides. */
export const CONTEXTUAL_KEYWORDS: ReadonlyMap<string, RegExp> = new Map([
  ['ambient', beforeWord],
  ['dyn', beforeWord],
  ['effect', /[ \t]+(?:fn\b|\{|!|\?|->|\|)/y],
  ['fail', beforeOperand],
  ['in', beforeWord],
  ['interface', beforeWord],
  ['move', beforeWordOrClosure],
  ['owned', beforeWordOrClosure],
  ['run', beforeOperand],
  ['send', beforeWord],
  ['suspend', beforeWord],
  ['test', /[ \t]+(?:"|import\b)/y],
  ['type', beforeWord],
])

const LITERALS: ReadonlySet<string> = new Set(['true', 'false', 'nullptr'])

const primitive =
  /^(?:void|bool|char|short|int|long|float|double|signed|unsigned|usize|isize|str|never|Self|[iuf][0-9]+)$/

const DECLARATION_KEYWORDS: ReadonlySet<string> = new Set(['struct', 'enum', 'union', 'type', 'interface'])

const whitespace = /\s+/y
const comment = /\/\/[^\n]*|\/\*[^]*?(?:\*\/|$)/y
const identifier = /[A-Za-z_][A-Za-z0-9_]*/y
const stringStart = /(?:u8|[LuU])?"/y
// An apostrophe and a name with no closing apostrophe is a lifetime.
const character = /'[A-Za-z_][A-Za-z0-9_]*'|(?:(?:u8|[LuU])'|'(?![A-Za-z_]))(?:\\[^\n]|[^'\\\n])+'/y
const lifetime = /'[A-Za-z_][A-Za-z0-9_]*(?!['A-Za-z0-9_])/y
// A C preprocessing number: digits, separators, exponents and suffixes, up to a `..` range.
const number = /\.?[0-9](?:[eEpP][+-]|'[A-Za-z0-9_]|\.(?!\.)|[A-Za-z0-9_])*/y
const operator = /<<=|>>=|\.\.\.?|\|>|->|=>|\+\+|--|<<|>>|&&|\|\||[-+*/%&|^=!<>]=|[-+*/%=<>!?&|^~]/y
// A call may carry type arguments, which touch the name: `parse<u32>(text)`.
const callFollows = /[ \t]*\(|<[^()=;{}"\n]*>\(/y
const importPath = /[ \t]+(?:(c)(?=[ \t]*")|[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*)/y

function match(pattern: RegExp, code: string, at: number): number {
  pattern.lastIndex = at
  return pattern.test(code) ? pattern.lastIndex : -1
}

// Returns the end of a string whose opening quote ends at `at`. It stops at a line break, as the
// lexer does. A loop, because a repeated group overflows on the megabyte strings in data tables.
function stringEnd(code: string, at: number): number {
  let index = at
  while (index < code.length && code[index] !== '\n') {
    if (code[index] === '"') return index + 1
    index += code[index] === '\\' && code[index + 1] !== '\n' ? 2 : 1
  }
  return Math.min(index, code.length)
}

/** Tokenizes Silk source into TanStack Highlight ranges. Gaps stay plain text. */
export function tokenize(code: string): Array<TokenRange> {
  const ranges: Array<TokenRange> = []
  const push = (start: number, end: number, className: HighlightTokenClass) => {
    if (end > start) ranges.push({ start, end, className })
  }
  const literals: Array<[RegExp, HighlightTokenClass]> = [
    [character, 'string'],
    [lifetime, 'type'],
    [number, 'number'],
  ]
  let previousWord = ''
  let afterDot = false
  let at = 0

  scan: while (at < code.length) {
    const spaced = match(whitespace, code, at)
    if (spaced >= 0) {
      at = spaced
      continue
    }
    const commented = match(comment, code, at)
    if (commented >= 0) {
      push(at, commented, 'comment')
      at = commented
      continue
    }

    const declares = previousWord
    const member = afterDot
    previousWord = ''
    afterDot = false

    const opened = match(stringStart, code, at)
    if (opened >= 0) {
      const end = stringEnd(code, opened)
      push(at, end, 'string')
      at = end
      continue
    }
    for (const [pattern, className] of literals) {
      const end = match(pattern, code, at)
      if (end < 0) continue
      push(at, end, className)
      at = end
      continue scan
    }

    // The `@` of `@cast` stays plain and its name reads as a function.
    if (code[at] === '@') {
      const end = match(identifier, code, at + 1)
      push(at + 1, end, 'function')
      at = end >= 0 ? end : at + 1
      continue
    }

    const wordEnd = match(identifier, code, at)
    if (wordEnd >= 0) {
      const word = code.slice(at, wordEnd)
      const contextual = CONTEXTUAL_KEYWORDS.get(word)
      const keyword = KEYWORDS.has(word) || (contextual !== undefined && match(contextual, code, wordEnd) >= 0)
      let className: HighlightTokenClass | undefined
      // A name after `fn` is the function's, even when it is spelled `drop` or `run`.
      if (declares === 'fn') className = 'function'
      else if (!member && keyword) className = 'keyword'
      else if (!member && LITERALS.has(word)) className = 'literal'
      else if (!member && primitive.test(word)) className = 'type'
      else if (DECLARATION_KEYWORDS.has(declares) || /^[A-Z]/.test(word)) className = 'type'
      else if (match(callFollows, code, wordEnd) >= 0) className = 'function'
      else if (member) className = 'property'
      if (className) push(at, wordEnd, className)
      if (className === 'keyword') previousWord = word
      at = wordEnd
      // The dotted module path after `import` stays plain, keyword-spelled segments included.
      if (previousWord === 'import') {
        importPath.lastIndex = at
        const path = importPath.exec(code)
        if (path) {
          at = importPath.lastIndex
          if (path[1]) push(at - 1, at, 'keyword')
        }
      }
      continue
    }

    const operatorEnd = match(operator, code, at)
    if (operatorEnd >= 0) {
      push(at, operatorEnd, 'operator')
      at = operatorEnd
      continue
    }

    // Brackets and separators stay plain text.
    afterDot = code[at] === '.'
    at += 1
  }
  return ranges
}

/** The Silk language definition for `createHighlighter({ languages: [silk] })`. */
export const silk: LanguageDefinition<'silk'> = {
  name: 'silk',
  tokenize,
}

export default silk
