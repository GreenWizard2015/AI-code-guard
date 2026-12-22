from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.types import JsonObject


class PythonRetryWithoutOwnership:
    """Responsibilities: _attempt policy_, _loop limits_."""

    def _contains_call(self, subtree: ast.AST) -> bool:
        """Responsibilities: _invocation presence_."""
        found = False

        def visit(call_candidate: ast.AST) -> None:
            """Responsibilities: _invocation traversal_."""
            nonlocal found
            if found:
                return
            if call_candidate is not subtree:
                match call_candidate:
                    case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda():
                        return
            match call_candidate:
                case ast.Call():
                    found = True
                    return
            for child in self._node_index.children(call_candidate):
                visit(child)

        visit(subtree)
        return found

    def _contains_continue(self, subtree: ast.AST) -> bool:
        """Responsibilities: _continuation presence_."""
        pending = list(reversed(self._node_index.children(subtree)))
        while pending:
            candidate = pending.pop()
            match candidate:
                case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda():
                    continue
                case ast.While() | ast.For() | ast.AsyncFor():
                    continue
                case ast.Continue():
                    return True
            pending.extend(reversed(self._node_index.children(candidate)))
        return False

    def _retry_try_node(self, candidate: ast.AST) -> bool:
        """Responsibilities: _attempt try state_."""
        match candidate:
            case ast.Try():
                pass
            case _:
                return False
        has_call = any(self._contains_call(statement) for statement in candidate.body)
        if not has_call:
            return False
        return any(self._contains_continue(handler) for handler in candidate.handlers)

    def _nested_retry_boundary(self, descendant: ast.AST, retry_loop: ast.AST) -> bool:
        """Responsibilities: _attempt boundary state_."""
        if descendant is retry_loop:
            return False
        match descendant:
            case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda() | ast.While() | ast.For() | ast.AsyncFor():
                return True
            case _:
                return False

    def _retry_loop(self, node: ast.AST) -> bool:
        """Responsibilities: _unbounded while-loop recognition_."""
        match node:
            case ast.While():
                match node.test:
                    case ast.Constant():
                        return bool(node.test.value)
            case _:
                return False
        return False

    def _has_unbounded_retry(self, retry_loop: ast.While) -> bool:
        """Responsibilities: _attempt owner state_."""
        found = False

        def visit(loop_descendant: ast.AST) -> None:
            """Responsibilities: _loop body state_."""
            nonlocal found
            if found:
                return
            if self._nested_retry_boundary(loop_descendant, retry_loop):
                return
            if self._retry_try_node(loop_descendant):
                found = True
                return
            for child in self._node_index.children(loop_descendant):
                visit(child)

        for statement in retry_loop.body:
            visit(statement)
        return found

    def __init__(self, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _attempt initialization_."""
        self._rule_id: str = "retry-without-ownership"
        self._node_index: PythonAstNodeIndexContract = node_index

    def retry_loops(self, tree: ast.Module) -> list[ast.While]:
        """Responsibilities: _attempt loop ownership_."""
        loops: list[ast.While] = []
        for node in self._node_index.nodes(tree):
            match node:
                case ast.While():
                    if self._retry_loop(node):
                        loops.append(node)
        return loops

    def issues(self, tree: ast.Module) -> list[JsonObject]:
        """Responsibilities: _attempt owner violations_."""
        return [
            {"line": node.lineno - 1, "kind": self._rule_id, "name": ""}
            for node in self.retry_loops(tree)
            if self._has_unbounded_retry(node)
        ]
