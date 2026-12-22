from __future__ import annotations

import ast
from collections.abc import Sequence
from typing import Protocol, TypeAlias


PythonFallbackExpression: TypeAlias = ast.Attribute | ast.Constant | ast.Dict | ast.Name


class PythonMatchCaseContract(Protocol):
    """Responsibilities: _match case pattern_, _match case statements_."""

    @property
    def pattern(self) -> ast.pattern: ...

    @property
    def body(self) -> Sequence[ast.stmt]: ...


class PythonMatchContract(Protocol):
    """Responsibilities: _match subject_, _match cases_, _source location_."""

    @property
    def subject(self) -> ast.expr: ...

    @property
    def cases(self) -> Sequence[PythonMatchCaseContract]: ...

    @property
    def lineno(self) -> int: ...
