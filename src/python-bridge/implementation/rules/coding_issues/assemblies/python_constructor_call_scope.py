from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract, PythonAstSourceAdapterProtocol
from implementation.rules.coding_issues.protocols import (
    PythonConstructorCallScopeOptionsContract,
)
from implementation.rules.constants import PYTHON_INIT_METHOD, PYTHON_MODULE_NAME_REASSIGNED
from implementation.rules.protocols import PythonNameBindingIndexContract
from implementation.types import JsonObject, PythonAstParentIndex


class PythonConstructorCallScope:
    """Responsibilities: _constructor scope analysis_, _candidate selection_."""

    _binding_index: PythonNameBindingIndexContract
    _node_index: PythonAstNodeIndexContract
    _parents: PythonAstParentIndex
    _tree: ast.Module
    _source_adapter: PythonAstSourceAdapterProtocol

    def _inside(self, root: ast.AST, node: ast.AST) -> bool:
        """Responsibilities: _AST descendant lookup_."""
        current: ast.AST | None = node
        while current is not None:
            if current is root:
                return True
            current = self._parents.get(current)
        return False

    def _inside_function_body(self, function: ast.AST, call_node: ast.AST) -> bool:
        """Responsibilities: _function body membership_."""
        match function:
            case ast.FunctionDef(body=body) | ast.AsyncFunctionDef(body=body):
                pass
            case _:
                return False
        current: ast.AST | None = call_node
        while current is not None:
            parent = self._parents.get(current)
            if parent is function:
                return current in body
            current = parent
        return False

    def _is_delayed_expression(self, ancestor: ast.AST, constructor: ast.AST) -> bool:
        """Responsibilities: _deferred expression membership_."""
        match ancestor:
            case ast.Lambda(body=lambda_body):
                return self._inside(lambda_body, constructor)
            case ast.GeneratorExp(generators=generators):
                if len(generators) == 0:
                    return False
                first_generator = generators[0]
                return not self._inside(first_generator.iter, constructor)
            case _:
                return False

    def _initializer_scope(self, function: ast.AST, missing_scope_node: ast.AST) -> ast.AST:
        """Responsibilities: _initializer class ownership_."""
        match function:
            case ast.FunctionDef(name=name) | ast.AsyncFunctionDef(name=name) if name == PYTHON_INIT_METHOD:
                pass
            case _:
                return missing_scope_node
        match self._parents.get(function):
            case ast.ClassDef():
                return function
            case _:
                return missing_scope_node

    def _execution_scope(self, constructor: ast.AST) -> ast.AST:
        """Responsibilities: _constructor execution scope_."""
        current = self._parents.get(constructor)
        while current is not None:
            if self._is_delayed_expression(current, constructor):
                return constructor
            match current:
                case ast.FunctionDef() | ast.AsyncFunctionDef() as function:
                    if self._inside_function_body(function, constructor):
                        return self._initializer_scope(function, constructor)
            current = self._parents.get(current)
        return constructor

    def _is_annotation_expression(self, ancestor: ast.AST, annotation_call: ast.Call) -> bool:
        """Responsibilities: _annotation call membership_."""
        match ancestor:
            case ast.AnnAssign(annotation=annotation):
                return self._inside(annotation, annotation_call)
            case _:
                return False

    def _is_function_annotation(self, annotation_scope: ast.AST) -> bool:
        """Responsibilities: _function annotation scope_."""
        current: ast.AST | None = annotation_scope
        while current is not None:
            match current:
                case ast.ClassDef():
                    return False
                case ast.FunctionDef() | ast.AsyncFunctionDef():
                    return True
            current = self._parents.get(current)
        return False

    def _annotation_call(self, annotation_call: ast.Call) -> bool:
        """Responsibilities: _annotation expression detection_."""
        current = self._parents.get(annotation_call)
        while current is not None:
            if self._is_annotation_expression(current, annotation_call):
                annotation_scope = self._parents.get(current)
                if annotation_scope is None:
                    return False
                return self._is_function_annotation(annotation_scope)
            current = self._parents.get(current)
        return False

    def _root_name(self, target_call: ast.Call) -> str:
        """Responsibilities: _call root name_."""
        expression = target_call.func
        while True:
            match expression:
                case ast.Attribute(value=receiver):
                    expression = receiver
                case ast.Name(id=name):
                    return name
                case _:
                    return ""

    def _name_is_shadowed(self, name: str, execution_scope: ast.AST) -> bool:
        """Responsibilities: _call name shadowing_."""
        if self._binding_index.function_binds(execution_scope, name):
            return True
        return self._binding_index.module_binding(name) == PYTHON_MODULE_NAME_REASSIGNED

    def _candidate_entry(self, call: ast.Call) -> JsonObject:
        """Responsibilities: _zero-argument constructor candidate record_."""
        return {
            "line": call.lineno - 1,
            "kind": "zero-argument-project-object-constructor-candidate",
            "name": self._source_adapter.unparse(call.func),
        }

    def _candidate_for_call(self, call: ast.Call) -> list[JsonObject]:
        """Responsibilities: _constructor candidate acceptance_."""
        if self._annotation_call(call):
            return []
        execution_scope = self._execution_scope(call)
        match execution_scope:
            case ast.FunctionDef() | ast.AsyncFunctionDef() as function:
                pass
            case _:
                return []
        root_name = self._root_name(call)
        if len(root_name) == 0:
            return []
        if self._name_is_shadowed(root_name, function):
            return []
        return [self._candidate_entry(call)]

    def __init__(self, options: PythonConstructorCallScopeOptionsContract) -> None:
        """Responsibilities: _constructor analysis context_."""
        self._tree = options.tree
        self._node_index = options.node_index
        self._binding_index = options.binding_index
        self._parents = options.parents
        self._source_adapter = options.source_adapter

    def candidate(self, candidate_node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _single candidate analysis_."""
        match candidate_node:
            case ast.Call(func=ast.Name() | ast.Attribute(), args=[], keywords=[]) as call:
                return self._candidate_for_call(call)
            case _:
                return []

    def candidates(self) -> list[JsonObject]:
        """Responsibilities: _candidate collection_."""
        candidates: list[JsonObject] = []
        for node in self._node_index.nodes(self._tree):
            candidates.extend(self.candidate(node))
        return candidates
