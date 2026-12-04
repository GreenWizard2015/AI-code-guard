from __future__ import annotations

from implementation.protocols import (
    PythonTupleTypeNamesContract,
    PythonTypeFactoryNamesContract,
)
from implementation.references.aliases.python_container_assembly import PythonContainerAssembly
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.references.protocols import PythonExceptionAliasStateContract
from implementation.rules.protocols import (
    PythonDynamicTypeRulesContract,
    PythonExceptionRulesContract,
)
from implementation.rules.python_syntax.exceptions.python_tuple_type_names import (
    PythonTupleTypeNames,
)
from implementation.rules.python_syntax.exceptions.python_type_factory_names import (
    PythonTypeFactoryNames,
)
from implementation.rules.python_syntax.protocols import PythonPrimaryTypeStateOptionsContract


class PythonPrimaryTypeState:
    """Responsibilities: _type analysis_, _exception analysis_."""

    def __init__(self, options: PythonPrimaryTypeStateOptionsContract) -> None:
        """Responsibilities: _type state initialization_."""
        aliases = options.factory_container_aliases
        factory_assembly = PythonContainerAssembly(
            aliases,
            aliases.container_values(),
            aliases.container_keys(),
        )
        self._type_factory_names: PythonTypeFactoryNamesContract = PythonTypeFactoryNames(
            factory_assembly,
            PythonReferenceAliases(PythonReferenceAliasState()),
        )
        self._tuple_type_names: PythonTupleTypeNamesContract = PythonTupleTypeNames(
            factory_assembly,
            PythonReferenceAliases(PythonReferenceAliasState()),
        )
        self._dynamic_rules: PythonDynamicTypeRulesContract = options.dynamic_rules
        self._exception_aliases: PythonExceptionAliasStateContract = options.exception_aliases
        self._exception_rules: PythonExceptionRulesContract = options.exception_rules

    def type_factory_names(self) -> PythonTypeFactoryNamesContract:
        """Responsibilities: _type factory name access_."""
        return self._type_factory_names

    def tuple_type_names(self) -> PythonTupleTypeNamesContract:
        """Responsibilities: _tuple type name access_."""
        return self._tuple_type_names

    def dynamic_rules(self) -> PythonDynamicTypeRulesContract:
        """Responsibilities: _dynamic type rule access_."""
        return self._dynamic_rules

    def exception_aliases(self) -> PythonExceptionAliasStateContract:
        """Responsibilities: _exception alias access_."""
        return self._exception_aliases

    def exception_rules(self) -> PythonExceptionRulesContract:
        """Responsibilities: _exception rule access_."""
        return self._exception_rules
