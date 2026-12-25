# silk-lang

## 0.2.0

### Minor Changes

- 965a837: Highlight the language of the new Silk compiler, in both the Shiki grammar and the TanStack tokenizer. That covers `var`, `try`, `unsafe`, `static if`, `owned struct`, `dyn`, `test` blocks, `import c`, intrinsics such as `@cast<u32>(x)`, block comments, C style number suffixes and the full operator set. Syntax that only the old compiler had is gone: raw, byte and triple-quoted strings, durations, `#Role` markers, and `service`, `role`, `tuple` and `param` declarations.

## 0.1.1

### Patch Changes

- 3618038: Highlight directives such as `@inlineAlways` and `@foreign(...)`, which replace `with` clauses, and the `#Role` marker on reference types, in both the Shiki grammar and the TanStack tokenizer.

## 0.1.0

### Minor Changes

- e00d524: First release: Silk highlighting for Shiki (`silk-lang/shiki`) and TanStack Highlight
  (`silk-lang/tanstack`), plus the TextMate grammar (`silk-lang/silk.tmLanguage.json`).
