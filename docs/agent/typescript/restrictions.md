# TypeScript restrictions

This is a short checklist of constructs the project linter rejects.

- Do not declare static methods or static fields. Put behavior on an instance and state on its
  owning object.
- Do not put production behavior in module-level free functions. Keep behavior on domain classes;
  an entry point may contain at most one free function.
- Do not use `get` or `set` accessors, including getters in interfaces; use named methods
  instead.
- Do not use type assertions such as `value as Type` or `<Type>value`. `as const` is allowed
  for literal inference.
- Do not use `any`, `unknown`, or `object` as a boundary type, or nullable/absence types such as
  `null`, `undefined`, `void`, or `never` in field, parameter, or return contracts. Model
  meaningful absence explicitly.
- Do not use tuple types as positional contracts; use named fields
  instead.
- Do not replace existing behavior or data at runtime. Inject a replacement through a contract.
- Keep tests under a root `tests/` or `__tests__/` directory and do not mix test files with
  production files in one directory.
- Keep one primary top-level class per file, including test files. Keep module-level type
  declarations separate from implementation in a dedicated `types.ts` or focused type file.
- In each Jest test file, use one flat top-level `describe`; do not nest suites, and put every
  `test` or `it` inside it. Assert observable behavior instead of checking runtime types.
- Keep comments and documentation in English. Other languages are allowed in string literals
  and test strings.
