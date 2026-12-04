from __future__ import annotations

import ast
from collections.abc import Sequence

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.references.decorator_protocols import (
    PythonAssignedDescriptorIndexContract,
    PythonDecoratorNameContract,
)
from implementation.rules.constants import (
    PYTHON_CLASS_METHOD_DECORATOR,
    PYTHON_PROPERTY_DECORATOR,
    PYTHON_STATIC_METHOD_DECORATOR,
)
from implementation.rules.python_syntax.decorators.constants import (
    PYTHON_NO_DESCRIPTOR_RETURN,
    PYTHON_RETURN_WITHOUT_DESCRIPTOR_KIND,
)


class PythonAssignedDescriptorIndex(PythonAssignedDescriptorIndexContract):
    """Responsibilities: _assigned descriptor indexing_, _descriptor kind lookup_."""

    def _assignment_targets(self, node: ast.AST) -> Sequence[ast.AST]:
        """Responsibilities: _class descriptor targets_."""
        match node:
            case ast.Assign(targets=targets):
                return targets
            case ast.AnnAssign(target=target):
                return [target]
            case _:
                return []

    def _descriptor_kind(self, statement: ast.AST) -> str:
        """Responsibilities: _assigned descriptor kind_."""
        match statement:
            case ast.Assign(value=ast.Call() as call):
                return self._call_descriptor_kind(call)
            case ast.AnnAssign(value=ast.Call() as call):
                return self._call_descriptor_kind(call)
            case _:
                return ""

    def _call_descriptor_kind(self, call: ast.Call) -> str:
        """Responsibilities: _descriptor call kind_."""
        name = self._decorator_names.expression_name(call.func)
        if name in self._static_method_names or name == PYTHON_STATIC_METHOD_DECORATOR:
            return "static"
        if name in self._class_method_names or name == PYTHON_CLASS_METHOD_DECORATOR:
            return "class"
        if name in self._property_names or name == PYTHON_PROPERTY_DECORATOR:
            return PYTHON_PROPERTY_DECORATOR
        return ""

    def _descriptor_method_names(self, statement: ast.AST, kind: str) -> Sequence[str]:
        """Responsibilities: _assigned descriptor method targets_."""
        if kind == PYTHON_PROPERTY_DECORATOR:
            match statement:
                case ast.Assign(value=ast.Call(args=[ast.Name(id=name), *_])):
                    return [name]
                case ast.AnnAssign(value=ast.Call(args=[ast.Name(id=name), *_])):
                    return [name]
            return []
        names: list[str] = []
        for target in self._assignment_targets(statement):
            match target:
                case ast.Name(id=name):
                    names.append(name)
        return names

    def _returned_descriptor_kind(self, node: ast.AST) -> str:
        """Responsibilities: _class-local descriptor decorator resolution_."""
        match node:
            case ast.FunctionDef(body=body) | ast.AsyncFunctionDef(body=body):
                pass
            case _:
                return ""
        local_descriptor_kinds: dict[str, str] = {}
        for statement in body:
            if self._index_returned_descriptor_assignment(statement, local_descriptor_kinds):
                continue
            result = self._returned_descriptor(statement, local_descriptor_kinds)
            if result != PYTHON_NO_DESCRIPTOR_RETURN:
                if result == PYTHON_RETURN_WITHOUT_DESCRIPTOR_KIND:
                    return ""
                return result
        return ""

    def _index_returned_descriptor_assignment(
        self,
        statement: ast.stmt,
        local_descriptor_kinds: dict[str, str],
    ) -> bool:
        """Responsibilities: _local descriptor assignment indexing_."""
        targets: list[ast.expr]
        match statement:
            case ast.Assign(targets=assignment_targets, value=ast.Call() as call):
                targets = assignment_targets
            case ast.AnnAssign(target=annotation_target, value=ast.Call() as call):
                targets = [annotation_target]
            case ast.Assign() | ast.AnnAssign():
                return True
            case _:
                return False
        kind = self._call_descriptor_kind(call)
        if not kind:
            return True
        for assignment_target in targets:
            match assignment_target:
                case ast.Name(id=name):
                    local_descriptor_kinds[name] = kind
        return True

    def _returned_descriptor(
        self,
        statement: ast.stmt,
        local_descriptor_kinds: dict[str, str],
    ) -> str:
        """Responsibilities: _local descriptor return resolution_."""
        match statement:
            case ast.Return(value=ast.Name(id=name)):
                return local_descriptor_kinds.get(name, PYTHON_RETURN_WITHOUT_DESCRIPTOR_KIND)
            case ast.Return(value=ast.Call() as call):
                kind = self._call_descriptor_kind(call)
                if kind:
                    return kind
                return PYTHON_NO_DESCRIPTOR_RETURN
            case _:
                return PYTHON_NO_DESCRIPTOR_RETURN

    def _index_assigned_descriptors(self, node: ast.ClassDef) -> dict[str, ast.AST]:
        """Responsibilities: _class descriptor method indexing_."""
        methods: dict[str, ast.AST] = {}
        for statement in node.body:
            match statement:
                case ast.FunctionDef(name=name) | ast.AsyncFunctionDef(name=name):
                    methods[name] = statement
                    continue
            kind = self._descriptor_kind(statement)
            for method_name in self._descriptor_method_names(statement, kind):
                if method_name not in methods:
                    continue
                method = methods[method_name]
                self._descriptor_kinds.pop(method, None)
                if kind:
                    self._descriptor_kinds.update({method: kind})
        return methods

    def _index_descriptor_decorators(
        self,
        node: ast.ClassDef,
        methods: dict[str, ast.AST],
    ) -> None:
        """Responsibilities: _class descriptor decorator references_."""
        for statement in node.body:
            match statement:
                case ast.FunctionDef(decorator_list=decorators) | ast.AsyncFunctionDef(decorator_list=decorators):
                    for decorator in decorators:
                        match decorator:
                            case ast.Name(id=name) if name in methods:
                                kind = self._returned_descriptor_kind(methods[name])
                                if kind:
                                    self._descriptor_kinds.update({statement: kind})

    def _index_class(self, node: ast.ClassDef) -> None:
        """Responsibilities: _class descriptor binding index_."""
        methods = self._index_assigned_descriptors(node)
        self._index_descriptor_decorators(node, methods)

    def __init__(
        self,
        static_method_names: set[str],
        class_method_names: set[str],
        property_names: set[str],
        decorator_names: PythonDecoratorNameContract,
        node_index: PythonAstNodeIndexContract,
    ) -> None:
        """Responsibilities: _descriptor alias index setup_."""
        self._static_method_names: set[str] = static_method_names
        self._class_method_names: set[str] = class_method_names
        self._property_names: set[str] = property_names
        self._decorator_names: PythonDecoratorNameContract = decorator_names
        self._node_index: PythonAstNodeIndexContract = node_index
        self._descriptor_kinds: dict[ast.AST, str] = {}

    def collect(self, tree: ast.AST) -> None:
        """Responsibilities: _module descriptor indexing_."""
        self._descriptor_kinds.clear()
        for node in self._node_index.nodes(tree):
            match node:
                case ast.ClassDef() as class_node:
                    self._index_class(class_node)

    def kind(self, node: ast.AST) -> str:
        """Responsibilities: _exact descriptor kind lookup_."""
        return self._descriptor_kinds.get(node, "")
