from __future__ import annotations

from implementation.ast.imports.python_ast_node_index import PythonAstNodeIndex
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.ast.python_ast_traversal_adapter import PythonAstTraversalAdapter
from implementation.references.aliases.python_container_alias_scope import PythonContainerAliasScope
from implementation.references.aliases.python_container_alias_state import PythonContainerAliasState
from implementation.references.aliases.python_container_aliases import PythonContainerAliases
from implementation.references.aliases.python_container_assembly import PythonContainerAssembly
from implementation.references.aliases.python_container_items import PythonContainerItems
from implementation.references.aliases.python_container_keys import PythonContainerKeys
from implementation.references.aliases.python_container_values import PythonContainerValues
from implementation.references.protocols import PythonContainerAliasesContract


class PythonCollectorContainerFactory:
    """Responsibilities: _container fixture assembly_, _container alias collection_."""

    def assemblies(self, index: PythonAstNodeIndex) -> list[PythonContainerAssembly]:
        """Responsibilities: _container fixture collection_."""
        return [self.container_assembly(index) for _ in range(9)]

    def container_aliases(
        self,
        assemblies: list[PythonContainerAssembly],
    ) -> list[PythonContainerAliasesContract]:
        """Responsibilities: _container alias collection_."""
        return [assembly.container_aliases() for assembly in assemblies]

    def container_assembly(self, index: PythonAstNodeIndex) -> PythonContainerAssembly:
        """Responsibilities: _container analyzer fixture assembly_."""
        scope = PythonContainerAliasScope(index)
        state = PythonContainerAliasState(scope)
        keys = PythonContainerKeys(state)
        node_factory = PythonAstTraversalAdapter()
        items = PythonContainerItems(state, keys, node_factory)
        values = PythonContainerValues(state, keys, items, node_factory)
        aliases = PythonContainerAliases(state, keys, values, items)
        return PythonContainerAssembly(aliases, values, keys)
