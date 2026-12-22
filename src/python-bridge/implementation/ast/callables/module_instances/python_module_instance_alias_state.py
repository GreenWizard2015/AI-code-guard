from __future__ import annotations

import ast

from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonAstSourceAdapterProtocol,
    PythonModuleInstanceStatementContract,
)
from implementation.references.protocols import PythonReferenceAliasesContract
from implementation.types import JsonObject


class PythonModuleInstanceAliasState:
    """Responsibilities: _module alias ownership_, _instance construction records_."""

    def __init__(
        self,
        reference_aliases: PythonReferenceAliasesContract,
        source_adapter: PythonAstSourceAdapterProtocol,
        node_index: PythonAstNodeIndexContract,
    ) -> None:
        """Responsibilities: _module alias state initialization_."""
        self._aliases: dict[str, str] = {}
        self._reference_aliases: PythonReferenceAliasesContract = reference_aliases
        self._source_adapter: PythonAstSourceAdapterProtocol = source_adapter
        self._node_index: PythonAstNodeIndexContract = node_index

    def resolved_alias(self, name: str) -> str:
        """Responsibilities: _class alias chain resolution_."""
        resolved = name
        seen: set[str] = set()
        while resolved in self._aliases and resolved not in seen:
            seen.add(resolved)
            resolved = self._aliases[resolved]
        return resolved

    def record(
        self,
        statement: PythonModuleInstanceStatementContract,
    ) -> None:
        """Responsibilities: _class alias state transition_."""
        target_values = statement.assignment_target_values(self._reference_aliases)
        if not target_values:
            return
        for target, target_value in target_values.items():
            match target_value:
                case ast.Name() | ast.Attribute():
                    self._aliases.update({target: self.resolved_alias(self._source_adapter.unparse(target_value))})
                case _:
                    self._aliases.pop(target, None)

    def instance_records(self, value: ast.AST) -> list[JsonObject]:
        """Responsibilities: _module instance record construction_."""
        match value:
            case ast.Constant(value=None):
                return []
        records: list[JsonObject] = []
        pending = [value]
        position = 0
        while position < len(pending):
            call = pending[position]
            position += 1
            match call:
                case ast.Call(func=ast.Name() | ast.Attribute()) as instance_call:
                    constructor = self.resolved_alias(self._source_adapter.unparse(instance_call.func))
                    records.append({"line": instance_call.lineno - 1, "constructor": constructor})
            pending.extend(self._node_index.children(call))
        return records
