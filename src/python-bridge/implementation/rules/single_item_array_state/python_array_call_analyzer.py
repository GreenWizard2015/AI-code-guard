from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.references.protocols import (
    PythonReferenceAliasesContract,
    PythonScopeAliasHistoryContract,
)
from implementation.rules.protocols import (
    PythonArrayTypeInspectorContract,
    PythonReturnArrayAnalyzerContract,
)
from implementation.rules.single_item_array_state.options_protocols import PythonArrayCallOptionsContract
from implementation.rules.single_item_array_state.python_scope_alias_history import (
    PythonScopeAliasHistory,
)
from implementation.types import PythonAstCallableDeclarations


class PythonArrayCallAnalyzer:
    """Responsibilities: _array results_, _callable aliases_."""

    def _value_name(self, value: ast.AST) -> str:
        """Responsibilities: _resolution alias target names_."""
        match value:
            case ast.Call():
                return self._call_name(value)
            case ast.Name(id=name):
                return name
            case ast.Attribute(attr=name):
                return name
            case _:
                return ""

    def _call_name(self, node: ast.Call) -> str:
        """Responsibilities: _resolution invocation function name_."""
        match node.func:
            case ast.Name(id=name):
                return name
            case ast.Attribute(attr=name):
                return name
            case _:
                return ""

    def _callable_declarations(self, name: str) -> list[ast.AST]:
        """Responsibilities: _collection callable declarations matching_."""
        if name not in self._callable_declarations_by_name:
            return []
        return self._callable_declarations_by_name[name]

    def _is_array_declaration(self, declaration: ast.AST) -> bool:
        """Responsibilities: _classification callable output array-like_."""
        match declaration:
            case ast.FunctionDef(returns=annotation) | ast.AsyncFunctionDef(returns=annotation):
                pass
            case _:
                return False
        if annotation is None:
            return False
        if not self._type_inspector.array_type(annotation):
            return False
        return self._return_analyzer.single_arrays(declaration)

    def _array_value_name(self, indexed_expression: ast.Subscript) -> str:
        """Responsibilities: _resolution indexed callable alias_."""
        match indexed_expression.value:
            case ast.Call(func=ast.Name(id=name)):
                return name
            case ast.Name(id=name):
                return name
            case _:
                return ""

    def _resolved_aliases(self, target_values: dict[str, ast.AST]) -> dict[str, str]:
        """Responsibilities: _callable alias resolution_."""
        aliases: dict[str, str] = {}
        for name, value in target_values.items():
            target = self._value_name(value)
            if target:
                aliases[name] = target
        return aliases

    def __init__(self, options: PythonArrayCallOptionsContract) -> None:
        """Responsibilities: _initialization Python tree node_."""
        self._tree: ast.AST = options.tree
        self._node_index: PythonAstNodeIndexContract = options.node_index
        self._type_inspector: PythonArrayTypeInspectorContract = options.type_inspector
        self._return_analyzer: PythonReturnArrayAnalyzerContract = options.return_analyzer
        self._reference_aliases: PythonReferenceAliasesContract = options.assignment_aliases
        self._callable_declarations_by_name: PythonAstCallableDeclarations = options.callable_declarations
        self._scope_history: PythonScopeAliasHistoryContract = PythonScopeAliasHistory(
            self._node_index,
            self,
        )

    def array_call_name(self, expression: ast.Subscript) -> str:
        """Responsibilities: _resolution function name usage_."""
        call_name = ""
        match expression.value:
            case ast.Call() as call:
                call_name = self._call_name(call)
        value_name = self._array_value_name(expression)
        if not value_name:
            return call_name
        resolution = self._scope_history.resolve(
            expression,
            value_name,
            expression.lineno,
        )
        if bool(resolution["found"]):
            return str(resolution["target"])
        return call_name

    def array_call(self, indexed_call: ast.Subscript) -> bool:
        """Responsibilities: _reporting indexing targets known_."""
        name = self.array_call_name(indexed_call)
        if not name:
            return False
        return any(self._is_array_declaration(declaration) for declaration in self._callable_declarations(name))

    def assignment_aliases(self, assignment: ast.AST) -> dict[str, str]:
        """Responsibilities: _resolution assignment callable aliases_."""
        match assignment:
            case ast.Assign(targets=[target], value=value):
                pass
            case ast.AnnAssign(value=value) if value is not None:
                target = assignment.target
            case _:
                return {}
        match target, value:
            case ast.Name(id=name), ast.Call() as call:
                return {name: self._call_name(call)}
        target_values = self._reference_aliases.target_values(target, value)
        return self._resolved_aliases(target_values)
