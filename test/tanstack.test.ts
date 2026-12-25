import { describe, expect, test } from 'bun:test'
import { createHighlighter } from '@tanstack/highlight/core'
import { silk, tokenize } from '../src/tanstack.ts'
import { fixtures } from './fixtures.ts'

function classesOf(code: string): Array<[string, string]> {
  return tokenize(code).map((range) => [code.slice(range.start, range.end), range.className])
}

describe('ranges', () => {
  for (const { name, code } of fixtures) {
    test(`${name} has ordered, non-overlapping ranges`, () => {
      let previous = 0
      for (const range of tokenize(code)) {
        expect(range.start).toBeGreaterThanOrEqual(previous)
        expect(range.end).toBeGreaterThan(range.start)
        expect(range.end).toBeLessThanOrEqual(code.length)
        previous = range.end
      }
    })
  }
})

describe('highlighter', () => {
  const highlighter = createHighlighter({ languages: [silk] })

  for (const { name, code } of fixtures) {
    test(`${name} reconstructs its source`, () => {
      const result = highlighter.tokenize(code, { lang: 'silk' })
      expect(result.lang).toBe('silk')
      expect(result.tokens.map((token) => token.value).join('')).toBe(code)
    })
  }

  test('renders HTML', () => {
    expect(highlighter.highlightToHtml('fn main() -> i32 { return 0 }', { lang: 'silk' })).toContain('keyword')
  })
})

describe('tokens', () => {
  test('declarations, types and calls', () => {
    expect(classesOf('pub effect fn parse(state: &mut State) -> u32 ! ParseError { return run inner<u8>(state) }')).toEqual([
      ['pub', 'keyword'],
      ['effect', 'keyword'],
      ['fn', 'keyword'],
      ['parse', 'function'],
      ['&', 'operator'],
      ['mut', 'keyword'],
      ['State', 'type'],
      ['->', 'operator'],
      ['u32', 'type'],
      ['!', 'operator'],
      ['ParseError', 'type'],
      ['return', 'keyword'],
      ['run', 'keyword'],
      ['inner', 'function'],
      ['<', 'operator'],
      ['u8', 'type'],
      ['>', 'operator'],
    ])
  })

  test('a comparison is not a call with type arguments', () => {
    expect(classesOf('a < b && c > (d)').map(([, className]) => className)).toEqual(['operator', 'operator', 'operator'])
  })

  test('intrinsics', () => {
    expect(classesOf('@cast<u32>(x)')).toEqual([
      ['cast', 'function'],
      ['<', 'operator'],
      ['u32', 'type'],
      ['>', 'operator'],
    ])
  })

  test('contextual words are keywords only where the parser reads them so', () => {
    const keywords = (code: string) =>
      classesOf(code)
        .filter(([, className]) => className === 'keyword')
        .map(([text]) => text)
    expect(keywords('test "adds" {}')).toEqual(['test'])
    expect(keywords('test import std.testing { expectTrue }')).toEqual(['test', 'import'])
    expect(keywords('pub owned struct Doc {}')).toEqual(['pub', 'owned', 'struct'])
    expect(keywords('ambient interface Logger {}')).toEqual(['ambient', 'interface'])
    expect(keywords('static for (f in Type.fields<T>()) {}')).toEqual(['static', 'for', 'in'])
    expect(keywords('w: &mut dyn Writer')).toEqual(['mut', 'dyn'])
    expect(keywords('move |x| x')).toEqual(['move'])
    expect(keywords('fail .Timeout')).toEqual(['fail'])
    expect(keywords('test = type, run: send(fail), in + move')).toEqual([])
    expect(keywords('drop(value) once service role tuple')).toEqual([])
  })

  test('member names are never keywords, primitives or literals', () => {
    expect(classesOf('info.type p.match(x) .default = 1 .Some 0..len')).toEqual([
      ['type', 'property'],
      ['match', 'function'],
      ['default', 'property'],
      ['=', 'operator'],
      ['1', 'number'],
      ['Some', 'type'],
      ['0', 'number'],
      ['..', 'operator'],
    ])
  })

  test('numbers', () => {
    const numbers = ["0xFFu8", "1'000", '1e-5', '2.5f', '10usize', '1.5e+3']
    expect(classesOf(numbers.join(' '))).toEqual(numbers.map((text) => [text, 'number']))
    expect(classesOf('0..10')).toEqual([
      ['0', 'number'],
      ['..', 'operator'],
      ['10', 'number'],
    ])
  })

  test('comments', () => {
    expect(classesOf('/// doc\n/* a\n// b */ 1 // end')).toEqual([
      ['/// doc', 'comment'],
      ['/* a\n// b */', 'comment'],
      ['1', 'number'],
      ['// end', 'comment'],
    ])
    expect(classesOf('/* open\nfn')).toEqual([['/* open\nfn', 'comment']])
  })

  test('string and character literals', () => {
    const literals = ['"q\\"x"', 'u8"x"', "'c'", "'\\''", "'\\x1b'", "'\"'"]
    expect(classesOf(literals.join(' '))).toEqual(literals.map((text) => [text, 'string']))
  })

  test('an unclosed string stops at the line break', () => {
    expect(classesOf('"open\nfn f')).toEqual([
      ['"open', 'string'],
      ['fn', 'keyword'],
      ['f', 'function'],
    ])
  })

  test('a megabyte string is one token', () => {
    const literal = `"${'\\x00'.repeat(250_000)}"`
    expect(tokenize(literal)).toEqual([{ start: 0, end: literal.length, className: 'string' }])
  })

  test('lifetimes are not character literals', () => {
    expect(classesOf("fn f<'a>(x: str<'a>, y: &'a u8)")).toEqual([
      ['fn', 'keyword'],
      ['f', 'function'],
      ['<', 'operator'],
      ["'a", 'type'],
      ['>', 'operator'],
      ['str', 'type'],
      ['<', 'operator'],
      ["'a", 'type'],
      ['>', 'operator'],
      ['&', 'operator'],
      ["'a", 'type'],
      ['u8', 'type'],
    ])
  })

  test('import paths stay plain, like the TextMate grammar', () => {
    expect(classesOf('import std.fs.type as types { Vec }\nimport c "lib.h" as lib')).toEqual([
      ['import', 'keyword'],
      ['as', 'keyword'],
      ['Vec', 'type'],
      ['import', 'keyword'],
      ['c', 'keyword'],
      ['"lib.h"', 'string'],
      ['as', 'keyword'],
    ])
  })
})
