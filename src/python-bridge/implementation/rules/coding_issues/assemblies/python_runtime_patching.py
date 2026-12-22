from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.coding_issues.primary_rule_protocols import PythonPatchAliasContract
from implementation.rules.constants import PYTHON_INIT_METHOD, PYTHON_LINE_KEY, PYTHON_RUNTIME_PATCHING_KIND
from implementation.types import JsonObject


class PythonRuntimePatching:
    """Responsibilities: _patch call classification_, _callable replacement detection_."""

    _tree: ast.Module
    _node_index: PythonAstNodeIndexContract
    _aliases: PythonPatchAliasContract

    def _constructor_owner_field(
        self,
        constructor: ast.AST,
        target: ast.Attribute,
        receiver_name: str,
    ) -> bool:
        """Responsibilities: _constructor field ownership_."""
        current = constructor
        while True:
            parents = self._node_index.parents(current)
            if not parents:
                return False
            current = parents[0]
            match current:
                case ast.ClassDef() as class_node:
                    match target.value:
                        case ast.Name(id=name) if name == receiver_name:
                            return target.attr not in self._class_method_names(class_node)
                        case _:
                            return False

    def _constructor_assignment(self, constructor: ast.AST, target: ast.Attribute) -> bool:
        """Responsibilities: _constructor callback assignment_."""
        match constructor:
            case ast.FunctionDef(name=method_name) as function if method_name == PYTHON_INIT_METHOD:
                parameters = [*function.args.posonlyargs, *function.args.args]
            case ast.AsyncFunctionDef(name=method_name) as function if method_name == PYTHON_INIT_METHOD:
                parameters = [*function.args.posonlyargs, *function.args.args]
            case _:
                return False
        if not parameters:
            return False
        receiver_name = parameters[0].arg
        match target.value:
            case ast.Name(id=name) if name == receiver_name:
                return self._constructor_owner_field(function, target, receiver_name)
            case _:
                return False

    def _constructor_field_initialization(self, assignment: ast.AST, target: ast.AST) -> bool:
        """Responsibilities: _constructor field initialization_."""
        match target:
            case ast.Attribute():
                pass
            case _:
                return False
        current = assignment
        while True:
            parents = self._node_index.parents(current)
            if not parents:
                return False
            current = parents[0]
            match current:
                case ast.FunctionDef() | ast.AsyncFunctionDef():
                    return self._constructor_assignment(current, target)
                case ast.ClassDef():
                    return False

    def _class_method_names(self, class_node: ast.ClassDef) -> set[str]:
        """Responsibilities: _class callable name collection_."""
        method_names: set[str] = set()
        for member in class_node.body:
            match member:
                case ast.FunctionDef(name=name) | ast.AsyncFunctionDef(name=name):
                    method_names.add(name)
        return method_names

    def _callable_assignment(
        self,
        assignment_node: ast.AST,
        targets: list[ast.expr],
        value: ast.expr,
    ) -> bool:
        """Responsibilities: _callable target replacement analysis_."""
        if not self._aliases.callable_replacement(value):
            return False
        for target in targets:
            match target:
                case ast.Attribute() as attribute:
                    if self._constructor_field_initialization(assignment_node, attribute):
                        continue
                    return True
        return False

    def _issue_line(self, issue: JsonObject) -> int:
        """Responsibilities: _diagnostic source ordering_."""
        line = issue.get(PYTHON_LINE_KEY)
        match line:
            case bool():
                return -1
            case int() as line_number:
                return line_number
            case _:
                return -1

    def _issues_for_node(self, node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _patch diagnostic entries_."""
        patch_call = self._aliases.patch_call(node)
        replacement = self.callable_replacement(node)
        dynamic_replacement = self._aliases.dynamic_replacement(node)
        match node:
            case ast.Call(lineno=line) if patch_call or dynamic_replacement:
                return [{PYTHON_LINE_KEY: line - 1, "kind": PYTHON_RUNTIME_PATCHING_KIND}]
            case ast.Assign(lineno=line) | ast.AnnAssign(lineno=line) if replacement:
                return [{PYTHON_LINE_KEY: line - 1, "kind": PYTHON_RUNTIME_PATCHING_KIND}]
            case _:
                return []

    def __init__(
        self,
        tree: ast.Module,
        node_index: PythonAstNodeIndexContract,
        aliases: PythonPatchAliasContract,
    ) -> None:
        """Responsibilities: _module patch analysis initialization_."""
        self._tree = tree
        self._node_index = node_index
        self._aliases = aliases

    def callable_replacement(self, assignment_node: ast.AST) -> bool:
        """Responsibilities: _attribute callable replacement classification_."""
        match assignment_node:
            case ast.Assign(targets=targets, value=value):
                return self._callable_assignment(assignment_node, targets, value)
            case ast.AnnAssign(value=value) if value is not None:
                return self._callable_assignment(assignment_node, [assignment_node.target], value)
            case _:
                return False

    def issues(self) -> list[JsonObject]:
        """Responsibilities: _patch diagnostics_."""
        self._aliases.collect(self._tree, self._node_index)
        issues: list[JsonObject] = []
        for node in self._node_index.nodes(self._tree):
            issues.extend(self._issues_for_node(node))
        return sorted(issues, key=self._issue_line)
