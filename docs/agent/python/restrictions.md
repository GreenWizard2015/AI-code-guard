# Python restrictions

This is a short checklist of constructs the project linter rejects.

- Do not use `@staticmethod` helpers or `@classmethod` factories. Put behavior on an instance or
  use an explicit factory object.
- Do not put production behavior in module-level free functions. Keep behavior on domain classes;
  an entry point may contain at most one free function.
- Do not use `@property` getters, setters, or deleters; make reads and state changes explicit
  methods instead.
- Do not use `typing.cast`; correct the declared type or validate external data at its boundary
  instead.
- Do not use `SimpleNamespace`, `namedtuple`, `NamedTuple`, `TypedDict`, or `NewType` to define
  project-owned models. Use a dataclass or normal class with typed fields.
- Do not use `Any`, `typing.Any`, `typing_extensions.Any`, or `object` as a boundary type, or
  nullable/absence types such as `None`, `Optional`, `unknown`, `void`, or `never` in field,
  parameter, or return contracts. Model meaningful absence explicitly.
- Do not use tuple types as positional contracts; use named fields
  instead.
- Do not replace existing behavior or data at runtime. Inject a replacement through a protocol.
- Keep dataclasses for state. Do not add business-logic methods; special methods and
  `__post_init__` are allowed.
- A source file has one code category and one primary top-level class. A file may contain multiple
  dataclasses, but do not mix dataclasses with other code. Keep module-level type declarations in
  a dedicated `types.py` or focused type file.
- Keep tests under a root `tests/` or `__tests__/` directory and do not mix test files with
  production files in one directory.
- Use `unittest` only: tests must be methods on `unittest.TestCase` classes, not pytest functions
  or fixtures. Assert observable behavior instead of checking runtime types, and use `unittest`
  assertions instead of bare `assert` statements.
- Keep comments and docstrings in English. Other languages are allowed in string literals
  and test strings.
