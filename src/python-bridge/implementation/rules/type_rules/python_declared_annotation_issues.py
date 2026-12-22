from __future__ import annotations

import ast
import builtins

from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.protocols import PythonTupleTypeNamesContract
from implementation.rules.constants import (
    PYTHON_INLINE_GENERIC_TYPE_RULE,
    PYTHON_TUPLE_TYPE_RULE,
)
from implementation.types import JsonObject, PythonCallableAstNode


class PythonDeclaredAnnotationIssues:
    """Responsibilities: _declared annotation constraints_, _nested generic type validation_."""

    _tuple_type_names: PythonTupleTypeNamesContract
    _node_index: PythonAstNodeIndexContract

    def _type_comment_annotations(self, type_comment: str, line: int) -> list[ast.expr]:
        """Responsibilities: _type comment annotations_."""
        if not type_comment:
            return []
        try:
            parsed_comment: ast.AST = self._node_index.ast_module_adapter().syntax_tree(
                type_comment,
                mode="func_type",
            )
        except SyntaxError:
            return []
        match parsed_comment:
            case ast.FunctionType():
                comment_annotations = [*parsed_comment.argtypes, parsed_comment.returns]
                self._node_index.ast_module_adapter().increment_lineno(parsed_comment, line - 1)
                return comment_annotations
            case _:
                return []

    def _callable_annotations(
        self,
        declaration: PythonCallableAstNode,
    ) -> list[ast.expr]:
        """Responsibilities: _callable annotation collection_."""
        annotations: list[ast.expr] = []
        if declaration.returns is not None:
            annotations.append(declaration.returns)
        if declaration.type_comment:
            annotations.extend(self._type_comment_annotations(declaration.type_comment, declaration.lineno))
        return annotations

    def _annotations(self, declaration: ast.AST) -> list[ast.expr]:
        """Responsibilities: _declaration annotation extraction_."""
        match declaration:
            case ast.arg(annotation=ast.expr() as annotation):
                return [annotation]
            case ast.AnnAssign(annotation=annotation):
                return [annotation]
            case ast.FunctionDef() | ast.AsyncFunctionDef():
                return self._callable_annotations(declaration)
            case _:
                return []

    def _contains_string_literal(self, annotation: ast.expr) -> bool:
        """Responsibilities: _nested annotation string detection_."""
        pending: list[ast.AST] = [annotation]
        pending_index = 0
        while pending_index < len(pending):
            node = pending[pending_index]
            pending_index += 1
            match node:
                case ast.Constant():
                    match node.value:
                        case builtins.str():
                            return True
            pending.extend(self._node_index.children(node))
        return False

    def _annotation_issues(self, annotation: ast.expr) -> list[JsonObject]:
        """Responsibilities: _annotation rule checks_."""
        issues: list[JsonObject] = []
        if self._tuple_type_names.annotation(annotation):
            issues.append({"line": annotation.lineno - 1, "kind": PYTHON_TUPLE_TYPE_RULE})
        if self._contains_string_literal(annotation):
            issues.append(
                {
                    "line": annotation.lineno - 1,
                    "kind": "python-string-type-annotation",
                },
            )
        return issues

    def _nested_generic(self, annotation: ast.AST) -> bool:
        """Responsibilities: _nested generic annotation detection_."""
        match annotation:
            case ast.Subscript():
                pass
            case _:
                return False
        match annotation.slice:
            case ast.Subscript() | ast.List() | ast.Dict():
                return True
        return any(self._nested_generic_child(node) for node in self._node_index.children(annotation.slice))

    def _nested_generic_child(self, node: ast.AST) -> bool:
        """Responsibilities: _nested generic child classification_."""
        match node:
            case ast.Subscript() | ast.List() | ast.Dict():
                return True
            case _:
                return False

    def _function_arguments(self, parameters: ast.arguments) -> list[ast.arg]:
        """Responsibilities: _function annotation parameter extraction_."""
        arguments = [*parameters.posonlyargs, *parameters.args, *parameters.kwonlyargs]
        if parameters.vararg is not None:
            arguments.append(parameters.vararg)
        if parameters.kwarg is not None:
            arguments.append(parameters.kwarg)
        return arguments

    def __init__(
        self,
        tuple_type_names: PythonTupleTypeNamesContract,
        node_index: PythonAstNodeIndexContract,
    ) -> None:
        """Responsibilities: _tuple annotation analysis dependency_."""
        self._tuple_type_names = tuple_type_names
        self._node_index = node_index

    def issues(self, declaration: ast.AST) -> list[JsonObject]:
        """Responsibilities: _declared annotation diagnostics_."""
        issues: list[JsonObject] = []
        for annotation in self._annotations(declaration):
            issues.extend(self._annotation_issues(annotation))
        return issues

    def generic_issues(self, declaration: PythonCallableAstNode) -> list[JsonObject]:
        """Responsibilities: _callable generic annotation diagnostics_."""
        match declaration:
            case ast.FunctionDef(args=parameters, returns=return_annotation):
                pass
            case ast.AsyncFunctionDef(args=parameters, returns=return_annotation):
                pass
        annotations = [
            argument.annotation for argument in self._function_arguments(parameters) if argument.annotation is not None
        ]
        if return_annotation is not None:
            annotations.append(return_annotation)
        return [
            {"line": annotation.lineno - 1, "kind": PYTHON_INLINE_GENERIC_TYPE_RULE}
            for annotation in annotations
            if self._nested_generic(annotation)
        ]
