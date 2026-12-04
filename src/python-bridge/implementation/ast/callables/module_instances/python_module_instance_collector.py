from __future__ import annotations

import ast

from implementation.ast.callables.module_instances.python_module_instance_alias_state import (
    PythonModuleInstanceAliasState,
)
from implementation.ast.callables.module_instances.python_module_instance_statement import (
    PythonModuleInstanceStatement,
)
from implementation.ast.protocols import (
    PythonModuleInstanceAliasStateContract,
    PythonModuleInstanceStatementContract,
)
from implementation.references.aliases.python_reference_aliases import PythonReferenceAliases
from implementation.references.data_models import PythonReferenceAliasState
from implementation.references.protocols import PythonReferenceAliasesContract
from implementation.types import JsonObject, PythonAstNodeList


class PythonModuleInstanceCollector:
    """Responsibilities: _module instance collection_, _class alias resolution_."""

    def _module_statement_children(
        self,
        node: ast.AST,
        statements: PythonAstNodeList,
    ) -> list[ast.AST]:
        """Responsibilities: _module statement children_."""
        match node:
            case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.ClassDef() | ast.Lambda() | ast.expr():
                return []
            case ast.If() as conditional:
                statements.append(node)
                statement = PythonModuleInstanceStatement(conditional)
                if statement.main_guard():
                    return []
            case ast.stmt():
                statements.append(node)
        return list(ast.iter_child_nodes(node))

    def _module_statement_nodes(self, nodes: PythonAstNodeList) -> PythonAstNodeList:
        """Responsibilities: _module statement traversal_."""
        statements: PythonAstNodeList = []
        pending = list(reversed(nodes))
        while pending:
            node = pending.pop()
            children = self._module_statement_children(node, statements)
            pending.extend(reversed(children))
        return statements

    def __init__(self, tree: ast.Module) -> None:
        """Responsibilities: _module instance source initialization_."""
        self._tree: ast.Module = tree
        self._reference_aliases: PythonReferenceAliasesContract = PythonReferenceAliases(
            PythonReferenceAliasState(),
        )

    def statement_instances(
        self,
        statement: PythonModuleInstanceStatementContract,
        aliases: PythonModuleInstanceAliasStateContract,
    ) -> list[JsonObject]:
        """Responsibilities: _statement instance extraction_."""
        node = statement.node()
        match node:
            case ast.AnnAssign(value=None):
                return []
        value = statement.assignment_value()
        aliases.record(statement)
        return aliases.instance_records(value)

    def collect(self) -> list[JsonObject]:
        """Responsibilities: _module instances extraction_."""
        instances: list[JsonObject] = []
        aliases = PythonModuleInstanceAliasState(self._reference_aliases)
        for node in self._module_statement_nodes(list(self._tree.body)):
            statement = PythonModuleInstanceStatement(node)
            instances.extend(self.statement_instances(statement, aliases))
        return instances
