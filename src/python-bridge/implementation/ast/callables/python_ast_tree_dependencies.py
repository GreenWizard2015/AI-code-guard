from __future__ import annotations

import ast

from implementation.ast.callables.callable_statements import CallableStatements
from implementation.ast.callables.callable_analysis.callable_source_span_analysis import CallableSourceSpanAnalysis
from implementation.ast.callables.python_scoped_type_aliases import PythonScopedTypeAliases
from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonAstSourceAdapterProtocol,
    PythonCallableSourceSpanAnalysisContract,
    PythonCallableStatementsContract,
    PythonModuleConstantSpansContract,
)
from implementation.ast.type_declarations.python_module_constant_spans import (
    PythonModuleConstantSpans,
)
from implementation.references.protocols import PythonScopedTypeAliasesContract


class PythonAstTreeDependencies:
    """Responsibilities: _AST service assembly_, _tree dependency access_."""

    _source_adapter: PythonAstSourceAdapterProtocol

    def __init__(
        self,
        tree: ast.Module,
        node_index: PythonAstNodeIndexContract,
        source_adapter: PythonAstSourceAdapterProtocol,
    ) -> None:
        """Responsibilities: _tree dependency initialization_."""
        self._source_adapter = source_adapter
        self._callable_statements: PythonCallableStatementsContract = CallableStatements(node_index)
        self._source_span_analysis: PythonCallableSourceSpanAnalysisContract = CallableSourceSpanAnalysis(node_index)
        self._type_aliases: PythonScopedTypeAliasesContract = PythonScopedTypeAliases(
            tree,
            node_index,
            source_adapter,
        )
        self._module_constants: PythonModuleConstantSpansContract = PythonModuleConstantSpans(
            tree,
            node_index,
            source_adapter,
        )

    def callable_statements(self) -> PythonCallableStatementsContract:
        """Responsibilities: _callable statement access_."""
        return self._callable_statements

    def source_span_analysis(self) -> PythonCallableSourceSpanAnalysisContract:
        """Responsibilities: _callable source span analysis_."""
        return self._source_span_analysis

    def type_aliases(self) -> PythonScopedTypeAliasesContract:
        """Responsibilities: _type alias access_."""
        return self._type_aliases

    def source_adapter(self) -> PythonAstSourceAdapterProtocol:
        """Responsibilities: _tree source representation access_."""
        return self._source_adapter

    def module_constants(self) -> PythonModuleConstantSpansContract:
        """Responsibilities: _module constant access_."""
        return self._module_constants
