from __future__ import annotations

import ast
from collections.abc import Iterator
from contextlib import contextmanager

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.imports.python_ast_parent_map_index import PythonAstParentMapIndex
from implementation.ast.protocols import PythonAstParentMapIndexContract
from implementation.ast.protocols import PythonTestOrderDependencyContract
from implementation.ast.python_export_declaration_rules import PythonExportDeclarationRules
from implementation.rules.coding_issues.assemblies.python_global_collection_issue_assembly import (
    PythonGlobalCollectionIssueAssembly,
)
from implementation.rules.coding_issues.assemblies.python_global_state_issue_assembly import (
    PythonGlobalStateIssueAssembly,
)
from implementation.rules.coding_issues.python_default_parameter_issues import PythonDefaultParameterIssues
from implementation.rules.coding_issues.primary_rule_protocols import PythonPrimaryRulesContract
from implementation.rules.coding_issues.protocols import PythonGlobalCodingIssueOptionsContract
from implementation.rules.constants import GLOBAL_ISSUES_PREFIX
from implementation.rules.protocols import (
    PythonCodingIssueComponentContextContract,
    PythonGlobalCollectionIssueAssemblyContract,
    PythonGlobalStateIssueAssemblyContract,
)
from implementation.rules.type_rule_protocols import PythonUnboundedTypeRulesContract
from implementation.types import CallablePythonRuleStage, JsonObject


class PythonGlobalCodingIssueComponents:
    """Responsibilities: _module rule collection_, _global rule collection_."""

    _context: PythonCodingIssueComponentContextContract
    _test_order_dependency: PythonTestOrderDependencyContract
    _unbounded_type_rules: PythonUnboundedTypeRulesContract
    _global_collection_assembly: PythonGlobalCollectionIssueAssemblyContract
    _global_state_assembly: PythonGlobalStateIssueAssemblyContract
    _phase_timings: dict[str, float]
    _primary_branch_count: CallablePythonRuleStage
    _performance_counter: PythonTimeAdapterProtocol
    _parent_maps: PythonAstParentMapIndexContract

    @contextmanager
    def _measure_phase(self, name: str) -> Iterator[None]:
        """Responsibilities: _global rule analysis timing_."""
        started = self._performance_counter.perf_counter()
        try:
            yield
        finally:
            self._phase_timings.update({name: self._performance_counter.elapsed_milliseconds(started)})

    def _module_declaration_issues(self, tree: ast.Module) -> list[JsonObject]:
        """Responsibilities: _module scopes_, _module declarations_."""
        issues: list[JsonObject] = []
        default_parameter = PythonDefaultParameterIssues(tree, self._context.source().node_index)
        with self._measure_phase("rule.complex-default-parameter"):
            issues.extend(default_parameter.issues())
        with self._measure_phase("rule.test-order-dependency"):
            issues.extend(self._test_order_dependency.issues())
        with self._measure_phase("rule.callable-branch-count"):
            issues.extend(self._primary_branch_count(tree))
        export_rules = PythonExportDeclarationRules(tree, self._context.source().node_index)
        with self._measure_phase("rule.python-all-list-assignment"):
            issues.extend(export_rules.issues())
        return issues

    def _append_global_timings(self, timings: dict[str, float]) -> None:
        """Responsibilities: _global phase timing aggregation_."""
        for name, duration_ms in timings.items():
            if name.startswith("rule."):
                timing_name = name
            else:
                timing_name = f"{GLOBAL_ISSUES_PREFIX}{name}"
            self._phase_timings.update({timing_name: duration_ms})

    def __init__(
        self,
        context: PythonCodingIssueComponentContextContract,
        primary: PythonPrimaryRulesContract,
        options: PythonGlobalCodingIssueOptionsContract,
    ) -> None:
        """Responsibilities: _global issue dependency setup_."""
        self._context = context
        self._parent_maps = PythonAstParentMapIndex(context.source().node_index)
        self._test_order_dependency = options.test_order_dependency
        self._unbounded_type_rules = options.unbounded_type_rules
        self._global_collection_assembly = PythonGlobalCollectionIssueAssembly(
            context,
            options.binding_index,
            self._parent_maps,
        )
        self._global_state_assembly = PythonGlobalStateIssueAssembly(context)
        self._phase_timings = options.phase_timings
        self._primary_branch_count = primary.branch_count_issues
        self._performance_counter = context.performance_counter()

    def module_type_issues(self, tree: ast.Module) -> list[JsonObject]:
        """Responsibilities: _module type diagnostics_."""
        with self._measure_phase("rule.unbounded-type"):
            issues = self._unbounded_type_rules.issues()
        issues.extend(self._module_declaration_issues(tree))
        return issues

    def global_rule_issues(self) -> list[JsonObject]:
        """Responsibilities: _global rule aggregation_."""
        issues: list[JsonObject] = []
        with self._measure_phase("global-issues.collections"):
            issues.extend(self._global_collection_assembly.collection_issues())
        with self._measure_phase("global-issues.state"):
            issues.extend(self._global_state_assembly.state_issues())
        self._append_global_timings(self._global_collection_assembly.timings_data())
        self._append_global_timings(self._global_state_assembly.timings_data())
        return issues
