from __future__ import annotations

from implementation.ast.callables.python_ast_callable_dependencies import (
    PythonAstCallableDependencies,
)
from implementation.ast.callables.types import PythonAstCallableDependenciesOptions
from implementation.ast.protocols import (
    PythonAstCallableStateContract,
    PythonAstCoreDependenciesContract,
    PythonAstCoreStateContract,
    PythonAstImportStateContract,
    PythonAstTreeDependenciesContract,
    PythonAstTreeStateContract,
    PythonCallableStatementsContract,
)
from implementation.ast.python_ast_callable_state import PythonAstCallableState
from implementation.ast.python_ast_core_state import PythonAstCoreState
from implementation.ast.python_ast_import_state import PythonAstImportState
from implementation.ast.python_ast_tree_state import PythonAstTreeState
from implementation.references.aliases.python_container_alias_scope import PythonContainerAliasScope
from implementation.references.aliases.python_container_alias_state import PythonContainerAliasState
from implementation.references.aliases.python_container_aliases import PythonContainerAliases
from implementation.references.aliases.python_container_items import PythonContainerItems
from implementation.references.aliases.python_container_keys import PythonContainerKeys
from implementation.references.aliases.python_container_values import PythonContainerValues
from implementation.references.aliases.python_reference_aliases import (
    PythonReferenceAliases,
)
from implementation.references.data_models import PythonReferenceAliasState
from implementation.references.protocols import PythonScopedTypeAliasesContract


class PythonAstTreeAssembler:
    """Responsibilities: _AST dependency assembly_, _analysis state coordination_."""

    _core_dependencies: PythonAstCoreDependenciesContract
    _type_aliases: PythonScopedTypeAliasesContract

    def _callable_state(
        self,
        callable_core: PythonAstCoreStateContract,
    ) -> PythonAstCallableStateContract:
        """Responsibilities: _callable state assembly_."""
        type_aliases = self._type_aliases
        type_aliases.collect()
        core_dependencies = self._core_dependencies
        dependencies = PythonAstCallableDependencies(
            PythonAstCallableDependenciesOptions(
                tree=core_dependencies.syntax_tree(),
                node_index=core_dependencies.node_index(),
                source_segments=core_dependencies.source_segments(),
                container_aliases=callable_core.container_aliases(),
                type_aliases=type_aliases,
            ),
        )
        return PythonAstCallableState(dependencies, self._callable_statements)

    def _import_state(
        self,
        import_core: PythonAstCoreStateContract,
    ) -> PythonAstImportStateContract:
        """Responsibilities: _import state assembly_."""
        aliases = PythonReferenceAliases(PythonReferenceAliasState())
        return PythonAstImportState(
            import_core,
            aliases,
            self._core_dependencies.structure_issues(),
        )

    def __init__(
        self,
        core_dependencies: PythonAstCoreDependenciesContract,
        type_aliases: PythonScopedTypeAliasesContract,
        callable_statements: PythonCallableStatementsContract,
    ) -> None:
        """Responsibilities: _AST assembly inputs_."""
        self._core_dependencies: PythonAstCoreDependenciesContract = core_dependencies
        self._type_aliases: PythonScopedTypeAliasesContract = type_aliases
        self._callable_statements: PythonCallableStatementsContract = callable_statements

    def core_state(self) -> PythonAstCoreStateContract:
        """Responsibilities: _AST core state assembly_."""
        alias_scope = PythonContainerAliasScope(self._core_dependencies.node_index())
        alias_state = PythonContainerAliasState(alias_scope)
        container_keys = PythonContainerKeys(alias_state)
        container_items = PythonContainerItems(alias_state, container_keys)
        container_values = PythonContainerValues(alias_state, container_keys, container_items)
        container_aliases = PythonContainerAliases(alias_state, container_keys, container_values, container_items)
        return PythonAstCoreState(
            self._core_dependencies,
            container_aliases,
            container_values,
            container_keys,
        )

    def state(
        self,
        analysis_core: PythonAstCoreStateContract,
        tree_dependencies: PythonAstTreeDependenciesContract,
    ) -> PythonAstTreeStateContract:
        """Responsibilities: _AST analysis state assembly_."""
        callables = self._callable_state(analysis_core)
        imports = self._import_state(analysis_core)
        return PythonAstTreeState(analysis_core, callables, imports, tree_dependencies)
