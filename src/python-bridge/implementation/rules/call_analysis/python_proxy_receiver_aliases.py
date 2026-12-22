from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.references.aliases.python_proxy_scope_alias_index import (
    PythonProxyScopeAliasIndex,
)
from implementation.references.protocols import PythonProxyScopeAliasIndexContract
from implementation.rules.constants import PYTHON_FUNCTION_KIND
from implementation.types import (
    PythonAstParents,
    PythonProxyAliasAssignment,
    PythonProxyAliasRecords,
)


class PythonProxyReceiverAliases(ast.NodeVisitor):
    """Responsibilities: _lexical receiver alias indexing_, _proxy owner resolution_."""

    _traversal: PythonAstTraversalAdapterProtocol

    def generic_visit(self, node: ast.AST) -> dict[str, str]:
        """Responsibilities: _unclassified expression dispatch_."""
        _ = node
        return {}

    def visit_Name(self, node: ast.Name) -> dict[str, str]:
        """Responsibilities: _name expression dispatch_."""
        return {"name": node.id}

    def visit_Attribute(self, node: ast.Attribute) -> dict[str, str]:
        """Responsibilities: _attribute expression dispatch_."""
        owner = self._name(node.value)
        if not owner:
            return {}
        return {"attribute": node.attr, "owner": owner}

    def visit_Call(self, node: ast.Call) -> dict[str, str]:
        """Responsibilities: _call expression dispatch_."""
        function = self.visit(node.func)
        owner = function.get("owner", "")
        if owner:
            return {"call_attribute": owner}
        name = function.get("name", "")
        if name:
            return {"call_name": name}
        return {}

    def visit_Lambda(self, node: ast.Lambda) -> dict[str, str]:
        """Responsibilities: _lambda receiver dispatch_."""
        body = self.visit(node.body)
        owner = body.get("call_attribute", "")
        if owner:
            return {"lambda_receiver": owner}
        name = body.get("call_name", "")
        if name:
            return {"lambda_callable": name}
        return {}

    def visit_Assign(self, node: ast.Assign) -> dict[str, str]:
        """Responsibilities: _assignment alias dispatch_."""
        if len(node.targets) != 1:
            return {}
        if self._capture_assignment_values:
            self._assignment_values_by_id[id(node)] = node.value
        return {
            "target": self._name(node.targets[0]),
            "value": self._name(node.value),
        }

    def visit_FunctionDef(self, node: ast.FunctionDef) -> dict[str, str]:
        """Responsibilities: _sync callable scope dispatch_."""
        _ = node
        return {"scope": PYTHON_FUNCTION_KIND}

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> dict[str, str]:
        """Responsibilities: _async callable scope dispatch_."""
        _ = node
        return {"scope": PYTHON_FUNCTION_KIND}

    def _name(self, candidate: ast.AST) -> str:
        """Responsibilities: _simple name normalization_."""
        match candidate:
            case ast.Name(id=name):
                return name
            case _:
                return ""

    def _collect_scope_aliases(
        self,
        scope: ast.AST,
    ) -> list[PythonProxyAliasAssignment]:
        """Responsibilities: _scoped receiver alias assignments_."""
        assignments: list[PythonProxyAliasAssignment] = []
        for node in self._traversal.walk(scope):
            if node is scope:
                continue
            if self._function_scope(node) is not scope:
                continue
            assignment = self.visit(node)
            target = assignment.get("target", "")
            value = assignment.get("value", "")
            if target and value:
                match node:
                    case ast.Assign():
                        assignments.append((node.lineno, target, value))
        return assignments

    def _scope_alias_index(
        self,
        scope: ast.AST,
    ) -> PythonProxyScopeAliasIndexContract:
        """Responsibilities: _scoped receiver alias index_."""
        key = id(scope)
        cached = self._scope_aliases_by_id.get(key)
        if cached is not None:
            return cached
        assignments = self._collect_scope_aliases(scope)
        records: PythonProxyAliasRecords = {}
        for assignment in assignments:
            target = assignment[1]
            records.setdefault(target, []).append(assignment)
        for target_records in records.values():
            target_records.sort(key=lambda assignment: assignment[0])
        index: PythonProxyScopeAliasIndexContract = PythonProxyScopeAliasIndex(records)
        self._scope_aliases_by_id.update({key: index})
        return index

    def _function_scope(self, syntax_node: ast.AST) -> ast.AST:
        """Responsibilities: _enclosing callable scope_."""
        current = syntax_node
        while True:
            parent_list = self._parents.get(id(current), [])
            if not parent_list:
                return self._tree
            for parent in parent_list:
                if self.visit(parent).get("scope"):
                    return parent
                current = parent
                break

    def __init__(self, tree: ast.AST, traversal: PythonAstTraversalAdapterProtocol) -> None:
        """Responsibilities: _initialization receiver aliases_."""
        self._tree: ast.AST = tree
        self._traversal = traversal
        self._parents: PythonAstParents = {}
        self._scope_aliases_by_id: dict[int, PythonProxyScopeAliasIndexContract] = {}
        self._assignment_values_by_id: dict[int, ast.AST] = {}
        self._capture_assignment_values: bool = False

    def configure(self) -> PythonAstParents:
        """Responsibilities: _receiver parent indexing_."""
        if self._parents:
            return self._parents
        parents: PythonAstParents = {}
        for parent in self._traversal.walk(self._tree):
            for child in self._traversal.children(parent):
                parents.setdefault(id(child), []).append(parent)
        self._parents.update(parents)
        return self._parents

    def valid(self, receiver_expression: ast.AST, name: str) -> bool:
        """Responsibilities: _valid receiver classification_."""
        return self.owner(receiver_expression, name) in {"self", "cls"}

    def _latest_lambda_callable_owner(
        self,
        scope: ast.AST,
        function_name: str,
        before_line: int,
    ) -> str:
        """Responsibilities: _lambda callable alias ownership_."""
        latest_assignment_line = -1
        latest_owner = ""
        self._assignment_values_by_id.clear()
        self._capture_assignment_values = True
        try:
            for node in self._traversal.walk(scope):
                if self._function_scope(node) is not scope:
                    continue
                match node:
                    case ast.Assign(lineno=line) if line < before_line:
                        assignment = self.visit(node)
                    case _:
                        continue
                if assignment.get("target") != function_name:
                    continue
                assignment_id = id(node)
                if assignment_id not in self._assignment_values_by_id or line <= latest_assignment_line:
                    continue
                latest_assignment_line = line
                latest_owner = self.visit(self._assignment_values_by_id[assignment_id]).get("owner", "")
        finally:
            self._assignment_values_by_id.clear()
            self._capture_assignment_values = False
        return latest_owner

    def lambda_receiver(self, lambda_expression: ast.AST) -> bool:
        """Responsibilities: _lambda receiver validation_."""
        match lambda_expression:
            case ast.Lambda():
                lambda_line = lambda_expression.lineno
            case _:
                return False
        details = self.visit(lambda_expression)
        direct_owner = details.get("lambda_receiver", "")
        if direct_owner:
            return self.valid(lambda_expression, direct_owner)
        function_name = details.get("lambda_callable", "")
        if not function_name:
            return False
        self.configure()
        scope = self._function_scope(lambda_expression)
        owner = self._latest_lambda_callable_owner(scope, function_name, lambda_line)
        if not owner:
            return False
        return self.valid(lambda_expression, owner)

    def owner(self, receiver_expression: ast.AST, name: str) -> str:
        """Responsibilities: _receiver owner resolution_."""
        self.configure()
        scope = self._function_scope(receiver_expression)
        match receiver_expression:
            case ast.expr(lineno=line):
                return self._scope_alias_index(scope).resolve(name, line)
            case _:
                return ""
