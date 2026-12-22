from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.references.instances.python_assignment_effects import (
    PythonAssignmentEffects,
)
from implementation.rules.constants import (
    PYTHON_CACHED_PROPERTY_DECORATOR,
    PYTHON_INIT_METHOD,
    PYTHON_PROPERTY_DECORATOR,
)
from implementation.rules.type_rule_protocols import PythonPropertyTypeContract


class PythonClassPropertyTypes:
    """Responsibilities: _declared class property types_, _initializer property types_."""

    _class_node: ast.ClassDef
    _type_resolver: PythonPropertyTypeContract
    _node_index: PythonAstNodeIndexContract
    _properties: dict[str, str]

    def _append_property_method(
        self,
        method_name: str,
        decorators: list[ast.expr],
        annotation: ast.expr,
    ) -> None:
        """Responsibilities: _decorated property type recording_."""
        decorator_names = {self._decorator_name(item) for item in decorators}
        if not decorator_names.intersection(
            {PYTHON_PROPERTY_DECORATOR, PYTHON_CACHED_PROPERTY_DECORATOR},
        ):
            return
        type_name = self._type_resolver.annotation_type(annotation)
        if type_name:
            self._properties.update({f"{self._class_node.name}.{method_name}": type_name})

    def _append_annotation_property(self, annotation: ast.AnnAssign) -> None:
        """Responsibilities: _annotated class property recording_."""
        match annotation.target:
            case ast.Name(id=name):
                pass
            case _:
                return
        type_name = self._type_resolver.annotation_type(annotation.annotation)
        if type_name:
            self._properties.update({f"{self._class_node.name}.{name}": type_name})

    def _append_initializer_assignment(
        self,
        assignment: ast.AST,
        arguments: dict[str, str],
    ) -> None:
        """Responsibilities: _instance property assignment recording_."""
        effects = PythonAssignmentEffects(assignment, self._node_index.ast_module_adapter())
        type_name = self._type_resolver.assignment_type(assignment, arguments)
        for target in effects.assignment_targets():
            match target:
                case ast.Attribute():
                    if not self._type_resolver.instance_target(target):
                        continue
                    if type_name:
                        self._properties.update({f"{self._class_node.name}.{target.attr}": type_name})

    def _decorator_name(self, decorator: ast.expr) -> str:
        """Responsibilities: _property decorator normalization_."""
        match decorator:
            case ast.Call(func=value):
                pass
            case _:
                value = decorator
        match value:
            case ast.Name(id=name):
                return name
            case ast.Attribute(attr=attribute):
                return attribute
            case _:
                return ""

    def _class_items(self, item: ast.stmt) -> list[ast.stmt]:
        """Responsibilities: _conditional class member selection_."""
        match item:
            case ast.If(test=ast.Name(id="TYPE_CHECKING"), body=body):
                return body
            case _:
                return [item]

    def _collect_initializer_properties(self, initializer: ast.AST) -> dict[str, str]:
        """Responsibilities: _initializer property type collection_."""
        arguments = self._type_resolver.init_arguments(initializer)
        for assignment in self._node_index.nodes(initializer):
            self._append_initializer_assignment(assignment, arguments)
        return dict(self._properties)

    def __init__(
        self,
        class_node: ast.ClassDef,
        type_resolver: PythonPropertyTypeContract,
        node_index: PythonAstNodeIndexContract,
    ) -> None:
        """Responsibilities: _class property source ownership_."""
        self._class_node = class_node
        self._type_resolver = type_resolver
        self._node_index = node_index
        self._properties: dict[str, str] = {}

    def collect_class_members(self) -> dict[str, str]:
        """Responsibilities: _declared property collection_."""
        for item in self._class_node.body:
            for member in self._class_items(item):
                match member:
                    case ast.FunctionDef(name=name, decorator_list=decorators, returns=annotation) if (
                        annotation is not None
                    ):
                        self._append_property_method(name, decorators, annotation)
                    case ast.AsyncFunctionDef(name=name, decorator_list=decorators, returns=annotation) if (
                        annotation is not None
                    ):
                        self._append_property_method(name, decorators, annotation)
                    case ast.AnnAssign():
                        self._append_annotation_property(member)
        return dict(self._properties)

    def collect_initializer_properties(self) -> dict[str, str]:
        """Responsibilities: _initializer property collection_."""
        for item in self._class_node.body:
            match item:
                case ast.FunctionDef(name=name) if name == PYTHON_INIT_METHOD:
                    return self._collect_initializer_properties(item)
                case ast.AsyncFunctionDef(name=name) if name == PYTHON_INIT_METHOD:
                    return self._collect_initializer_properties(item)
        return dict(self._properties)
