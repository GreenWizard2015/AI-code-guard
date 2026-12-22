from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol, PythonAstNodeIndexContract
from implementation.references.protocols import PythonReferenceAliasesContract
from implementation.rules.coding_issues.states.python_alias_graph import (
    PythonAliasGraph,
)
from implementation.rules.coding_issues.states.python_inherited_fields import (
    PythonInheritedFields,
)
from implementation.rules.coding_issues.states.protocols import UndefinedCheckStateOptionsContract
from implementation.types import PythonAnnotatedFieldMap, PythonClassFieldMap


class UndefinedCheckState:
    """Responsibilities: _annotated function bindings collection_, _annotated fields collection_."""

    def _function_bindings(self, function: ast.AST) -> dict[str, ast.expr]:
        """Responsibilities: _annotated function arguments collection_."""
        match function:
            case ast.FunctionDef(args=signature) | ast.AsyncFunctionDef(args=signature):
                pass
            case _:
                return {}
        arguments = signature.posonlyargs + signature.args + signature.kwonlyargs
        if signature.vararg is not None:
            arguments.append(signature.vararg)
        if signature.kwarg is not None:
            arguments.append(signature.kwarg)
        return {argument.arg: argument.annotation for argument in arguments if argument.annotation is not None}

    def _assignment_binding(self, node: ast.AnnAssign) -> dict[str, ast.expr]:
        """Responsibilities: _collection annotated assignment binding_."""
        match node.target:
            case ast.Name(id=name):
                return {name: node.annotation}
            case _:
                return {}

    def _alias_assignment(self, node: ast.AST) -> dict[str, str]:
        """Responsibilities: _collection instance alias assignment_."""
        match node:
            case ast.Assign(targets=[target], value=value):
                pass
            case _:
                return {}
        values = self._assignment_aliases.target_values(target, value)
        aliases: dict[str, str] = {}
        for target_name, assigned_value in values.items():
            match assigned_value:
                case ast.Name(id=name):
                    aliases[target_name] = name
        return aliases

    def _annotated_bindings(self, nodes: list[ast.AST]) -> dict[str, ast.expr]:
        """Responsibilities: _collection annotated instance bindings_."""
        bindings: dict[str, ast.expr] = {}
        for node in nodes:
            match node:
                case ast.FunctionDef() | ast.AsyncFunctionDef():
                    bindings.update(self._function_bindings(node))
                case ast.AnnAssign():
                    bindings.update(self._assignment_binding(node))
        return bindings

    def _alias_bindings(
        self,
        nodes: list[ast.AST],
        bindings: dict[str, ast.expr],
    ) -> dict[str, ast.expr]:
        """Responsibilities: _resolution instance alias bindings_."""
        aliases: dict[str, str] = {}
        for node in nodes:
            aliases.update(self._alias_assignment(node))
        alias_graph = PythonAliasGraph(aliases, bindings, self._node_factory)
        return alias_graph.resolve_all()

    def _classes(self, class_declaration_module: ast.Module) -> dict[str, ast.ClassDef]:
        """Responsibilities: _class declarations collection_."""
        classes: dict[str, ast.ClassDef] = {}
        for node in self._node_index.nodes(class_declaration_module):
            match node:
                case ast.ClassDef(name=name) as class_node:
                    classes[name] = class_node
        return classes

    def _class_field_annotations(self, node: ast.ClassDef) -> PythonAnnotatedFieldMap:
        """Responsibilities: _class field annotation collection_."""
        fields: PythonAnnotatedFieldMap = {}
        for item in node.body:
            match item:
                case ast.AnnAssign(target=ast.Name(id=field_name), annotation=annotation):
                    if annotation is not None:
                        fields[field_name] = annotation
        return fields

    def _own_fields(self, classes: dict[str, ast.ClassDef]) -> PythonClassFieldMap:
        """Responsibilities: _class field annotations collection_."""
        own_fields: PythonClassFieldMap = {}
        for name, node in classes.items():
            own_fields[name] = self._class_field_annotations(node)
        return own_fields

    def __init__(self, options: UndefinedCheckStateOptionsContract) -> None:
        """Responsibilities: _initialization binding field state_."""
        self._bindings: dict[str, ast.expr] = options.bindings
        self._fields: PythonClassFieldMap = options.fields
        self._assignment_aliases: PythonReferenceAliasesContract = options.assignment_aliases
        self._node_index: PythonAstNodeIndexContract = options.node_index
        self._node_factory: PythonAstNodeFactoryAdapterProtocol = options.node_factory

    def fields_for(self, field_analysis_module: ast.Module) -> PythonClassFieldMap:
        """Responsibilities: _annotated class fields collection_."""
        classes = self._classes(field_analysis_module)
        own_fields = self._own_fields(classes)
        inherited_fields = PythonInheritedFields(classes, own_fields)
        return inherited_fields.fields()

    def bindings(self) -> dict[str, ast.expr]:
        """Responsibilities: _undefined check bindings access_."""
        return self._bindings

    def fields(self) -> PythonClassFieldMap:
        """Responsibilities: _undefined check fields access_."""
        return self._fields

    def bindings_for(self, binding_analysis_module: ast.Module) -> dict[str, ast.expr]:
        """Responsibilities: _collection annotated function assignment_."""
        nodes = self._node_index.nodes(binding_analysis_module)
        bindings = self._annotated_bindings(nodes)
        bindings.update(self._alias_bindings(nodes, bindings))
        return bindings
