from __future__ import annotations

import ast
from dataclasses import dataclass

from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol, PythonAstNodeIndexContract
from implementation.references.protocols import PythonReferenceAliasesContract
from implementation.types import PythonClassFieldMap


@dataclass(frozen=True)
class UndefinedCheckStateOptions:
    """Responsibilities: _undefined-check state dependencies_."""

    bindings: dict[str, ast.expr]
    fields: PythonClassFieldMap
    assignment_aliases: PythonReferenceAliasesContract
    node_index: PythonAstNodeIndexContract
    node_factory: PythonAstNodeFactoryAdapterProtocol
