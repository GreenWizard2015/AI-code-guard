from __future__ import annotations

import ast
from typing import Protocol, TypeAlias


class PythonPositionedWriteContract(Protocol):
    """Responsibilities: _source positions_, _owner visibility_."""

    def line_number(self) -> int: ...

    def column_offset(self) -> int: ...

    def owner_name(self) -> str: ...

    def visible_at(self, node: ast.AST) -> bool: ...

    def at_or_after(self, line_number: int, column_offset: int) -> bool: ...


PythonPositionedWrites: TypeAlias = list[PythonPositionedWriteContract]
PythonPositionedWriteMap: TypeAlias = dict[str, PythonPositionedWrites]
PythonScopedOwnerMap: TypeAlias = dict[str, str]


class PythonInstanceWriteLookupContract(Protocol):
    """Responsibilities: _owner candidate state_, _source position ordering_."""

    def with_candidate(
        self,
        write: PythonPositionedWriteContract,
        node: ast.AST,
    ) -> PythonInstanceWriteLookupContract: ...

    def present(self) -> bool: ...

    def owner_name(self) -> str: ...
