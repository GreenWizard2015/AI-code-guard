from __future__ import annotations

import ast
from typing import Any

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.references.instances.protocols import (
    PythonInstanceBindingAnalysisOptionsContract,
)
from implementation.references.instances.python_assignment_effects import (
    PythonAssignmentEffects,
)
from implementation.references.protocols import (
    PythonAnnotatedInstanceBindingsContract,
    PythonInstanceBindingSourceContract,
    PythonInstanceOwnerContract,
    PythonReferenceContextContract,
)
from implementation.references.request_values import PythonPropertyAssignment, PythonReferenceLocation


class PythonInstanceBindingAnalysis:
    """Responsibilities: _single binding analysis_, _instance alias ownership_."""

    _source: PythonInstanceBindingSourceContract
    _context: PythonReferenceContextContract
    _owner_resolver: PythonInstanceOwnerContract
    _annotated_bindings: PythonAnnotatedInstanceBindingsContract
    _ast_module_adapter: PythonAstTraversalAdapterProtocol

    def _record_name_alias(self, target: ast.Name) -> None:
        """Responsibilities: _named instance alias recording_."""
        node = self._source.node
        owner = self._source.owner
        instance_type: Any = self._owner_resolver.owner(
            node,
            owner,
            self._source.annotation_resolver,
        )
        effects = PythonAssignmentEffects(node, self._ast_module_adapter)
        element = self._context.collection_element_owner(effects.assigned_value(), owner)
        self._context.bindings().record_binding(
            target.id,
            instance_type,
            element,
            node,
        )

    def _record_property_alias(self, target: ast.Attribute) -> None:
        """Responsibilities: _property instance alias recording_."""
        owner = self._source.owner
        if not owner:
            return
        if self._context.attribute_owner(target.value, owner) != owner:
            return
        node = self._source.node
        value_owner = self._owner_resolver.owner(
            node,
            owner,
            self._source.annotation_resolver,
        )
        request = PythonPropertyAssignment(owner, target.attr, value_owner, PythonReferenceLocation(node))
        self._context.properties().record(request)

    def _record_annotation_alias(self) -> None:
        """Responsibilities: _annotation-only instance binding_."""
        node = self._source.node
        match node:
            case ast.AnnAssign(target=ast.Name(id=name), annotation=annotation):
                pass
            case _:
                return
        if self._owner_resolver.container_name(annotation):
            return
        instance_owner = self._owner_resolver.owner(
            node,
            self._source.owner,
            self._source.annotation_resolver,
        )
        self._context.bindings().record_binding(
            name,
            instance_owner,
            "",
            node,
        )

    def _record_alias(self) -> None:
        """Responsibilities: _known instance alias recording_."""
        node = self._source.node
        effects = PythonAssignmentEffects(node, self._ast_module_adapter)
        match node:
            case ast.AnnAssign() if not effects.runtime_value_present():
                self._record_annotation_alias()
                return
        for target in effects.assignment_targets():
            match target:
                case ast.Name():
                    self._record_name_alias(target)
                case ast.Attribute():
                    self._record_property_alias(target)

    def __init__(self, options: PythonInstanceBindingAnalysisOptionsContract) -> None:
        """Responsibilities: _binding analysis state initialization_."""
        self._source: PythonInstanceBindingSourceContract = options.source
        self._context: PythonReferenceContextContract = options.context
        self._owner_resolver: PythonInstanceOwnerContract = options.owner_resolver
        self._annotated_bindings: PythonAnnotatedInstanceBindingsContract = options.annotated_bindings
        self._ast_module_adapter = options.ast_module_adapter

    def collect_annotations(self, receiver_owner: str = "") -> None:
        """Responsibilities: _annotated binding collection_."""
        node = self._source.node
        resolver = self._source.annotation_resolver
        self._annotated_bindings.collect_function_parameters(
            node,
            resolver,
            receiver_owner,
        )
        match node:
            case ast.AnnAssign():
                self._annotated_bindings.collect_annotation(
                    node,
                    self._source.owner,
                    resolver,
                )

    def collect(self, receiver_owner: str = "") -> None:
        """Responsibilities: _single binding collection_."""
        self.collect_annotations(receiver_owner)
        self._record_alias()
