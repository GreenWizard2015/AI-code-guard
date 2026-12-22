from __future__ import annotations

from implementation.ast.protocols import PythonCallableConditionContextContract
from implementation.references.aliases.python_reference_aliases import (
    PythonReferenceAliases,
)
from implementation.references.data_models import PythonReferenceAliasState
from implementation.references.decorator_protocols import (
    PythonAssignedDescriptorIndexContract,
)
from implementation.rules.call_analysis.aliases.python_call_alias_state import (
    PythonCallAliasState,
)
from implementation.rules.call_analysis.aliases.python_callable_condition_context import (
    PythonCallableConditionContext,
)
from implementation.rules.call_analysis.python_call_rules_assembly import PythonCallRulesAssembly
from implementation.rules.coding_issues.primary_rule_protocols import (
    PythonPrimaryCallBundleContract,
)
from implementation.rules.protocols import (
    PythonCodingIssueComponentContextContract,
    PythonDecoratorAliasStateContract,
    PythonDecoratorRuleContract,
    PythonNameBindingIndexContract,
)
from implementation.rules.python_syntax.decorators.python_decorator_alias_state import (
    PythonDecoratorAliasState,
)
from implementation.rules.python_syntax.decorators.python_decorator_rules import (
    PythonDecoratorRules,
)
from implementation.rules.python_syntax.types import PythonPrimaryCallBundle


class PythonPrimaryCallAssembly:
    """Responsibilities: _invocation policy_, _decorator policy_."""

    _context: PythonCodingIssueComponentContextContract
    _binding_index: PythonNameBindingIndexContract

    def _decorator_rules(
        self,
        aliases: PythonDecoratorAliasStateContract,
        assigned_descriptors: PythonAssignedDescriptorIndexContract,
    ) -> PythonDecoratorRuleContract:
        """Responsibilities: _decorator dependency graph_."""
        return PythonDecoratorRules(
            aliases.container_values(),
            aliases,
            assigned_descriptors,
        )

    def __init__(
        self,
        context: PythonCodingIssueComponentContextContract,
        binding_index: PythonNameBindingIndexContract,
    ) -> None:
        """Responsibilities: _context ownership_."""
        self._context: PythonCodingIssueComponentContextContract = context
        self._binding_index = binding_index

    def condition_context(self) -> PythonCallableConditionContextContract:
        """Responsibilities: _callable scope_, _parent indexing_."""
        context = self._context
        source = context.source()
        nodes = source.node_index.nodes(source.tree)
        scopes = source.node_index.scopes(source.tree)
        parents = {id(child): node for node in nodes for child in source.node_index.children(node)}
        return PythonCallableConditionContext(
            nodes,
            scopes,
            parents,
            context.ast_adapters().traversal,
        )

    def call_state(self) -> PythonPrimaryCallBundleContract:
        """Responsibilities: _invocation dependency state_."""
        source = self._context.source()
        decorator_container_aliases = self._context.rules().aliases.containers.decorator_container_aliases
        aliases = PythonCallAliasState(self._context.ast_adapters().node_factory)
        call_rules_assembly = PythonCallRulesAssembly(
            self._context,
            self._binding_index,
            aliases,
            self.condition_context(),
        )
        call_rules = call_rules_assembly.assemble()
        decorator_aliases = PythonDecoratorAliasState(
            decorator_container_aliases,
            PythonReferenceAliases(PythonReferenceAliasState(), self._context.ast_adapters().source),
            source.node_index,
        )
        decorator_rules = self._decorator_rules(
            decorator_aliases,
            decorator_aliases.assigned_descriptors(),
        )
        return PythonPrimaryCallBundle(call_rules, decorator_rules, decorator_aliases)
