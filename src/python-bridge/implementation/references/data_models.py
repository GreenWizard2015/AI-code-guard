from __future__ import annotations

import ast
from dataclasses import dataclass, field
from typing import TYPE_CHECKING

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.references.alias_types import AssignmentAliasCache, TreeAliasCache
from implementation.types import JsonObject

if TYPE_CHECKING:
    from implementation.references.protocols import (
        PythonAnnotationResolverContract,
        PythonReferenceCollectorOptionsContract,
        PythonCallReturnsContract,
        PythonCallReturnStateContract,
        PythonReferenceStateContract,
    )


@dataclass(frozen=True)
class PythonContainerItemRequest:
    """Responsibilities: _container item lookup expression_, _lookup key_."""

    expression: ast.AST
    key: str


@dataclass(frozen=True)
class PythonReferenceCollectorOptions:
    """Responsibilities: _reference collector dependency bundle_."""

    tree: ast.Module
    call_returns: PythonCallReturnsContract
    node_index: PythonAstNodeIndexContract
    call_return_state: PythonCallReturnStateContract
    state: PythonReferenceStateContract


@dataclass
class PythonReferenceAliasState:
    """Responsibilities: _alias records_, _resolution and collection caches_."""

    aliases: list[JsonObject] = field(default_factory=list)
    alias_index: dict[str, str] = field(default_factory=dict)
    resolved_aliases: dict[str, str] = field(default_factory=dict)
    assignment_cache: AssignmentAliasCache = field(default_factory=dict)
    tree_cache: TreeAliasCache = field(default_factory=dict)


@dataclass(frozen=True)
class PythonInstanceBindingSource:
    """Responsibilities: _source binding identity_."""

    node: ast.AST
    owner: str
    annotation_resolver: PythonAnnotationResolverContract


