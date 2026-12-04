from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.python_syntax.protocols import (
    PythonDynamicImportNamesContract,
)
from implementation.types import JsonObject
from protocols import PythonSysPathRulesContract


class ImportRules:
    """Responsibilities: _import preamble validation_, _dynamic import detection_."""

    def _is_import_preamble(self, node: ast.stmt) -> bool:
        """Responsibilities: _classification imports module preamble_."""
        match node:
            case ast.Expr(value=ast.Constant(value=str())):
                return True
            case ast.ImportFrom(module="__future__"):
                return True
            case _:
                return False

    def _late_import_issues(self, body: list[ast.stmt]) -> list[JsonObject]:
        """Responsibilities: _reporting imports occur after_."""
        issues: list[JsonObject] = []
        imports_closed = False
        for node in body:
            if self._is_import_preamble(node):
                continue
            match node:
                case ast.Import() | ast.ImportFrom():
                    if imports_closed:
                        issues.append({"line": max(0, node.lineno - 1), "kind": "late"})
                case _:
                    imports_closed = True
        return issues

    def _is_dynamic_import(self, call_candidate: ast.AST) -> bool:
        """Responsibilities: _identification dynamic import invocation_."""
        match call_candidate:
            case ast.Call():
                return self._dynamic_import_names.matches(call_candidate.func)
            case _:
                return False

    def _path_mutation(self, node: ast.AST) -> bool:
        """Responsibilities: _sys.path mutation classification_."""
        match node:
            case ast.Call() | ast.Assign() | ast.Delete() | ast.AnnAssign() | ast.AugAssign():
                return self._sys_path_rules.path_mutation(node)
            case _:
                return False

    def _append_node_issues(
        self,
        syntax_node: ast.AST,
        issues: list[JsonObject],
        nested: bool,
    ) -> None:
        """Responsibilities: _collection current import issues_."""
        kinds = self._node_issue_kinds(syntax_node, nested)
        if not kinds:
            return
        match syntax_node:
            case ast.expr(lineno=line) | ast.stmt(lineno=line):
                pass
            case _:
                return
        line = max(0, line - 1)
        issues.extend({"line": line, "kind": kind} for kind in kinds)

    def _node_issue_kinds(self, syntax_node: ast.AST, nested: bool) -> list[str]:
        """Responsibilities: _import issue classification_."""
        match syntax_node:
            case ast.Import() | ast.ImportFrom() | ast.Assign() | ast.AnnAssign():
                self._dynamic_import_names.observe(syntax_node)
        kinds: list[str] = []
        match syntax_node:
            case ast.Import() | ast.ImportFrom() if nested:
                kinds.append("nested")
        match syntax_node:
            case ast.ImportFrom(level=level) if level > 0:
                kinds.append("relative")
        if self._is_dynamic_import(syntax_node):
            kinds.append("dynamic")
        if self._path_mutation(syntax_node):
            kinds.append("sys_path_mutation")
        return kinds

    def __init__(
        self,
        dynamic_import_names: PythonDynamicImportNamesContract,
        sys_path_rules: PythonSysPathRulesContract,
        node_index: PythonAstNodeIndexContract,
    ) -> None:
        """Responsibilities: _import rule configuration initialization_."""
        self._dynamic_import_names: PythonDynamicImportNamesContract = dynamic_import_names
        self._sys_path_rules: PythonSysPathRulesContract = sys_path_rules
        self._node_index: PythonAstNodeIndexContract = node_index

    def collect_import_issues(
        self,
        tree: ast.Module,
        issues: list[JsonObject],
    ) -> None:
        """Responsibilities: _indexed import issue collection_."""
        scopes = self._node_index.scopes(tree)
        for statement in tree.body:
            for syntax_node in self._node_index.nodes(statement):
                nested = scopes[syntax_node] != "module"
                self._append_node_issues(syntax_node, issues, nested)

    def import_issues(self, tree: ast.Module) -> list[JsonObject]:
        """Responsibilities: _collection import issues module_."""
        self._dynamic_import_names.configure()
        self._sys_path_rules.configure(tree)
        issues: list[JsonObject] = []
        self.collect_import_issues(tree, issues)
        issues.extend(self._late_import_issues(tree.body))
        return issues
