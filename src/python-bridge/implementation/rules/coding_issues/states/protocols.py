from __future__ import annotations

import ast
from typing import Protocol

from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol, PythonAstNodeIndexContract
from implementation.references.protocols import PythonReferenceAliasesContract
from implementation.types import PythonClassFieldMap


class UndefinedCheckStateOptionsContract(Protocol):
    """Responsibilities: _undefined-check state dependency contract_."""

    @property
    def bindings(self) -> dict[str, ast.expr]: ...

    @property
    def fields(self) -> PythonClassFieldMap: ...

    @property
    def assignment_aliases(self) -> PythonReferenceAliasesContract: ...

    @property
    def node_index(self) -> PythonAstNodeIndexContract: ...

    @property
    def node_factory(self) -> PythonAstNodeFactoryAdapterProtocol: ...
