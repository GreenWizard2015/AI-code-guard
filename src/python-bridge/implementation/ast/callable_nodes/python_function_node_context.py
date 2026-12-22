from __future__ import annotations

from dataclasses import dataclass

from implementation.ast.protocols import (
    PythonCallableArgumentsContract,
    PythonCallableMetricsContract,
    PythonCallableSourceSpanAnalysisContract,
    PythonCallableStatementsContract,
    PythonAstSourceAdapterProtocol,
    PythonAstTraversalAdapterProtocol,
    PythonFunctionSelectorContract,
    PythonSourceSegmentsContract,
    PythonTestAssertionDataContract,
)


@dataclass(frozen=True)
class PythonFunctionNodeContext:
    """Responsibilities: _function metadata dependencies_."""

    source_segments: PythonSourceSegmentsContract
    source_adapter: PythonAstSourceAdapterProtocol
    function_selector: PythonFunctionSelectorContract
    test_assertion_data: PythonTestAssertionDataContract
    callable_arguments: PythonCallableArgumentsContract
    callable_metrics: PythonCallableMetricsContract
    source_spans: PythonCallableSourceSpanAnalysisContract
    callable_statements: PythonCallableStatementsContract
    traversal: PythonAstTraversalAdapterProtocol
