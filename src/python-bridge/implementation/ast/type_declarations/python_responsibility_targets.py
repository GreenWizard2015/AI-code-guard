from __future__ import annotations

import ast
from collections.abc import Iterable

from implementation.ast.protocols import PythonAstNodeIndexContract, PythonAstSourceAdapterProtocol
from implementation.rules.constants import PYTHON_FUNCTION_KIND, PYTHON_PROTOCOL_NAME
from implementation.types import JsonObject, PythonASTLocatedNode


class PythonResponsibilityTargets:
    """Responsibilities: _responsibility target collection_, _field record classification_."""

    _targets: list[JsonObject]
    _source_adapter: PythonAstSourceAdapterProtocol

    def _documentation(self, documented_node: ast.AST) -> str:
        """Responsibilities: _Python documentation access_."""
        match documented_node:
            case ast.Module() | ast.ClassDef() | ast.FunctionDef() | ast.AsyncFunctionDef():
                pass
            case _:
                return ""
        result = self._source_adapter.docstring(documented_node, clean=False)
        if not result.available:
            return ""
        return result.text

    def _is_protocol(self, node: ast.ClassDef) -> bool:
        """Responsibilities: _Python declarations classification_."""
        for base in node.bases:
            match base:
                case ast.Name(id=name) if name == PYTHON_PROTOCOL_NAME:
                    return True
                case ast.Attribute(attr=name) if name == PYTHON_PROTOCOL_NAME:
                    return True
        return False

    def _is_field_record(self, node: ast.ClassDef) -> bool:
        """Responsibilities: _field-only class recognition_."""
        body = node.body
        match body:
            case [ast.Expr(value=ast.Constant(value=str())), *_]:
                body = body[1:]
            case _:
                pass
        if not body:
            return False
        for statement in body:
            match statement:
                case ast.AnnAssign():
                    continue
                case _:
                    return False
        return True

    def _target(
        self,
        kind: str,
        name: str,
        responsibility_node: PythonASTLocatedNode,
        documentation: str,
    ) -> JsonObject:
        """Responsibilities: _Python responsibility targets collection_."""
        return {
            "kind": kind,
            "name": name,
            "line": responsibility_node.lineno - 1,
            "documentation": documentation,
        }

    def _record_method_target(
        self,
        callable_node: ast.AST,
        parent: ast.ClassDef,
    ) -> None:
        """Responsibilities: _class method target recording_."""
        match callable_node:
            case ast.FunctionDef() | ast.AsyncFunctionDef():
                pass
            case _:
                return
        if self._is_protocol(parent):
            return
        target = self._target(
            "method",
            callable_node.name,
            callable_node,
            self._documentation(callable_node),
        )
        self._targets.append(target)

    def _class_method_target(self, callable_candidate: ast.AST) -> bool:
        """Responsibilities: _class method target collection_."""
        match callable_candidate:
            case ast.FunctionDef() | ast.AsyncFunctionDef() as callable_node:
                pass
            case _:
                return False
        parents = self._node_index.parents(callable_node)
        match parents:
            case [ast.ClassDef() as parent, *_]:
                self._record_method_target(callable_node, parent)
                return True
            case _:
                return False

    def _append_callable_target(self, callable_candidate: ast.AST) -> None:
        """Responsibilities: _aggregation Python callable responsibility_."""
        match callable_candidate:
            case ast.FunctionDef() | ast.AsyncFunctionDef() as callable_node:
                pass
            case _:
                return
        if self._class_method_target(callable_node):
            return
        self._targets.append(
            self._target(
                PYTHON_FUNCTION_KIND,
                callable_node.name,
                callable_node,
                self._documentation(callable_node),
            ),
        )

    def _append_node_target(self, visited_node: ast.AST) -> None:
        """Responsibilities: _Python responsibility targets collection_."""
        match visited_node:
            case ast.ClassDef(name=name) as class_node:
                kind = "interface" if self._is_protocol(class_node) else "class"
                if kind == "class":
                    if self._is_field_record(class_node):
                        kind = "record"
                self._targets.append(
                    self._target(
                        kind,
                        name,
                        class_node,
                        self._documentation(class_node),
                    ),
                )
            case ast.FunctionDef() | ast.AsyncFunctionDef():
                self._append_callable_target(visited_node)

    def __init__(
        self,
        tree: ast.Module,
        node_index: PythonAstNodeIndexContract,
        source_adapter: PythonAstSourceAdapterProtocol,
    ) -> None:
        """Responsibilities: _initialization Python responsibility target_."""
        self._tree: ast.Module = tree
        self._node_index: PythonAstNodeIndexContract = node_index
        self._source_adapter = source_adapter
        self._targets = []

    def collect(self) -> list[JsonObject]:
        """Responsibilities: _Python responsibility targets collection_."""
        return self.collect_nodes(self._node_index.nodes(self._tree))

    def collect_nodes(self, nodes: Iterable[ast.AST]) -> list[JsonObject]:
        """Responsibilities: _Python responsibility targets collection_."""
        self._targets.clear()
        for node in nodes:
            self._append_node_target(node)
        return list(self._targets)
