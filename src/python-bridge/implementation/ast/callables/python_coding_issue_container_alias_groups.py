from __future__ import annotations

from implementation.ast.callables.coding_issue_aliases import PythonCodingIssueContainerAliases
from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol, PythonAstNodeIndexContract
from implementation.references.aliases.python_container_alias_scope import PythonContainerAliasScope
from implementation.references.aliases.python_container_alias_state import PythonContainerAliasState
from implementation.references.aliases.python_container_aliases import PythonContainerAliases
from implementation.references.aliases.python_container_items import PythonContainerItems
from implementation.references.aliases.python_container_keys import PythonContainerKeys
from implementation.references.aliases.python_container_values import PythonContainerValues
from implementation.references.protocols import PythonContainerAliasesContract
from protocols import PythonCodingIssueContainerAliasesContract


class PythonCodingIssueContainerAliasGroups:
    """Responsibilities: _alias group creation_, _coding rule aliases_."""

    _node_index: PythonAstNodeIndexContract
    _node_factory: PythonAstNodeFactoryAdapterProtocol

    def __init__(
        self,
        node_index: PythonAstNodeIndexContract,
        node_factory: PythonAstNodeFactoryAdapterProtocol,
    ) -> None:
        """Responsibilities: _node index binding_."""
        self._node_index = node_index
        self._node_factory = node_factory

    def new_group(self) -> PythonContainerAliasesContract:
        """Responsibilities: _isolated alias group_."""
        scope = PythonContainerAliasScope(self._node_index)
        state = PythonContainerAliasState(scope)
        keys = PythonContainerKeys(state)
        items = PythonContainerItems(state, keys, self._node_factory)
        values = PythonContainerValues(state, keys, items, self._node_factory)
        return PythonContainerAliases(state, keys, values, items)

    def for_coding_rules(
        self,
        primary_aliases: PythonContainerAliasesContract,
    ) -> PythonCodingIssueContainerAliasesContract:
        """Responsibilities: _rule alias grouping_."""
        aliases = [self.new_group() for _ in range(8)]
        return PythonCodingIssueContainerAliases(
            primary_aliases,
            aliases[0],
            aliases[1],
            aliases[2],
            aliases[3],
            aliases[4],
            aliases[5],
            aliases[6],
            aliases[7],
        )
