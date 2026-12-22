import ast
import builtins

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.references.protocols import PythonAssignmentAliasContract
from implementation.rules.types import (
    PythonAstLocatedNodeListIndex,
    PythonScopeAliasHistories,
    PythonScopeAliasHistoryData,
)
from implementation.types import JsonObject, PythonASTLocatedNode


class PythonScopeAliasHistory:
    """Responsibilities: _scope assignment history_, _positioned alias resolution_."""

    def _scope_chain(self, node: ast.AST) -> list[ast.AST]:
        """Responsibilities: _enclosing scope collection_."""
        scopes: list[ast.AST] = []
        current: ast.AST = node
        while True:
            parents = self._node_index.parents(current)
            if not parents:
                return scopes
            parent = parents[0]
            match parent:
                case ast.Module() | ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda() | ast.ClassDef():
                    scopes.append(parent)
            current = parent

    def _timeline_entries(self, timeline: list[JsonObject]) -> list[JsonObject]:
        """Responsibilities: _alias timeline validation_."""
        entries: list[JsonObject] = []
        for entry in timeline:
            match entry["line"]:
                case builtins.int():
                    entries.append(entry)
        return entries

    def _latest_entry_index(self, lines: list[int], use_line: int) -> int:
        """Responsibilities: _alias timeline position lookup_."""
        lower_bound = 0
        upper_bound = len(lines)
        while lower_bound < upper_bound:
            middle = (lower_bound + upper_bound) // 2
            if lines[middle] <= use_line:
                lower_bound = middle + 1
            else:
                upper_bound = middle
        return lower_bound - 1

    def _lookup(
        self,
        history: PythonScopeAliasHistoryData,
        alias_name: str,
        use_line: int,
    ) -> JsonObject:
        """Responsibilities: _alias timeline lookup_."""
        timeline = history.get(alias_name)
        if timeline is None:
            return {"found": False, "target": alias_name}
        valid_entries = self._timeline_entries(timeline)
        lines: list[int] = []
        for entry in valid_entries:
            match entry["line"]:
                case builtins.int() as line:
                    lines.append(line)
        index = self._latest_entry_index(lines, use_line)
        if index < 0:
            return {"found": False, "target": alias_name}
        return {"found": True, "target": valid_entries[index]["target"]}

    def _owner_assignments(self, owner_scope: ast.AST) -> list[PythonASTLocatedNode]:
        """Responsibilities: _scope-owned assignment selection_."""
        assignments: list[PythonASTLocatedNode] = []
        for item in self._node_index.nodes(owner_scope):
            match item:
                case ast.Assign() | ast.AnnAssign():
                    item_scopes = self._scope_chain(item)
                    if item_scopes and item_scopes[0] is owner_scope:
                        assignments.append(item)
        return sorted(
            assignments,
            key=lambda item: (
                item.lineno,
                item.col_offset,
            ),
        )

    def _scope_history(self, scope: ast.AST) -> PythonScopeAliasHistoryData:
        """Responsibilities: _scoped alias history construction_."""
        cached = self._history_cache.get(scope)
        if cached is not None:
            return cached
        history: PythonScopeAliasHistoryData = {}
        if scope not in self._assignment_cache:
            self._assignment_cache.update({scope: self._owner_assignments(scope)})
        for assignment in self._assignment_cache[scope]:
            for name, target in self._alias_source.assignment_aliases(assignment).items():
                history.setdefault(name, []).append({"line": assignment.lineno, "target": target})
        self._history_cache.update({scope: history})
        return history

    def __init__(
        self,
        node_index: PythonAstNodeIndexContract,
        alias_source: PythonAssignmentAliasContract,
    ) -> None:
        """Responsibilities: _alias index initialization_."""
        self._node_index: PythonAstNodeIndexContract = node_index
        self._alias_source: PythonAssignmentAliasContract = alias_source
        self._assignment_cache: PythonAstLocatedNodeListIndex = {}
        self._history_cache: PythonScopeAliasHistories = {}

    def resolve_scope(self, scope: ast.AST, name: str, line: int) -> JsonObject:
        """Responsibilities: _scope alias chain_."""
        resolved = name
        seen: set[str] = set()
        found = False
        while resolved not in seen:
            resolution = self._lookup(self._scope_history(scope), resolved, line)
            if not bool(resolution["found"]):
                return {"found": found, "target": resolved}
            found = bool(resolution["found"])
            seen.add(resolved)
            resolved = str(resolution["target"])
        return {"found": found, "target": resolved}

    def resolve(self, node: ast.AST, name: str, line: int) -> JsonObject:
        """Responsibilities: _scoped alias lookup_."""
        for scope in self._scope_chain(node):
            resolution = self.resolve_scope(scope, name, line)
            if bool(resolution["found"]):
                return resolution
        return {"found": False, "target": name}
