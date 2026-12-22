from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol, PythonAstNodeIndexContract
from implementation.ast.type_declarations.annotation_names import AnnotationNames
from implementation.references.instances.python_instance_bindings import (
    PythonInstanceBindings,
)
from implementation.references.protocols import (
    PythonAnnotationResolverContract,
    PythonInstanceBindingsContract,
    PythonReferenceContextContract,
)


class PythonInstanceCollector(ast.NodeVisitor):
    """Responsibilities: _annotated instance collection_, _for-alias collection_."""

    _current_owner: str
    _receiver_owner: str
    _collecting_instances: bool
    _collecting_for_aliases: bool

    def _visit_with_context(self, node: ast.AST, owner: str, receiver_owner: str) -> None:
        """Responsibilities: _contextual AST dispatch_."""
        previous_owner = self._current_owner
        previous_receiver_owner = self._receiver_owner
        self._current_owner = owner
        self._receiver_owner = receiver_owner
        self.visit(node)
        self._current_owner = previous_owner
        self._receiver_owner = previous_receiver_owner

    def _record_current(self, node: ast.AST) -> None:
        """Responsibilities: _current node analysis dispatch_."""
        if self._collecting_instances:
            self._binding_recorder.collect(
                node,
                self._current_owner,
                self._annotation_resolver,
                self._receiver_owner,
            )
            return
        if self._collecting_for_aliases:
            self._binding_recorder.record_for_alias(node, self._current_owner)

    def generic_visit(self, node: ast.AST) -> None:
        """Responsibilities: _ordinary node collection traversal_."""
        self._record_current(node)
        for child in self._node_index.children(node):
            self._visit_with_context(child, self._current_owner, "")

    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        """Responsibilities: _class-owned node collection traversal_."""
        previous_owner = self._current_owner
        self._current_owner = node.name
        self._record_current(node)
        for child in self._node_index.children(node):
            self._visit_with_context(child, self._current_owner, self._current_owner)
        self._current_owner = previous_owner

    def __init__(
        self,
        tree: ast.Module,
        context: PythonReferenceContextContract,
        node_index: PythonAstNodeIndexContract,
        node_factory: PythonAstNodeFactoryAdapterProtocol,
    ) -> None:
        """Responsibilities: _initialization AST context node_."""
        self._tree: ast.Module = tree
        self._node_index: PythonAstNodeIndexContract = node_index
        self._binding_recorder: PythonInstanceBindingsContract = PythonInstanceBindings(
            context,
            node_index,
            node_factory,
        )
        self._current_owner = ""
        self._receiver_owner = ""
        self._collecting_instances = False
        self._collecting_for_aliases = False
        self._annotation_resolver: PythonAnnotationResolverContract = AnnotationNames(node_index)

    def collect_instances(
        self,
        annotation_resolver: PythonAnnotationResolverContract,
    ) -> None:
        """Responsibilities: _collection instances module class_."""
        self._current_owner = ""
        self._receiver_owner = ""
        self._collecting_instances = True
        self._collecting_for_aliases = False
        self._annotation_resolver = annotation_resolver
        self.visit(self._tree)
        self._collecting_instances = False

    def collect_for_aliases(self) -> None:
        """Responsibilities: _collection aliases known instance_."""
        self._current_owner = ""
        self._receiver_owner = ""
        self._collecting_instances = False
        self._collecting_for_aliases = True
        self.visit(self._tree)
        self._collecting_for_aliases = False
