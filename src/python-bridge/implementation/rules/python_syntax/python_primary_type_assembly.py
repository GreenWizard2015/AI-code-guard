from __future__ import annotations

from implementation.protocols import PythonPrimaryTypeStateContract
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.rules.coding_issues.constructor_rules import ConstructorRules
from implementation.rules.coding_issues.primary_rule_protocols import (
    PythonPrimaryCallBundleContract,
    PythonPrimaryRuleSetContract,
)
from implementation.rules.coding_issues.primary_rule_set import PythonPrimaryRuleSet
from implementation.rules.constants import PYTHON_BUILTINS_MODULE
from implementation.rules.protocols import (
    PythonCodingIssueComponentContextContract,
    PythonDynamicTypeRulesContract,
    PythonNameBindingIndexContract,
)
from implementation.rules.python_syntax.exceptions.python_exception_rules import PythonExceptionRules
from implementation.rules.python_syntax.exceptions.python_primary_type_state import (
    PythonPrimaryTypeState,
)
from implementation.rules.python_syntax.exceptions.types import PythonPrimaryTypeStateOptions
from implementation.rules.python_syntax.python_dynamic_type_references import (
    PythonDynamicTypeReferences,
)
from implementation.rules.python_syntax.python_dynamic_type_rules import (
    PythonDynamicTypeRules,
)
from implementation.rules.python_syntax.python_primary_call_assembly import (
    PythonPrimaryCallAssembly,
)
from implementation.rules.python_syntax.types import PythonDynamicTypeRulesOptions


class PythonPrimaryTypeAssembly:
    """Responsibilities: _primary Python rules_, _exception analysis_."""

    _context: PythonCodingIssueComponentContextContract
    _name_binding_index: PythonNameBindingIndexContract

    def _dynamic_rules(self) -> PythonDynamicTypeRulesContract:
        """Responsibilities: _dynamic type dependencies_."""
        context = self._context
        aliases = context.rules().aliases.containers.dynamic_container_aliases
        type_names: set[str] = {"type"}
        module_names: set[str] = {PYTHON_BUILTINS_MODULE}
        references = PythonDynamicTypeReferences(
            type_names,
            module_names,
            aliases,
        )
        return PythonDynamicTypeRules(
            PythonDynamicTypeRulesOptions(
                type_names,
                module_names,
                references,
                aliases,
                aliases.state(),
                aliases.container_values(),
                PythonReferenceAliases(PythonReferenceAliasState(), self._context.ast_adapters().source),
                self._context.ast_adapters().node_factory,
            ),
        )

    def _rule_set(
        self,
        call_state: PythonPrimaryCallBundleContract,
        type_state: PythonPrimaryTypeStateContract,
    ) -> PythonPrimaryRuleSetContract:
        """Responsibilities: _primary rule dependency grouping_."""
        return PythonPrimaryRuleSet(
            call_state.call_rules,
            call_state.decorator_rules,
            call_state.decorator_aliases,
            ConstructorRules(),
            type_state.dynamic_rules(),
            type_state.exception_aliases(),
            type_state.exception_rules(),
            type_state.type_factory_names(),
            type_state.tuple_type_names(),
        )

    def __init__(
        self,
        context: PythonCodingIssueComponentContextContract,
        binding_index: PythonNameBindingIndexContract,
    ) -> None:
        """Responsibilities: _type context ownership_."""
        self._context: PythonCodingIssueComponentContextContract = context
        self._name_binding_index = binding_index

    def type_state(self) -> PythonPrimaryTypeStateContract:
        """Responsibilities: _type state assembly_."""
        factory_aliases = self._context.rules().aliases.containers.factory_container_aliases
        exception_aliases = self._context.rules().aliases.containers.exception_container_aliases
        exceptions = PythonExceptionRules(
            exception_aliases,
            PythonReferenceAliases(PythonReferenceAliasState(), self._context.ast_adapters().source),
            self._context.performance_counter(),
        )
        return PythonPrimaryTypeState(
            PythonPrimaryTypeStateOptions(
                factory_aliases,
                self._dynamic_rules(),
                exceptions.aliases(),
                exceptions.rules(),
                PythonReferenceAliases(PythonReferenceAliasState(), self._context.ast_adapters().source),
                PythonReferenceAliases(PythonReferenceAliasState(), self._context.ast_adapters().source),
                self._context.ast_adapters().traversal,
            ),
        )

    def primary_rule_set(self) -> PythonPrimaryRuleSetContract:
        """Responsibilities: _primary rule composition_."""
        call_assembly = PythonPrimaryCallAssembly(self._context, self._name_binding_index)
        call_state: PythonPrimaryCallBundleContract = call_assembly.call_state()
        type_state = self.type_state()
        return self._rule_set(call_state, type_state)
