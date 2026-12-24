from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonTimeAdapterProtocol
from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol, PythonAstNodeIndexContract
from implementation.ast.type_declarations.annotation_names import AnnotationNames
from implementation.references.alias_types import CallablePythonReferenceOperation
from implementation.references.calls.python_call_assignment import PythonCallAssignment
from implementation.references.calls.python_call_binding import PythonCallBinding
from implementation.references.calls.python_call_reference_options import (
    PythonCallReferenceOptions,
)
from implementation.references.instances.constants import PYTHON_INSTANCE_COLLECTION_CATEGORY
from implementation.references.instances.python_instance_collector import (
    PythonInstanceCollector,
)
from implementation.references.protocols import (
    PythonAnnotationResolverContract,
    PythonCallReturnsContract,
    PythonCallReturnStateContract,
    PythonReferenceBuilderContract,
    PythonReferenceCollectorOptionsContract,
    PythonReferenceContextContract,
    PythonReferenceSourceContract,
    PythonReferenceStateContract,
)
from implementation.references.python_reference import PythonReference
from implementation.references.python_reference_source import (
    PythonReferenceSource,
)
from implementation.rules.constants import PYTHON_REFERENCE_COLLECTION_STAGE
from implementation.types import JsonObject, PythonASTLocatedNode


class PythonReferenceCollector:
    """Responsibilities: _reference context construction_, _timed reference collection_."""

    _tree: ast.Module
    _call_returns: PythonCallReturnsContract
    _call_return_state: PythonCallReturnStateContract
    _state: PythonReferenceStateContract
    _node_index: PythonAstNodeIndexContract
    _context_source: PythonReferenceSourceContract
    _reference_builder: PythonReferenceBuilderContract
    _performance_counter: PythonTimeAdapterProtocol
    _node_factory: PythonAstNodeFactoryAdapterProtocol

    def _timed(self, name: str, operation: CallablePythonReferenceOperation) -> None:
        """Responsibilities: _reference collection timing_."""
        started = self._performance_counter.perf_counter()
        try:
            operation()
        finally:
            self._timings.update({name: self._performance_counter.elapsed_milliseconds(started)})

    def _append_call_args(
        self,
        call_expression: ast.AST,
    ) -> None:
        """Responsibilities: _collection references invocation arguments_."""
        match call_expression:
            case ast.Call(args=args, keywords=keywords):
                values: list[ast.expr] = [*args, *(item.value for item in keywords)]
            case _:
                return
        for value in values:
            reference = self._reference_builder.for_expression(
                value,
                self._state.current_owner(),
            )
            if reference:
                self._state.append_reference(reference)

    def _container_values(self, container_expression: ast.AST) -> list[ast.expr]:
        """Responsibilities: _extraction values supported container_."""
        match container_expression:
            case ast.Dict(values=values):
                return [value for value in values if value is not None]
            case ast.List(elts=elements) | ast.Set(elts=elements) | ast.Tuple(elts=elements):
                return elements
            case _:
                return []

    def _append_container(
        self,
        container_expression: ast.AST,
    ) -> None:
        """Responsibilities: _collection references nested container_."""
        values = self._container_values(container_expression)
        if not values:
            return
        for value in values:
            reference = self._reference_builder.for_expression(
                value,
                self._state.current_owner(),
            )
            if reference:
                self._state.append_reference(reference)

    def _append_call(
        self,
        call_expression: ast.Call,
    ) -> None:
        """Responsibilities: _call reference collection_."""
        assignment = PythonCallAssignment(call_expression, self._node_index)
        binding = PythonCallBinding(
            assignment.target_name(),
            assignment.annotation_name(),
            self._deferred_callable(call_expression),
        )
        options = PythonCallReferenceOptions(
            call_expression,
            self._state.current_owner(),
            binding,
        )
        reference = self._reference_builder.for_call(options)
        if reference:
            self._state.append_reference(reference)
        self._append_call_args(call_expression)

    def _append_value_reference(
        self,
        value_statement: PythonASTLocatedNode,
    ) -> None:
        """Responsibilities: _assigned value reference collection_."""
        reference = self._reference_builder.for_value(
            value_statement,
            self._state.current_owner(),
        )
        if reference:
            self._state.append_reference(reference)

    def _append_node(self, ast_node: ast.AST) -> None:
        """Responsibilities: _AST reference dispatch_."""
        match ast_node:
            case ast.Call() as call_expression:
                self._append_call(call_expression)
            case (ast.Assign() | ast.AnnAssign() | ast.Return() | ast.keyword()) as value_statement:
                self._append_value_reference(value_statement)
            case ast.Dict() | ast.List() | ast.Set() | ast.Tuple() as container_expression:
                self._append_container(container_expression)

    def _deferred_callable(self, call_site: ast.AST) -> bool:
        """Responsibilities: _deferred call scope detection_."""
        callable_count = 0
        current = call_site
        while True:
            parents = self._node_index.parents(current)
            if not parents:
                return False
            current = parents[-1]
            match current:
                case ast.Lambda():
                    return True
                case ast.FunctionDef() | ast.AsyncFunctionDef():
                    callable_count += 1
                    if callable_count > 1:
                        return True

    def _collect_references(self, source_node: ast.AST) -> None:
        """Responsibilities: _ordered reference traversal_, _class owner restoration_."""
        original_owner = self._state.current_owner()
        pending = [(source_node, original_owner)]
        try:
            while pending:
                current, owner = pending.pop()
                match current:
                    case ast.ClassDef(name=name):
                        self._state.assign_owner(name)
                    case _:
                        self._state.assign_owner(owner)
                self._append_node(current)
                pending.extend(
                    (child, self._state.current_owner()) for child in reversed(self._node_index.children(current))
                )
        finally:
            self._state.assign_owner(original_owner)

    def _collect_reference_data(
        self,
        annotation_resolver: PythonAnnotationResolverContract,
        reference_context: PythonReferenceContextContract,
    ) -> None:
        """Responsibilities: _reference data collection_."""
        instances = PythonInstanceCollector(
            self._tree,
            reference_context,
            self._node_index,
            self._node_factory,
        )
        self._timed(
            "call-returns",
            lambda: self._call_returns.collect_call_returns(self._tree, reference_context),
        )
        self._timed(
            PYTHON_INSTANCE_COLLECTION_CATEGORY,
            lambda: instances.collect_instances(annotation_resolver),
        )
        self._timed("instance-aliases", instances.collect_for_aliases)
        self._timed(
            PYTHON_REFERENCE_COLLECTION_STAGE,
            lambda: self._collect_references(self._tree),
        )

    def __init__(
        self,
        options: PythonReferenceCollectorOptionsContract,
        performance_counter: PythonTimeAdapterProtocol,
        node_factory: PythonAstNodeFactoryAdapterProtocol,
    ) -> None:
        """Responsibilities: _initialization reference collection dependencies_."""
        self._tree: ast.Module = options.tree
        self._performance_counter = performance_counter
        self._node_factory = node_factory
        self._call_returns: PythonCallReturnsContract = options.call_returns
        self._call_return_state: PythonCallReturnStateContract = options.call_return_state
        self._state = options.state
        self._node_index: PythonAstNodeIndexContract = options.node_index
        self._context_source = PythonReferenceSource(
            self._tree,
            self._node_index,
            self._call_return_state,
        )
        annotation_resolver = AnnotationNames(self._node_index)
        reference_context = self._context_source.context(annotation_resolver)
        self._reference_builder = PythonReference(reference_context, self._node_factory)
        self._timings: dict[str, float] = {}

    def timings_data(self) -> dict[str, float]:
        """Responsibilities: _reference timing output_."""
        return {f"call-references.{name}": duration for name, duration in self._timings.items()}

    def collect_references(self) -> list[JsonObject]:
        """Responsibilities: _collection output normalization callable_."""
        annotation_resolver = AnnotationNames(self._node_index)
        reference_context = self._context_source.context(annotation_resolver)
        self._reference_builder = PythonReference(reference_context, self._node_factory)
        self._state.clear_references()
        self._call_return_state.state_cleanup()
        self._timings.clear()
        self._collect_reference_data(annotation_resolver, reference_context)
        return self._state.references()
