from __future__ import annotations

import ast

from implementation.ast.callables.python_coding_issue_collector import (
    PythonCodingIssueCollector,
)
from python_perf_counter_adapter import PythonPerfCounterAdapter
from implementation.ast.data_models import PythonAstAdapterSet
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_source_adapter import PythonAstSourceAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.rules.call_analysis.python_name_binding_index import (
    PythonNameBindingIndex,
)
from implementation.rules.coding_issues.python_coding_issue_component_context import (
    PythonCodingIssueComponentContext,
)
from implementation.rules.coding_issues.python_coding_issue_components import (
    PythonCodingIssueComponents,
)
from implementation.rules.coding_issues.python_coding_issue_primary_rules import (
    PythonCodingIssuePrimaryRules,
)
from implementation.rules.python_syntax.python_primary_type_assembly import (
    PythonPrimaryTypeAssembly,
)
from implementation.rules.type_rules.python_type_cast_issues import PythonTypeCastIssues
from python_collector_fixture_factory import PythonCollectorFixtureOptionsFactory


class PythonCollectorFixture:
    """Responsibilities: _collector fixture setup_, _collector instance construction_."""

    """Responsibilities: _Python coding collector fixtures_."""

    _options_factory: PythonCollectorFixtureOptionsFactory
    _ast_adapters: PythonAstAdapterSet

    def __init__(self) -> None:
        """Responsibilities: _collector fixture initialization_."""
        self._options_factory: PythonCollectorFixtureOptionsFactory = PythonCollectorFixtureOptionsFactory()
        self._ast_adapters = PythonAstAdapterSet(
            PythonAstTraversalAdapter(),
            PythonAstSourceAdapter(),
            PythonAstTraversalAdapter(),
            PythonPerfCounterAdapter(),
        )

    def collector(self, tree: ast.AST, source: str) -> PythonCodingIssueCollector:
        """Responsibilities: _coding collector construction_."""
        options = self._options_factory.create(tree, source)
        performance_counter = PythonPerfCounterAdapter()
        context = PythonCodingIssueComponentContext(options, self._ast_adapters, performance_counter)
        binding_index = PythonNameBindingIndex(tree, options.source.node_index)
        primary_assembly = PythonPrimaryTypeAssembly(context, binding_index)
        rule_set = primary_assembly.primary_rule_set()
        primary = PythonCodingIssuePrimaryRules(
            context,
            rule_set,
            PythonTypeCastIssues(self._ast_adapters.traversal),
        )
        components = PythonCodingIssueComponents(context, primary, binding_index)
        return PythonCodingIssueCollector(components, components.execution_plan(), performance_counter)
