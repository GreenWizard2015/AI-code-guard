from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstContentTreeViewContract
from implementation.rules.constants import PYTHON_MAIN_NAME, PYTHON_MAIN_VALUE, PYTHON_TYPE_ALIAS_NAME
from implementation.types import JsonObject, LiteralMetadata


class PythonLiteralMetadata:
    """Responsibilities: _literal classification_, _docstring reference collection_."""

    def _all_export_assignment(self, statement: ast.AST) -> bool:
        """Responsibilities: _module export assignment classification_."""
        if statement not in self._tree.tree().body:
            return False
        match statement:
            case ast.Assign(targets=targets):
                return any(self._export_name_target(target) for target in targets)
            case ast.AnnAssign(target=target):
                return self._export_name_target(target)
            case ast.AugAssign(target=target):
                return self._export_name_target(target)
            case _:
                return False

    def _export_name_target(self, target: ast.AST) -> bool:
        """Responsibilities: _export name target classification_."""
        match target:
            case ast.Name(id="__all__"):
                return True
            case _:
                return False

    def _inside_export_assignment(self, export_candidate: ast.AST) -> bool:
        """Responsibilities: _export-name literal exclusion_."""
        current = export_candidate
        while True:
            parents = self._tree.analysis_state().core().source_dependencies().node_index().parents(current)
            if not parents:
                return False
            parent = parents[0]
            if self._all_export_assignment(parent):
                return True
            current = parent

    def _main_guard_literal(self, parent: ast.Compare, guard_literal: ast.AST) -> bool:
        """Responsibilities: _main guard literal exclusion_."""
        match parent.left:
            case ast.Name(id=main_name) if main_name == PYTHON_MAIN_NAME:
                pass
            case _:
                return False
        if len(parent.comparators) != 1:
            return False
        comparator = parent.comparators[0]
        match comparator:
            case ast.Constant(value=value) if value == PYTHON_MAIN_VALUE and comparator is guard_literal:
                return True
            case _:
                return False

    def _parent_excludes_literal(self, candidate_parent: ast.AST, candidate_literal: ast.AST) -> bool:
        """Responsibilities: _literal parent exclusion decision_."""
        if self._annotation_excludes_literal(candidate_parent, candidate_literal):
            return True
        return self._statement_excludes_literal(candidate_parent, candidate_literal)

    def _annotation_excludes_literal(self, annotation_owner: ast.AST, annotation_literal: ast.AST) -> bool:
        """Responsibilities: _annotation literal exclusion_."""
        match annotation_owner:
            case ast.AnnAssign(annotation=annotation):
                if self._all_export_assignment(annotation_owner):
                    return True
                return self._type_alias_annotation(annotation)
            case ast.arg(annotation=annotation):
                return annotation is annotation_literal
            case ast.FunctionDef(returns=return_annotation) | ast.AsyncFunctionDef(returns=return_annotation):
                return return_annotation is annotation_literal
            case _:
                return False

    def _statement_excludes_literal(self, statement_owner: ast.AST, statement_literal: ast.AST) -> bool:
        """Responsibilities: _statement literal exclusion_."""
        match statement_owner:
            case ast.Dict(keys=keys) if statement_literal in keys:
                return True
            case ast.Assign() | ast.AugAssign():
                return self._all_export_assignment(statement_owner)
            case ast.Compare():
                return self._main_guard_literal(statement_owner, statement_literal)
            case _:
                return False

    def _type_alias_annotation(self, annotation: ast.AST) -> bool:
        """Responsibilities: _type alias annotation classification_."""
        match annotation:
            case ast.Name(id=name) if name == PYTHON_TYPE_ALIAS_NAME:
                return True
            case ast.Attribute(attr=attribute) if attribute == PYTHON_TYPE_ALIAS_NAME:
                return True
            case _:
                return False

    def _append_constant(
        self,
        target: ast.AST,
        value: ast.AST,
        recorded_constant_names: dict[int, str],
        constants: list[JsonObject],
    ) -> None:
        """Responsibilities: _constant literal registration_."""
        match target:
            case ast.Name(id=target_name) if target_name.isupper():
                pass
            case _:
                return
        literal = self.literal_value(value)
        if not literal:
            return
        match value:
            case ast.Constant():
                pass
            case _:
                return
        recorded_constant_names[id(value)] = target_name
        constants.append({"value": literal, "name": target_name, "line": value.lineno - 1})

    def _append_statement_constants(
        self,
        statement: ast.AST,
        statement_constant_names: dict[int, str],
        constants: list[JsonObject],
    ) -> None:
        """Responsibilities: _assignment constant registration_."""
        match statement:
            case ast.Assign(targets=targets, value=value):
                for target in targets:
                    self._append_constant(target, value, statement_constant_names, constants)
            case ast.AnnAssign(target=target, value=value) if value is not None:
                self._append_constant(target, value, statement_constant_names, constants)

    def _docstrings(self) -> set[int]:
        """Responsibilities: _docstring literal collection_."""
        nodes: set[int] = set()
        for node in self._tree.analysis_state().core().source_dependencies().node_index().nodes(self._tree.tree()):
            match node:
                case ast.Expr(value=ast.Constant(value=str())):
                    nodes.add(id(node.value))
        return nodes

    def _references(
        self,
        known_constants: dict[int, str],
        docstrings: set[int],
    ) -> list[JsonObject]:
        """Responsibilities: _literal reference collection_."""
        references: list[JsonObject] = []
        for node in self._tree.analysis_state().core().source_dependencies().node_index().nodes(self._tree.tree()):
            value = self.literal_value(node)
            if not value:
                continue
            if id(node) in docstrings:
                continue
            if id(node) in known_constants:
                continue
            match node:
                case ast.Constant():
                    references.append({"value": value, "line": node.lineno - 1})
        return references

    def __init__(self, tree: PythonAstContentTreeViewContract) -> None:
        """Responsibilities: _literal metadata initialization_."""
        self._tree: PythonAstContentTreeViewContract = tree

    def excludes(self, literal_to_exclude: ast.AST) -> bool:
        """Responsibilities: _literal exclusion decision_."""
        if self._inside_export_assignment(literal_to_exclude):
            return True
        parents = self._tree.analysis_state().core().source_dependencies().node_index().parents(literal_to_exclude)
        return any(self._parent_excludes_literal(parent, literal_to_exclude) for parent in parents)

    def literal_value(self, node: ast.AST) -> str:
        """Responsibilities: _literal value classification_."""
        match node:
            case ast.Constant(value=str() as literal):
                pass
            case _:
                return ""
        if len(literal) < 8:
            return ""
        if self.excludes(node):
            return ""
        return literal

    def collect(self) -> LiteralMetadata:
        """Responsibilities: _literal metadata collection_."""
        constant_values: dict[int, str] = {}
        constants: list[JsonObject] = []
        for statement in self._tree.tree().body:
            self._append_statement_constants(statement, constant_values, constants)
        return {
            "references": self._references(constant_values, self._docstrings()),
            "constants": constants,
        }
