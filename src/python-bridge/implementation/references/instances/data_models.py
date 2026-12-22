from __future__ import annotations

from dataclasses import dataclass

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.references.protocols import (
    PythonAnnotatedInstanceBindingsContract,
    PythonInstanceBindingSourceContract,
    PythonInstanceOwnerContract,
    PythonReferenceContextContract,
)


@dataclass(frozen=True)
class PythonInstanceBindingAnalysisOptions:
    """Responsibilities: _instance binding analysis dependencies_."""

    source: PythonInstanceBindingSourceContract
    context: PythonReferenceContextContract
    owner_resolver: PythonInstanceOwnerContract
    annotated_bindings: PythonAnnotatedInstanceBindingsContract
    ast_module_adapter: PythonAstTraversalAdapterProtocol
