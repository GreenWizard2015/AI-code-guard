from __future__ import annotations

import ast
from collections.abc import Iterator
from contextlib import contextmanager

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.protocols import PythonAstParentMapIndexContract
from implementation.rules.call_analysis.concrete_collaborator_creation import ConcreteCollaboratorCreation
from implementation.rules.coding_issues.assemblies.python_constructor_call_scope import PythonConstructorCallScope
from implementation.rules.coding_issues.assemblies.python_hidden_global_state_rules import PythonHiddenGlobalStateRules
from implementation.rules.coding_issues.assemblies.python_patch_alias_index import PythonPatchAliasIndex
from implementation.rules.coding_issues.assemblies.python_runtime_patching import PythonRuntimePatching
from implementation.rules.coding_issues.data_models import PythonConstructorCallScopeOptions
from implementation.rules.finite_variants.finite_variant_mapping import FiniteVariantMapping
from implementation.rules.constants import PYTHON_MODULE_TREE_REQUIRED_MESSAGE
from implementation.rules.protocols import (
    PythonCodingIssueComponentContextContract,
    PythonNameBindingIndexContract,
)
from implementation.types import JsonObject


class PythonGlobalCollectionIssueAssembly:
    """Responsibilities: _collection rule analysis_, _collection timing_."""

    _context: PythonCodingIssueComponentContextContract
    _binding_index: PythonNameBindingIndexContract
    _performance_counter: PythonTimeAdapterProtocol
    _parent_maps: PythonAstParentMapIndexContract
    _timings: dict[str, float]

    @contextmanager
    def _measure(self, name: str) -> Iterator[None]:
        """Responsibilities: _collection rule stage timing_."""
        started = self._performance_counter.perf_counter()
        try:
            yield
        finally:
            self._timings.update({name: self._performance_counter.elapsed_milliseconds(started)})

    def _module_tree(self) -> ast.Module:
        """Responsibilities: _module syntax access_."""
        tree = self._context.source().tree
        match tree:
            case ast.Module():
                return tree
            case _:
                raise TypeError(PYTHON_MODULE_TREE_REQUIRED_MESSAGE)

    def _finite_variant_issues(self) -> list[JsonObject]:
        """Responsibilities: _finite variant issue collection_."""
        with self._measure("rule.finite-variant-mapping-is-incomplete"):
            with self._measure("rule.finite-variant-mapping-is-incomplete.prepare"):
                finite_variant = FiniteVariantMapping(
                    self._module_tree(),
                    self._context.source().node_index,
                    self._parent_maps,
                )
                finite_variant.prepare()
            with self._measure("rule.finite-variant-mapping-is-incomplete.analysis"):
                return finite_variant.issues()

    def _collaborator_creation_issues(self) -> list[JsonObject]:
        """Responsibilities: _concrete collaborator issue collection_."""
        with self._measure("rule.concrete-collaborator-created-per-operation"):
            with self._measure("rule.concrete-collaborator-created-per-operation.prepare"):
                collaborator_creation = ConcreteCollaboratorCreation(
                    self._module_tree(),
                    self._context.source().node_index,
                    self._parent_maps,
                    self._binding_index,
                )
                collaborator_creation.prepare()
            with self._measure("rule.concrete-collaborator-created-per-operation.analysis"):
                return collaborator_creation.issues()

    def _hidden_global_state(self) -> list[JsonObject]:
        """Responsibilities: _global state analysis_."""
        with self._measure("rule.hidden-global-state"):
            rule = PythonHiddenGlobalStateRules(self._context.source().node_index)
            return rule.issues(self._module_tree())

    def _runtime_patching_issues(self) -> list[JsonObject]:
        """Responsibilities: _runtime patch issue collection_."""
        with self._measure("rule.runtime-patching"):
            with self._measure("rule.runtime-patching.prepare"):
                runtime_patching = PythonRuntimePatching(
                    self._module_tree(),
                    self._context.source().node_index,
                    PythonPatchAliasIndex(),
                )
            with self._measure("rule.runtime-patching.analysis"):
                return runtime_patching.issues()

    def _constructor_call_candidates(self) -> list[JsonObject]:
        """Responsibilities: _constructor call candidate analysis_."""
        tree = self._module_tree()
        parents = self._parent_maps.parent_map(tree)
        try:
            self._binding_index.index_tree()
            scope = PythonConstructorCallScope(
                PythonConstructorCallScopeOptions(
                    tree=tree,
                    node_index=self._context.source().node_index,
                    binding_index=self._binding_index,
                    parents=parents,
                    source_adapter=self._context.ast_adapters().source,
                ),
            )
            return scope.candidates()
        finally:
            parents.clear()

    def __init__(
        self,
        context: PythonCodingIssueComponentContextContract,
        binding_index: PythonNameBindingIndexContract,
        parent_maps: PythonAstParentMapIndexContract,
    ) -> None:
        """Responsibilities: _collection analysis dependencies_."""
        self._context = context
        self._binding_index = binding_index
        self._performance_counter = context.performance_counter()
        self._parent_maps = parent_maps
        self._timings = {}

    def collection_issues(self) -> list[JsonObject]:
        """Responsibilities: _collection rule diagnostics_."""
        issues = self._finite_variant_issues()
        issues.extend(self._collaborator_creation_issues())
        issues.extend(self._hidden_global_state())
        issues.extend(self._runtime_patching_issues())
        issues.extend(self._constructor_call_candidates())
        return issues

    def timings_data(self) -> dict[str, float]:
        """Responsibilities: _collection timing access_."""
        return dict(self._timings.items())
