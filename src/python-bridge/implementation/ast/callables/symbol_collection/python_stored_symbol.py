from __future__ import annotations

import ast

from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonAstSymbolNodesOptionsContract,
    PythonCallableArgumentsContract,
    PythonTypeDeclarationCollectorContract,
)
from implementation.rules.constants import (
    PYTHON_CONSTANT_KIND,
    PYTHON_TYPE_ALIAS_DECLARATION_KIND,
    PYTHON_VARIABLE_KIND,
)
from implementation.types import JsonObject


class PythonStoredSymbol:
    """Responsibilities: _symbol declaration_, _symbol category_."""

    _tree: ast.Module
    _node_index: PythonAstNodeIndexContract
    _callable_arguments: PythonCallableArgumentsContract
    _type_collector: PythonTypeDeclarationCollectorContract

    def _parent(self, node: ast.AST) -> ast.AST:
        """Responsibilities: _symbol parent node_."""
        parents = self._node_index.parents(node)
        if not parents:
            return self._tree
        return parents[-1]

    def _type_alias(self) -> bool:
        """Responsibilities: _alias annotation kind_."""
        assignment = self._parent(self._node)
        match assignment:
            case ast.AnnAssign(annotation=annotation):
                return self._type_collector.type_alias_annotation(annotation)
            case ast.Assign():
                return self._assignment_alias(assignment)
            case _:
                return False

    def _assignment_alias(self, assignment: ast.Assign) -> bool:
        """Responsibilities: _structural type aliases_."""
        if self._node.id.isupper():
            return False
        if not self.module_scope():
            return False
        if len(assignment.targets) != 1:
            return False
        if assignment.targets[0] is not self._node:
            return False
        return self._callable_arguments.structural_type(assignment.value)

    def _contract_field(self) -> bool:
        """Responsibilities: _contract field shape_."""
        assignment = self._parent(self._node)
        class_node = self._parent(assignment)
        match class_node:
            case ast.ClassDef(body=[ast.AnnAssign(), *remaining]):
                for item in remaining:
                    match item:
                        case ast.AnnAssign():
                            continue
                        case _:
                            return False
                return True
            case _:
                return False

    def __init__(
        self,
        node: ast.Name,
        options: PythonAstSymbolNodesOptionsContract,
    ) -> None:
        """Responsibilities: _symbol data initialization_."""
        self._node: ast.Name = node
        self._tree: ast.Module = options.tree
        self._node_index: PythonAstNodeIndexContract = options.node_index
        self._callable_arguments: PythonCallableArgumentsContract = options.callable_arguments
        self._type_collector: PythonTypeDeclarationCollectorContract = options.type_collector

    def kind(self) -> str:
        """Responsibilities: _symbol category_."""
        if self._node.id.isupper():
            return PYTHON_CONSTANT_KIND
        assignment = self._parent(self._node)
        match assignment:
            case ast.Assign() | ast.AnnAssign():
                match self._parent(assignment):
                    case ast.ClassDef():
                        return "field"
        return PYTHON_VARIABLE_KIND

    def module_scope(self) -> bool:
        """Responsibilities: _module symbol membership_."""
        current = self._parent(self._node)
        while current is not self._tree:
            match current:
                case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.ClassDef():
                    return False
            parents = self._node_index.parents(current)
            if not parents:
                return False
            current = parents[-1]
        return True

    def record(self) -> JsonObject:
        """Responsibilities: _symbol declaration data_."""
        kind = self.kind()
        module_scope = self.module_scope()
        return {
            "name": self._node.id,
            "line": self._node.lineno - 1,
            "kind": kind,
            "is_module_constant": kind == PYTHON_CONSTANT_KIND and module_scope,
            "is_module_variable": kind == PYTHON_VARIABLE_KIND and module_scope,
            "visibility": "public",
            "is_module_function": False,
        }

    def records(self) -> list[JsonObject]:
        """Responsibilities: _symbol declaration entries_."""
        if self._type_alias():
            return [
                {
                    "name": self._node.id,
                    "line": self._node.lineno - 1,
                    "kind": PYTHON_TYPE_ALIAS_DECLARATION_KIND,
                },
            ]
        if self._contract_field():
            return []
        return [self.record()]
