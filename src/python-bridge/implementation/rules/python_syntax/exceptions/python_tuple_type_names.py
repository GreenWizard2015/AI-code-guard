from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.references.protocols import (
    PythonContainerAssemblyContract,
    PythonReferenceAliasesContract,
)
from implementation.rules.constants import (
    PYTHON_BUILTINS_MODULE,
    PYTHON_TYPING_EXTENSIONS_MODULE,
    PYTHON_TYPING_MODULE,
)


class PythonTupleTypeNames:
    """Responsibilities: _tuple type alias tracking_, _tuple annotation matching_."""

    _traversal_adapter: PythonAstTraversalAdapterProtocol

    def _configure_import(self, node: ast.ImportFrom) -> None:
        """Responsibilities: _tuple import alias collection_."""
        for imported in node.names:
            if node.module in (PYTHON_TYPING_MODULE, PYTHON_TYPING_EXTENSIONS_MODULE):
                if imported.name in {"Tuple", "tuple"}:
                    self._aliases.add(imported.asname or imported.name)
            if node.module == PYTHON_BUILTINS_MODULE:
                if imported.name == "tuple":
                    self._aliases.add(imported.asname or imported.name)

    def _tuple_attribute(self, expression: ast.Attribute) -> bool:
        """Responsibilities: _qualified tuple alias matching_."""
        match expression.value:
            case ast.Name(id=module_name):
                module = self._module_aliases.get(module_name, module_name)
            case _:
                return False
        if module in (PYTHON_TYPING_MODULE, PYTHON_TYPING_EXTENSIONS_MODULE):
            return expression.attr == "Tuple"
        return module == PYTHON_BUILTINS_MODULE and expression.attr == "tuple"

    def _tuple_subscript(self, expression: ast.Subscript, value: ast.AST) -> bool:
        """Responsibilities: _subscript tuple aliases_."""
        if self._tuple_expression(value):
            return True
        container_values = self._container_assembly.container_values()
        resolved = container_values.container_value(expression)
        if not resolved.found():
            return False
        return self._tuple_expression(resolved.expression_node())

    def _tuple_expression(self, expression: ast.AST) -> bool:
        """Responsibilities: _tuple type expression matching_."""
        match expression:
            case ast.BinOp(op=ast.BitOr(), left=left, right=right):
                if self._tuple_expression(left):
                    return True
                return self._tuple_expression(right)
            case ast.Subscript(value=value):
                return self._tuple_subscript(expression, value)
            case ast.Name(id=name):
                return name in self._aliases
            case ast.Attribute():
                return self._tuple_attribute(expression)
            case _:
                return False

    def _configure_target(self, target: ast.AST, assigned_expression: ast.AST) -> None:
        """Responsibilities: _tuple alias assignment tracking_."""
        aliases = self._assignment_aliases.target_values(
            target,
            assigned_expression,
            references_only=False,
        )
        for name, source in aliases.items():
            self._aliases.discard(name)
            if self._tuple_expression(source):
                self._aliases.add(name)

    def _configure_assignment(self, statement: ast.AST) -> None:
        """Responsibilities: _tuple assignment tracking_."""
        match statement:
            case ast.Assign(targets=targets, value=assigned_expression):
                for target in targets:
                    self._configure_target(target, assigned_expression)
            case ast.AnnAssign(target=target, value=assigned_expression) if assigned_expression is not None:
                self._configure_target(target, assigned_expression)

    def __init__(
        self,
        container_assembly: PythonContainerAssemblyContract,
        assignment_aliases: PythonReferenceAliasesContract,
        traversal_adapter: PythonAstTraversalAdapterProtocol,
    ) -> None:
        """Responsibilities: _tuple alias initialization_."""
        self._container_assembly: PythonContainerAssemblyContract = container_assembly
        self._assignment_aliases: PythonReferenceAliasesContract = assignment_aliases
        self._traversal_adapter = traversal_adapter
        self._aliases: set[str] = {"Tuple", "tuple"}
        self._module_aliases: dict[str, str] = {}

    def observe(self, statement: ast.AST) -> None:
        """Responsibilities: _tuple aliases_."""
        self._container_assembly.observe(statement)
        match statement:
            case ast.Import(names=imports):
                for imported in imports:
                    if imported.name in (
                        PYTHON_TYPING_MODULE,
                        PYTHON_TYPING_EXTENSIONS_MODULE,
                        PYTHON_BUILTINS_MODULE,
                    ):
                        self._module_aliases.update({imported.asname or imported.name: imported.name})
            case ast.ImportFrom():
                self._configure_import(statement)
        self._configure_assignment(statement)

    def configure(self, tree: ast.AST) -> None:
        """Responsibilities: _tuple type alias preparation_."""
        match tree:
            case ast.Module(body=statements):
                for statement in statements:
                    self.observe(statement)

    def annotation(self, expression: ast.AST) -> bool:
        """Responsibilities: _tuple annotation classification_."""
        return any(self._tuple_expression(node) for node in self._traversal_adapter.walk(expression))
