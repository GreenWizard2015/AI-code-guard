from __future__ import annotations

from implementation.ast.protocols import PythonCallableConditionContextContract
from implementation.protocols import PythonCallAliasStateContract
from implementation.rules.call_analysis.call_rules import CallRules
from implementation.rules.call_analysis.call_rules_collaborators import CallRulesCollaborators
from implementation.rules.call_analysis.data_models import CallRulesOptions
from implementation.rules.call_analysis.options_protocols import CallRulesOptionsContract
from implementation.rules.call_analysis.python_call_classification import PythonCallClassification
from implementation.rules.call_analysis.python_call_method_analysis import PythonCallMethodAnalysis
from implementation.rules.call_analysis.python_call_reflection_rules import PythonCallReflectionRules
from implementation.rules.call_analysis.python_implementation_downcast import PythonImplementationDowncast
from implementation.rules.call_analysis.python_temporary_result_access import PythonTemporaryResultAccess
from implementation.rules.call_analysis.reflection.python_call_reflection_index import PythonCallReflectionIndex
from implementation.rules.call_analysis.testing.python_test_time_dependency import PythonTestTimeDependency
from implementation.rules.call_analysis.types import CallRulesCollaboratorsContract
from implementation.rules.protocols import (
    PythonCallRulesContract,
    PythonCodingIssueComponentContextContract,
    PythonNameBindingIndexContract,
)


class PythonCallRulesAssembly:
    """Responsibilities: _call classification inputs_, _call runtime dependencies_."""

    def __init__(
        self,
        context: PythonCodingIssueComponentContextContract,
        binding_index: PythonNameBindingIndexContract,
        aliases: PythonCallAliasStateContract,
        condition_context: PythonCallableConditionContextContract,
    ) -> None:
        """Responsibilities: _call assembly inputs_."""
        self._context: PythonCodingIssueComponentContextContract = context
        self._binding_index: PythonNameBindingIndexContract = binding_index
        self._aliases: PythonCallAliasStateContract = aliases
        self._condition_context: PythonCallableConditionContextContract = condition_context

    def options(self) -> CallRulesOptionsContract:
        """Responsibilities: _call classification options_."""
        source = self._context.source()
        alias_groups = self._context.rules().aliases
        classification = PythonCallClassification(
            alias_groups.values.reference_aliases,
            alias_groups.values.container_values,
            self._condition_context,
        )
        return CallRulesOptions(
            source.tree,
            source.node_index,
            self._aliases,
            alias_groups.values.reference_aliases,
            classification,
            self._condition_context,
            self._binding_index,
        )

    def collaborators(self, options: CallRulesOptionsContract) -> CallRulesCollaboratorsContract:
        """Responsibilities: _call analysis dependency assembly_."""
        timings: dict[str, float] = {}
        downcast = PythonImplementationDowncast(
            options.tree,
            options.node_index,
            options.binding_index,
            self._context.ast_adapters().traversal,
        )
        reflection_names = PythonCallReflectionIndex(self._aliases, options.reference_aliases)
        return CallRulesCollaborators(
            options,
            PythonTemporaryResultAccess(
                options.reference_aliases,
                options.node_index,
                self._context.ast_adapters().source,
            ),
            downcast,
            reflection_names,
            PythonTestTimeDependency(options.reference_aliases),
            PythonCallReflectionRules(options, downcast, timings, self._context.performance_counter()),
            PythonCallMethodAnalysis(options.node_index, timings, self._context.performance_counter()),
            timings,
        )

    def assemble(self) -> PythonCallRulesContract:
        """Responsibilities: _call rules construction_."""
        options = self.options()
        collaborators = self.collaborators(options)
        return CallRules(collaborators, self._context.performance_counter())
