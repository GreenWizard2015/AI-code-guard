from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonAstTraversalAdapterProtocol


class CallableExceptionBindings:
    """Responsibilities: _callable handler traversal_, _exception target name mapping_."""

    _traversal: PythonAstTraversalAdapterProtocol

    def _binding_nodes(self) -> list[ast.AST]:
        """Responsibilities: _local binding nodes_."""
        binding_nodes: list[ast.AST] = []
        pending: list[ast.AST] = list(self._body)
        while pending:
            node = pending.pop()
            match node:
                case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda() | ast.ClassDef():
                    continue
                case ast.ExceptHandler() | ast.With() | ast.AsyncWith() | ast.Match():
                    binding_nodes.append(node)
                case _:
                    pass
            pending.extend(self._traversal.children(node))
        return binding_nodes

    def _append_local_names(self, node: ast.AST, names: set[str]) -> None:
        """Responsibilities: _binding name accumulation_."""
        match node:
            case ast.With() | ast.AsyncWith():
                for item in node.items:
                    if item.optional_vars is not None:
                        names.update(self._target_names(item.optional_vars))
            case ast.Match() as match_node:
                for case in match_node.cases:
                    names.update(self._pattern_names(case.pattern))
            case _:
                pass

    def _target_names(self, target: ast.expr) -> set[str]:
        """Responsibilities: _with target binding inventory_."""
        names: set[str] = set()
        for node in self._traversal.walk(target):
            match node:
                case ast.Name(id=str() as name):
                    names.add(name)
                case _:
                    pass
        return names

    def _pattern_names(self, pattern: ast.pattern) -> set[str]:
        """Responsibilities: _pattern binding extraction_."""
        names: set[str] = set()
        for node in self._traversal.walk(pattern):
            match node:
                case ast.MatchAs(name=str() as name):
                    names.add(name)
                case ast.MatchStar(name=str() as name):
                    names.add(name)
                case ast.MatchMapping(rest=str() as name):
                    names.add(name)
                case _:
                    pass
        return names

    def __init__(self, body: list[ast.stmt], traversal: PythonAstTraversalAdapterProtocol) -> None:
        """Responsibilities: _exception target input ownership_."""
        self._body: list[ast.stmt] = body
        self._traversal = traversal

    def handlers(self) -> list[ast.ExceptHandler]:
        """Responsibilities: _callable exception handler collection_."""
        handlers: list[ast.ExceptHandler] = []
        for node in self._binding_nodes():
            match node:
                case ast.ExceptHandler() as handler:
                    handlers.append(handler)
                case _:
                    pass
        return handlers

    def names(self) -> list[str]:
        """Responsibilities: _callable exception target names_."""
        bindings: list[str] = []
        for handler in self.handlers():
            match handler.name:
                case str() as exception_name:
                    bindings.append(exception_name)
                case _:
                    pass
        return bindings

    def local_names(self) -> list[str]:
        """Responsibilities: _local binding names_."""
        names: set[str] = set()
        for node in self._binding_nodes():
            self._append_local_names(node, names)
        return sorted(names)
