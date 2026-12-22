from __future__ import annotations

import ast

from implementation.protocols import (
    PythonFiniteVariantIndexContract,
)
from implementation.rules.finite_variants.python_finite_variant_mapping_protocols import (
    PythonMatchCaseContract,
    PythonFallbackExpression,
)


class PythonFiniteVariantPatternAnalysis:
    """Responsibilities: _variant pattern extraction_, _fallback target verification_."""

    _type_index: PythonFiniteVariantIndexContract

    def _mapping_member(
        self,
        pattern: ast.MatchMapping,
        source_discriminant: str,
    ) -> str:
        """Responsibilities: _tagged source case extraction_."""
        for key, value_pattern in zip(pattern.keys, pattern.patterns, strict=False):
            match key, value_pattern:
                case ast.Constant(value=key_name), ast.MatchValue(value=ast.Constant(value=str() as tag)):
                    if key_name == source_discriminant:
                        return tag
        return ""

    def _literal_member(self, pattern: ast.MatchValue, source: str) -> str:
        """Responsibilities: _source value case extraction_."""
        value = pattern.value
        match value:
            case ast.Constant(value=str() as tag):
                return tag
            case ast.Attribute(value=ast.Name(id=source_name), attr=member) if source_name == source:
                return member
            case _:
                return ""

    def _target_tag(self, value: ast.Dict, target_discriminant: str) -> str:
        """Responsibilities: _target tagged value extraction_."""
        for key, item in zip(value.keys, value.values, strict=False):
            match key, item:
                case ast.Constant(value=key_name), ast.Constant(value=str() as tag):
                    if key_name == target_discriminant:
                        return tag
        return ""

    def __init__(self, type_index: PythonFiniteVariantIndexContract) -> None:
        """Responsibilities: _pattern analysis dependency ownership_."""
        self._type_index = type_index

    def case_member(
        self,
        source_case: PythonMatchCaseContract,
        source_type_name: str,
        source_discriminant: str,
    ) -> str:
        """Responsibilities: _source case identity resolution_."""
        pattern = source_case.pattern
        match pattern:
            case ast.MatchMapping():
                return self._mapping_member(pattern, source_discriminant)
            case ast.MatchValue():
                return self._literal_member(pattern, source_type_name)
            case _:
                return ""

    def target_variant(
        self,
        value: PythonFallbackExpression,
        target_type_name: str,
        target_discriminant: str,
    ) -> bool:
        """Responsibilities: _fallback target identity verification_."""
        variant = self._type_index.variant(target_type_name)
        match value:
            case ast.Dict() if target_discriminant:
                target_member = self._target_tag(value, target_discriminant)
                return variant.member_present(target_member)
            case ast.Attribute(value=ast.Name(id=type_name), attr=member) if type_name == target_type_name:
                return variant.member_present(member)
            case ast.Constant(value=str() as member):
                return variant.member_present(member)
            case _:
                return False
