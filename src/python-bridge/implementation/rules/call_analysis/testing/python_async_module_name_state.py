from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.references.instances.python_assignment_effects import (
    PythonAssignmentEffects,
)


class PythonAsyncModuleNameState:
    """Responsibilities: _module async binding lifecycle_, _import shadowing_."""

    _names: set[str]
    _ast_adapter: PythonAstTraversalAdapterProtocol

    def _module_import_name(self, imported: ast.alias) -> str:
        """Responsibilities: _import binding identity_."""
        if imported.asname is not None:
            return imported.asname
        separator = imported.name.find(".")
        if separator < 0:
            return imported.name
        return imported.name[:separator]

    def _apply_assignment(
        self,
        assigned_value: ast.AST,
        target_names: set[str],
        has_runtime_value: bool,
    ) -> None:
        """Responsibilities: _module alias assignment_."""
        if not has_runtime_value:
            return
        alias = False
        match assigned_value:
            case ast.Name():
                alias = assigned_value.id in self._names
        for name in target_names:
            self._names.discard(name)
            if alias:
                self._names.add(name)

    def _assignment(self, statement: ast.stmt) -> bool:
        """Responsibilities: _module assignment alias transition_."""
        match statement:
            case ast.Assign() | ast.AnnAssign() | ast.NamedExpr():
                pass
            case _:
                return False
        effects = PythonAssignmentEffects(statement, self._ast_adapter)
        self._apply_assignment(
            effects.assigned_value(),
            effects.target_names(),
            effects.runtime_value_present(),
        )
        return True

    def _apply_statement(self, statement: ast.stmt) -> None:
        """Responsibilities: _module async name transitions_."""
        if self._assignment(statement):
            return
        match statement:
            case ast.AsyncFunctionDef(name=name):
                self._names.add(name)
            case ast.FunctionDef(name=name) | ast.ClassDef(name=name):
                self._names.discard(name)
            case ast.Import(names=imports) | ast.ImportFrom(names=imports):
                for imported in imports:
                    self._names.discard(self._module_import_name(imported))

    def __init__(self, ast_adapter: PythonAstTraversalAdapterProtocol) -> None:
        """Responsibilities: _module async name initialization_."""
        self._names = set()
        self._ast_adapter = ast_adapter

    def prepare(self, tree: ast.Module) -> None:
        """Responsibilities: _module async name indexing_."""
        self._names.clear()
        for statement in tree.body:
            self._apply_statement(statement)

    def snapshot(self) -> set[str]:
        """Responsibilities: _module async name snapshot_."""
        return set(self._names)
