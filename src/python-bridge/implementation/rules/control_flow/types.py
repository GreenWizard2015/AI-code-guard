from __future__ import annotations

import ast
from typing import TYPE_CHECKING, Protocol

from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
)

if TYPE_CHECKING:
    import ast
    from implementation.types import JsonObject
    from implementation.ast.protocols import PythonSubtestAliasesContract
    from implementation.references.decorator_protocols import PythonPropertyDecoratorContract
    from implementation.references.protocols import PythonContainerKeysContract


class PythonTestIssueStagesContract(Protocol):
    """Responsibilities: _test issue-stage operations_."""

    def test_body_issues(self, body: list[ast.stmt]) -> list[JsonObject]: ...


class PythonCodingIssueStagesOptionsContract(Protocol):
    """Responsibilities: _coding issue stage inputs_."""

    @property
    def container_keys(self) -> PythonContainerKeysContract: ...

    @property
    def python_decorator_rules(self) -> PythonPropertyDecoratorContract: ...

    @property
    def subtest_aliases(self) -> PythonSubtestAliasesContract: ...

    @property
    def node_index(self) -> PythonAstNodeIndexContract: ...

    @property
    def test_stages(self) -> PythonTestIssueStagesContract: ...


