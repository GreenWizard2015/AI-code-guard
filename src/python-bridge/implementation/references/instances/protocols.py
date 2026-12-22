from __future__ import annotations

from typing import TYPE_CHECKING, Protocol

if TYPE_CHECKING:
    from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
    from implementation.references.protocols import (
        PythonAnnotatedInstanceBindingsContract,
        PythonInstanceBindingSourceContract,
        PythonInstanceOwnerContract,
        PythonReferenceContextContract,
    )


class PythonInstanceBindingAnalysisOptionsContract(Protocol):
    """Responsibilities: _instance binding analysis dependencies_."""

    @property
    def source(self) -> PythonInstanceBindingSourceContract: ...

    @property
    def context(self) -> PythonReferenceContextContract: ...

    @property
    def owner_resolver(self) -> PythonInstanceOwnerContract: ...

    @property
    def annotated_bindings(self) -> PythonAnnotatedInstanceBindingsContract: ...

    @property
    def ast_module_adapter(self) -> PythonAstTraversalAdapterProtocol: ...
