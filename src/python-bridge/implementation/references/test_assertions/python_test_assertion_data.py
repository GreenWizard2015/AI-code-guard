from __future__ import annotations

import ast

from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonCallableSourceSpanAnalysisContract,
    PythonTestAssertionAliasesContract,
)
from implementation.references.protocols import (
    PythonContainerAliasesContract,
    PythonContainerKeysContract,
    PythonContainerValuesContract,
    PythonReferenceAliasesContract,
)
from implementation.references.test_assertions.data_models import PythonTestAssertionAliasOptions
from implementation.references.test_assertions.python_callable_test_assertions import (
    PythonCallableTestAssertions,
)
from implementation.references.test_assertions.python_test_assertion_aliases import PythonTestAssertionAliases
from implementation.types import JsonObject, PythonCallableAstNode


class PythonTestAssertionData:
    """Responsibilities: _assertion metadata collection_, _assertion alias construction_."""

    def __init__(
        self,
        node_index: PythonAstNodeIndexContract,
        container_aliases: PythonContainerAliasesContract,
        assignment_aliases: PythonReferenceAliasesContract,
    ) -> None:
        """Responsibilities: _initialization test assertion dependencies_."""
        self._node_index: PythonAstNodeIndexContract = node_index
        self._container_aliases: PythonContainerAliasesContract = container_aliases
        self._container_keys: PythonContainerKeysContract = container_aliases.container_keys()
        self._container_values: PythonContainerValuesContract = container_aliases.container_values()
        self._assignment_aliases: PythonReferenceAliasesContract = assignment_aliases

    def collect(
        self,
        node: PythonCallableAstNode,
        source_span_analysis: PythonCallableSourceSpanAnalysisContract,
    ) -> JsonObject:
        """Responsibilities: _collection assertion test-ending metadata_."""
        assertion_aliases = self.assertion_aliases(node)
        assertions = PythonCallableTestAssertions(
            node,
            self._node_index,
            assertion_aliases,
        )
        return {
            "has_unittest_assertion": assertions.unittest_assertion_present(),
            "unittest_assertion_alias": assertions.assertion_aliases().assertion_alias_present(),
            "unittest_exception_only": assertions.exception_only_assertion(),
            "test_exception_bypass": assertions.exception_bypass(),
            "unittest_ending_valid": assertions.valid_assertion_ending(
                source_span_analysis,
            ),
            "unittest_assertion_count": assertions.assertion_count(source_span_analysis),
        }

    def assertion_aliases(self, node: ast.AST) -> PythonTestAssertionAliasesContract:
        """Responsibilities: _assertion alias resolution_."""
        return PythonTestAssertionAliases(
            PythonTestAssertionAliasOptions(
                node,
                self._node_index,
                self._container_aliases,
                self._container_keys,
                self._container_values,
                self._assignment_aliases,
            ),
        )
