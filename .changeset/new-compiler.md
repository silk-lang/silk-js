---
"silk-lang": minor
---

Highlight the language of the new Silk compiler, in both the Shiki grammar and the TanStack tokenizer. That covers `var`, `try`, `unsafe`, `static if`, `owned struct`, `dyn`, `test` blocks, `import c`, intrinsics such as `@cast<u32>(x)`, block comments, C style number suffixes and the full operator set. Syntax that only the old compiler had is gone: raw, byte and triple-quoted strings, durations, `#Role` markers, and `service`, `role`, `tuple` and `param` declarations.
