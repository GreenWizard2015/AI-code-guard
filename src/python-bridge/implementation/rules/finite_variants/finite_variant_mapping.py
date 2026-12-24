from __future__ import annotations

import ast

from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonAstParentMapIndexContract,
)
from implementation.rules.finite_variants.python_finite_variant_function_types import (
    PythonFiniteVariantFunctionTypes,
)
from implementation.rules.finite_variants.python_finite_variant_index import (
    PythonFiniteVariantIndex,
)
from implementation.rules.finite_variants.python_finite_variant_mapping_protocols import (
    PythonMatchContract,
)
from implementation.rules.finite_variants.python_finite_variant_pattern_analysis import (
    PythonFiniteVariantPatternAnalysis,
)
from implementation.types import JsonObject, PythonAstParentIndex


class FiniteVariantMapping:
    """Responsibilities: _finite type mapping analysis_, _lossy fallback reporting_."""

    _tree: ast.AST
    _parents: PythonAstParentIndex
    _type_index: PythonFiniteVariantIndex
    _patterns: PythonFiniteVariantPatternAnalysis
    _function_types: PythonFiniteVariantFunctionTypes
    _node_index: PythonAstNodeIndexContract

    def _wildcard_is_lossy(
        self,
        fallback_match: PythonMatchContract,
        target_name: str,
        discriminant: str,
    ) -> bool:
        """Responsibilities: _wildcard fallback loss detection_."""
        for case in fallback_match.cases:
            match case.pattern:
                case ast.MatchAs(name=None):
                    pass
                case _:
                    continue
            match case.body:
                case [ast.Return(value=fallback)]:
                    if fallback is None:
                        return False
                    return self._expression_is_lossy(
                        fallback,
                        fallback_match.subject,
                        target_name,
                        discriminant,
                    )
                case _:
                    return False
        return False

    def _expression_is_lossy(
        self,
        fallback: ast.AST,
        subject: ast.AST,
        target_name: str,
        discriminant: str,
    ) -> bool:
        """Responsibilities: _fallback expression loss classification_."""
        match fallback:
            case ast.Dict() | ast.Attribute() | ast.Constant() | ast.Name():
                pass
            case _:
                return False
        match fallback, subject:
            case ast.Name(id=fallback_name), ast.Name(id=subject_name) if fallback_name == subject_name:
                return False
        return self._patterns.target_variant(fallback, target_name, discriminant)

    def _mapped_cases(
        self,
        cases_match: PythonMatchContract,
        source_variant_name: str,
        source_discriminant: str,
    ) -> set[str]:
        """Responsibilities: _finite source case collection_."""
        mapped: set[str] = set()
        for case in cases_match.cases:
            mapped.add(
                self._patterns.case_member(
                    case,
                    source_variant_name,
                    source_discriminant,
                ),
            )
        return mapped

    def _known_mapping_types(
        self,
        source_type_name: str,
        target_type_name: str,
    ) -> bool:
        """Responsibilities: _variant mapping_."""
        if not source_type_name:
            return False
        if not self.supports_type(source_type_name):
            return False
        return self.supports_type(target_type_name)

    def _has_unmapped_source(
        self,
        coverage_match: PythonMatchContract,
        source_variant_name: str,
    ) -> bool:
        """Responsibilities: _source variant coverage validation_."""
        source_variant = self._type_index.variant(source_variant_name)
        discriminant = source_variant.discriminant()
        source_members = source_variant.members()
        mapped_cases = self._mapped_cases(
            coverage_match,
            source_variant_name,
            discriminant,
        )
        mapped_cases.intersection_update(source_members)
        if not mapped_cases:
            return False
        return not source_members.issubset(mapped_cases)

    def _incomplete_mapping(
        self,
        candidate_match: PythonMatchContract,
        result_variant_name: str,
    ) -> bool:
        """Responsibilities: _finite mapping completeness_."""
        source_variant_name = self._function_types.source_type(candidate_match)
        if not self._known_mapping_types(source_variant_name, result_variant_name):
            return False
        target_discriminant = self._type_index.variant(
            result_variant_name,
        ).discriminant()
        if not self._wildcard_is_lossy(
            candidate_match,
            result_variant_name,
            target_discriminant,
        ):
            return False
        return self._has_unmapped_source(candidate_match, source_variant_name)

    def _append_match(
        self,
        reported_match: PythonMatchContract,
        issues: list[JsonObject],
    ) -> None:
        """Responsibilities: _lossy finite mapping diagnostics_."""
        result_variant_name = self._function_types.target_type(reported_match)
        if not result_variant_name:
            return
        if self._incomplete_mapping(reported_match, result_variant_name):
            issues.append(
                {
                    "line": reported_match.lineno - 1,
                    "kind": "finite-variant-mapping-is-incomplete",
                },
            )

    def __init__(
        self,
        tree: ast.AST,
        node_index: PythonAstNodeIndexContract,
        parent_maps: PythonAstParentMapIndexContract,
    ) -> None:
        """Responsibilities: _source index ownership_."""
        self._tree = tree
        self._node_index = node_index
        self._parents = parent_maps.parent_map(tree)
        self._type_index = PythonFiniteVariantIndex(node_index)
        self._patterns = PythonFiniteVariantPatternAnalysis(self._type_index)
        self._function_types = PythonFiniteVariantFunctionTypes(tree, self._parents)

    def prepare(self) -> None:
        """Responsibilities: _finite type index construction_."""
        self._type_index.add_source(self._tree)

    def supports_type(self, name: str) -> bool:
        """Responsibilities: _finite type availability_."""
        variant = self._type_index.variant(name)
        if not variant.supports():
            return False
        return variant.member_count() > 0

    def issues(self) -> list[JsonObject]:
        """Responsibilities: _finite variant mapping diagnostics_."""
        issues: list[JsonObject] = []
        for node in self._node_index.nodes(self._tree):
            match node:
                case ast.Match():
                    self._append_match(node, issues)
        return issues
