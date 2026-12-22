from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.references.constants import REFERENCE_GENERICS, SEQUENCE_ANNOTATIONS
from implementation.references.instances.python_assignment_effects import (
    PythonAssignmentEffects,
)
from implementation.references.protocols import (
    PythonAnnotationResolverContract,
    PythonReferenceContextContract,
)


class PythonInstanceOwner:
    """Responsibilities: _assignment owner resolution_, _container annotation resolution_."""

    _context: PythonReferenceContextContract
    _ast_module_adapter: PythonAstTraversalAdapterProtocol

    def _assignment_owner(self, value: ast.AST, owner: str) -> str:
        """Responsibilities: _assigned value owner resolution_."""
        match value:
            case ast.Call():
                return self._context.attribute_owner(value, owner)
            case ast.Name(id=name):
                return self._context.bindings().instance_owner(name, value)
            case ast.Attribute():
                attribute_owner = self._context.attribute_owner(value, owner)
                if attribute_owner:
                    return attribute_owner
                return ""
            case _:
                return ""

    def _annotation_owner(
        self,
        annotation: ast.expr,
        annotation_resolver: PythonAnnotationResolverContract,
    ) -> str:
        """Responsibilities: _annotation instance owner resolution_."""
        container = self.container_name(annotation)
        if container:
            return container
        return self._context.name_resolver().annotation_name(annotation_resolver, annotation, set(REFERENCE_GENERICS))

    def __init__(
        self,
        context: PythonReferenceContextContract,
        ast_module_adapter: PythonAstTraversalAdapterProtocol,
    ) -> None:
        """Responsibilities: _owner resolution context_."""
        self._context: PythonReferenceContextContract = context
        self._ast_module_adapter = ast_module_adapter

    def container_name(self, annotation: ast.expr) -> str:
        """Responsibilities: _collection receiver type extraction_."""
        match annotation:
            case ast.Subscript(value=ast.Name(id=container_name)) if container_name in SEQUENCE_ANNOTATIONS:
                return container_name
            case _:
                return ""

    def owner(
        self,
        node: ast.AST,
        owner: str,
        annotation_resolver: PythonAnnotationResolverContract,
    ) -> str:
        """Responsibilities: _assigned instance owner_."""
        effects = PythonAssignmentEffects(node, self._ast_module_adapter)
        value = effects.assigned_value()
        annotation = effects.declared_annotation()
        value_owner = self._assignment_owner(value, owner)
        if value_owner:
            return value_owner
        return self._annotation_owner(annotation, annotation_resolver)
