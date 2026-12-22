from __future__ import annotations

from functools import cached_property

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.callables.coding_issue_aliases import (
    PythonCodingIssueAliases,
    PythonCodingIssueValueAliases,
)
from implementation.ast.callables.coding_issue_options import (
    PythonCodingIssueCollectorOptions,
    PythonCodingIssueRules,
    PythonCodingIssueSource,
)
from protocols import (
    PythonAstCodingIssueInputsContract,
    PythonAstCodingIssueResultContract,
    PythonCodingIssueCollectorContract,
    PythonCodingIssueValueAliasesContract,
)
from implementation.ast.callables.python_coding_issue_collector import (
    PythonCodingIssueCollector,
)
from implementation.ast.callables.python_coding_issue_container_alias_groups import (
    PythonCodingIssueContainerAliasGroups,
)
from implementation.ast.callables.types import PythonAstCodingIssueResult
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
from implementation.rules.control_flow.python_terminal_branch_rules import (
    PythonTerminalBranchRules,
)
from implementation.rules.type_rules.python_type_cast_issues import PythonTypeCastIssues
from implementation.rules.protocols import (
    PythonCodingIssueAliasesContract,
    PythonCodingIssueComponentsContract,
    PythonCodingIssueOptionsContract,
    PythonCodingIssueSourceContract,
)
from implementation.rules.python_syntax.python_primary_type_assembly import (
    PythonPrimaryTypeAssembly,
)
from implementation.types import JsonObject


class PythonAstCodingIssues:
    """Responsibilities: _coding issue aggregation_, _rule component coordination_."""

    _inputs: PythonAstCodingIssueInputsContract
    _performance_counter: PythonTimeAdapterProtocol
    _setup_durations: dict[str, float]

    def _source_options(self) -> PythonCodingIssueSourceContract:
        """Responsibilities: _coding issue source assembly_."""
        inputs = self._inputs
        return PythonCodingIssueSource(
            inputs.tree,
            inputs.source,
            inputs.source_segments,
            inputs.node_index,
        )

    def _value_aliases(self) -> PythonCodingIssueValueAliasesContract:
        """Responsibilities: _value alias assembly_."""
        inputs = self._inputs
        return PythonCodingIssueValueAliases(
            inputs.container_values,
            inputs.container_keys,
            inputs.type_aliases,
            inputs.reference_aliases,
        )

    def _alias_groups(self) -> PythonCodingIssueAliasesContract:
        """Responsibilities: _coding issue alias grouping_."""
        container_alias_groups = PythonCodingIssueContainerAliasGroups(
            self._inputs.node_index,
            self._inputs.ast_adapters.node_factory,
        )
        containers = container_alias_groups.for_coding_rules(
            self._inputs.container_aliases,
        )
        values = self._value_aliases()
        return PythonCodingIssueAliases(containers, values)

    def _options(self) -> PythonCodingIssueOptionsContract:
        """Responsibilities: _coding issue options assembly_."""
        started = self._performance_counter.perf_counter()
        options = PythonCodingIssueCollectorOptions(
            self._source_options(),
            self._alias_groups(),
            PythonCodingIssueRules(PythonTerminalBranchRules()),
        )
        self._setup_durations["setup.options"] = self._performance_counter.elapsed_milliseconds(started)
        return options

    def _components(
        self,
        collector_options: PythonCodingIssueOptionsContract,
    ) -> PythonCodingIssueComponentsContract:
        """Responsibilities: _coding issue component assembly_."""
        started = self._performance_counter.perf_counter()
        context = PythonCodingIssueComponentContext(
            collector_options,
            self._inputs.ast_adapters,
            self._performance_counter,
        )
        source = context.source()
        binding_index = PythonNameBindingIndex(source.tree, source.node_index)
        primary_assembly = PythonPrimaryTypeAssembly(context, binding_index)
        rule_set = primary_assembly.primary_rule_set()
        primary = PythonCodingIssuePrimaryRules(
            context,
            rule_set,
            PythonTypeCastIssues(self._inputs.ast_adapters.traversal),
        )
        components = PythonCodingIssueComponents(context, primary, binding_index)
        self._setup_durations["setup.components"] = self._performance_counter.elapsed_milliseconds(started)
        return components

    def _setup_collector(self) -> PythonCodingIssueCollectorContract:
        """Responsibilities: _timed coding issue assembly_."""
        options = self._options()
        components = self._components(options)
        started = self._performance_counter.perf_counter()
        collector = PythonCodingIssueCollector(components, components.execution_plan(), self._performance_counter)
        self._setup_durations["setup.collector"] = self._performance_counter.elapsed_milliseconds(started)
        for name, duration in self._setup_durations.items():
            collector.timing().add_duration(name, duration)
        return collector

    @cached_property
    def _result(self) -> PythonAstCodingIssueResultContract:
        """Responsibilities: _coding issue collection_."""
        collector = self._setup_collector()
        issues = collector.collect()
        with collector.timing().measure("issue-normalization"):
            normalized_issues = [{**issue, "name": issue.get("name", "")} for issue in issues]
        return PythonAstCodingIssueResult(
            normalized_issues,
            collector.timing().durations(),
        )

    def __init__(
        self,
        inputs: PythonAstCodingIssueInputsContract,
        performance_counter: PythonTimeAdapterProtocol,
    ) -> None:
        """Responsibilities: _coding issue inputs_."""
        self._inputs: PythonAstCodingIssueInputsContract = inputs
        self._performance_counter = performance_counter
        self._setup_durations = {}

    def issues(self) -> list[JsonObject]:
        """Responsibilities: _Python coding issues_."""
        return self._result.issues

    def timings_data(self) -> dict[str, float]:
        """Responsibilities: _coding issue timings_."""
        return self._result.timings
