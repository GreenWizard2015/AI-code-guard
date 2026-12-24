from __future__ import annotations

import ast
from collections.abc import Iterator

from implementation.ast.adapter_protocols import (
    PythonAstFieldNodesContract,
    PythonAstTextResultContract,
)
from implementation.ast.data_models import PythonAstFieldNodes, PythonAstTextResult
from implementation.ast.protocols import (
    PythonAstNodeFactoryAdapterProtocol,
    PythonAstTraversalAdapterProtocol,
)


class PythonAstTraversalAdapter(PythonAstTraversalAdapterProtocol, PythonAstNodeFactoryAdapterProtocol):
    """Responsibilities: _Python AST module adaptation_, _node traversal_, _node construction_."""

    def walk(self, root: ast.AST) -> Iterator[ast.AST]:
        """Responsibilities: _AST breadth-first traversal_."""
        return ast.walk(root)

    def children(self, node: ast.AST) -> Iterator[ast.AST]:
        """Responsibilities: _immediate AST child traversal_."""
        return ast.iter_child_nodes(node)

    def child_fields(self, node: ast.AST) -> Iterator[PythonAstFieldNodesContract]:
        """Responsibilities: _AST field child grouping_."""
        for field_name, field_value in ast.iter_fields(node):
            match field_value:
                case ast.AST() as child:
                    field_nodes = [child]
                case list() as values:
                    field_nodes = values
                case _:
                    field_nodes = []
            yield PythonAstFieldNodes(field_name, field_nodes)

    def dump(self, node: ast.AST, include_attributes: bool) -> str:
        """Responsibilities: _AST node representation_."""
        return ast.dump(node, include_attributes=include_attributes)

    def syntax_tree(self, source: str, mode: str) -> ast.AST:
        """Responsibilities: _AST syntax construction_."""
        return ast.parse(source, mode=mode)

    def increment_lineno(self, node: ast.AST, amount: int) -> ast.AST:
        """Responsibilities: _AST source-line adjustment_."""
        return ast.increment_lineno(node, amount)

    def source_segment(self, source: str, node: ast.AST) -> PythonAstTextResultContract:
        """Responsibilities: _AST source segment lookup_."""
        segment = ast.get_source_segment(source, node)
        if segment is None:
            return PythonAstTextResult(available=False, text="")
        return PythonAstTextResult(available=True, text=segment)

    def empty_node(self) -> ast.AST:
        """Responsibilities: _empty AST node construction_."""
        return ast.AST()

    def none_constant(self) -> ast.Constant:
        """Responsibilities: _None AST constant construction_."""
        return ast.Constant(value=None)

    def empty_module(self) -> ast.Module:
        """Responsibilities: _empty AST module construction_."""
        return ast.Module(body=[], type_ignores=[])

    def context(self) -> ast.Load:
        """Responsibilities: _expression context construction_."""
        return ast.Load()

    def name_expression(self, identifier: str) -> ast.Name:
        """Responsibilities: _name expression construction_."""
        return ast.Name(id=identifier, ctx=self.context())

    def attribute_expression(self, value: ast.expr, name: str) -> ast.Attribute:
        """Responsibilities: _attribute expression construction_."""
        return ast.Attribute(value=value, attr=name, ctx=self.context())
