from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.references.instances.python_assignment_effects import (
    PythonAssignmentEffects,
)
from implementation.references.protocols import (
    PythonAnnotationResolverContract,
)
from implementation.rules.constants import PYTHON_OPTIONAL_NAME, PYTHON_UNION_NAME
from implementation.rules.protocols import PythonAssignmentEffectsContract


class PythonPropertyType:
    """Responsibilities: _annotation type resolution_, _assignment target inference_."""

    _ast_adapter: PythonAstTraversalAdapterProtocol

    def _runtime_assignment_type(
        self,
        effects: PythonAssignmentEffectsContract,
        arguments: dict[str, str],
    ) -> str:
        """Responsibilities: _runtime assignment type resolution_."""
        assigned_value = effects.assigned_value()
        match assigned_value:
            case ast.Name():
                argument_type = arguments.get(assigned_value.id, "")
            case _:
                argument_type = ""
        if argument_type:
            return argument_type
        if not effects.runtime_value_present():
            return ""
        return self._annotation_resolver.resolve_constructor(
            assigned_value,
            self._class_names,
            self._aliases,
        )

    def __init__(
        self,
        aliases: dict[str, str],
        class_names: set[str],
        annotation_resolver: PythonAnnotationResolverContract,
        ast_adapter: PythonAstTraversalAdapterProtocol,
    ) -> None:
        """Responsibilities: _initialization aliases known classes_."""
        self._aliases: dict[str, str] = aliases
        self._class_names: set[str] = class_names
        self._annotation_resolver: PythonAnnotationResolverContract = annotation_resolver
        self._ast_adapter = ast_adapter

    def annotation_type(self, annotation: ast.expr) -> str:
        """Responsibilities: _resolution normalization type name_."""
        type_name = self._annotation_resolver.annotation_name(
            annotation,
            self._aliases,
            {PYTHON_OPTIONAL_NAME, PYTHON_UNION_NAME},
        )
        if not type_name:
            return ""
        return type_name

    def init_arguments(self, node: ast.AST) -> dict[str, str]:
        """Responsibilities: _index constructor parameter annotations_."""
        match node:
            case ast.FunctionDef() | ast.AsyncFunctionDef():
                arguments = [*node.args.args, *node.args.kwonlyargs]
            case _:
                return {}
        result: dict[str, str] = {}
        for argument in arguments:
            if argument.annotation is None:
                continue
            type_name = self.annotation_type(argument.annotation)
            if type_name:
                result[argument.arg] = type_name
        return result

    def assignment_type(self, node: ast.AST, arguments: dict[str, str]) -> str:
        """Responsibilities: _assignment type resolution_."""
        effects = PythonAssignmentEffects(node, self._ast_adapter)
        if effects.annotation_present():
            return self.annotation_type(effects.declared_annotation())
        return self._runtime_assignment_type(effects, arguments)

    def instance_target(self, target: ast.AST) -> bool:
        """Responsibilities: _classification target assigns instance_."""
        match target:
            case ast.Attribute():
                match target.value:
                    case ast.Name():
                        return target.value.id == "self"
                    case _:
                        return False
            case _:
                return False
