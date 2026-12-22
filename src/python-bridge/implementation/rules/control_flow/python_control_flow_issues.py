from __future__ import annotations

import ast

from implementation.rules.constants import (
    PYTHON_ASSIGNMENT_EXPRESSION_RULE,
    PYTHON_ELIF_RULE,
    PYTHON_TERNARY_KIND,
)
from implementation.rules.control_flow.protocols import PythonControlFlowOptionsContract
from implementation.rules.control_flow.python_logical_chain_analysis import (
    PythonLogicalChainAnalysis,
)
from implementation.ast.protocols import PythonAstNodeFactoryAdapterProtocol
from implementation.types import JsonObject


class PythonControlFlowIssues:
    """Responsibilities: _conditional expression policy_, _terminal branch policy_."""

    def _if_expression_issues(self, node: ast.IfExp) -> list[JsonObject]:
        """Responsibilities: _ternary-expression violations detection_."""
        if self._constant_body_allowed(node):
            return []
        return [{"line": node.lineno - 1, "kind": PYTHON_TERNARY_KIND}]

    def _constant_body_allowed(self, node: ast.IfExp) -> bool:
        """Responsibilities: _constant ternary exception classification_."""
        match node.body:
            case ast.Constant():
                pass
            case _:
                return False
        match node.orelse:
            case ast.Constant():
                return True
            case _:
                return self._primitive_annotated_value(self._parent_node(node), node)

    def _parent_node(self, node: ast.AST) -> ast.AST:
        """Responsibilities: _AST parent lookup_."""
        node_index = self._options.node_index
        node_index.nodes(self._options.tree)
        parents = node_index.parents(node)
        if parents:
            return parents[-1]
        return self._node_factory.empty_node()

    def _primitive_annotated_value(self, parent: ast.AST, node: ast.expr) -> bool:
        """Responsibilities: _primitive annotated ternaries classification_."""
        match parent:
            case ast.AnnAssign(value=value, annotation=ast.Name(id=annotation_name)) if value is node:
                return annotation_name in {"str", "int", "float", "bool", "bytes", "complex"}
            case _:
                return False

    def _early_return_issues(self, node: ast.If) -> list[JsonObject]:
        """Responsibilities: _branch exit preference_."""
        if not self._options.terminal_branches.terminal_block(node.body):
            return []
        if not self._options.terminal_branches.terminal_block(node.orelse):
            return []
        return [{"line": node.lineno - 1, "kind": "early-return"}]

    def _boolean_identity_return(self, node: ast.If) -> list[JsonObject]:
        """Responsibilities: _boolean identity branch_."""
        match node:
            case ast.If(
                body=[ast.Return()],
                orelse=[],
                test=ast.Compare(
                    left=ast.Name(),
                    ops=[ast.Is()],
                    comparators=[ast.Constant(value=bool())],
                ),
            ):
                return [{"line": node.lineno - 1, "kind": "pointless-boolean-operation"}]
            case _:
                return []

    def _logical_chain_issues(self, expression_node: ast.BoolOp) -> list[JsonObject]:
        """Responsibilities: _logical-chain violations collection_."""
        self._options.node_index.nodes(self._options.tree)
        chain_analysis = PythonLogicalChainAnalysis(
            expression_node,
            self._options,
        )
        return chain_analysis.issues()

    def __init__(
        self,
        options: PythonControlFlowOptionsContract,
        node_factory: PythonAstNodeFactoryAdapterProtocol,
    ) -> None:
        """Responsibilities: _Python control-flow analysis initialization_."""
        self._options: PythonControlFlowOptionsContract = options
        self._node_factory: PythonAstNodeFactoryAdapterProtocol = node_factory

    def elif_issues(self, if_statement: ast.AST) -> list[JsonObject]:
        """Responsibilities: _Python elif violations collection_."""
        match if_statement:
            case ast.If(orelse=[ast.If(lineno=line)]):
                pass
            case _:
                return []
        line = line - 1
        if line >= len(self._options.source_lines):
            return []
        if not self._options.source_lines[line].lstrip().startswith("elif"):
            return []
        return [{"line": line, "kind": PYTHON_ELIF_RULE}]

    def walrus_issues(self, assignment_expression: ast.AST) -> list[JsonObject]:
        """Responsibilities: _Python walrus violations collection_."""
        match assignment_expression:
            case ast.NamedExpr(lineno=line):
                return [{"line": line - 1, "kind": PYTHON_ASSIGNMENT_EXPRESSION_RULE}]
            case _:
                return []

    def conditional_issues(self, expression_node: ast.AST) -> list[JsonObject]:
        """Responsibilities: _conditional-expression violations collection_."""
        match expression_node:
            case ast.If():
                issues = self._boolean_identity_return(expression_node)
                issues.extend(self._early_return_issues(expression_node))
                return issues
            case ast.IfExp():
                return self._if_expression_issues(expression_node)
            case ast.BoolOp():
                return self._logical_chain_issues(expression_node)
            case _:
                return []
