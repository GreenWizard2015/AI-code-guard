from __future__ import annotations

import ast

from implementation.ast.adapter_protocols import PythonAstTextResultContract
from implementation.ast.data_models import PythonAstTextResult
from implementation.ast.protocols import PythonAstSourceAdapterProtocol


class PythonAstSourceAdapter(PythonAstSourceAdapterProtocol):
    """Responsibilities: _Python AST parsing_, _AST source representation_."""

    def module(self, source: str, type_comments: bool) -> ast.Module:
        """Responsibilities: _Python module parsing_."""
        return ast.parse(source, type_comments=type_comments)

    def expression(self, source: str) -> ast.Expression:
        """Responsibilities: _Python expression parsing_."""
        return ast.parse(source, mode="eval")

    def unparse(self, node: ast.AST) -> str:
        """Responsibilities: _Python AST source rendering_."""
        return ast.unparse(node)

    def dump(self, node: ast.AST, include_attributes: bool) -> str:
        """Responsibilities: _Python AST diagnostic rendering_."""
        return ast.dump(node, include_attributes=include_attributes)

    def source_segment(self, source: str, node: ast.AST) -> PythonAstTextResultContract:
        """Responsibilities: _AST source segment lookup_."""
        segment = ast.get_source_segment(source, node)
        if segment is None:
            return PythonAstTextResult(available=False, text="")
        return PythonAstTextResult(available=True, text=segment)

    def docstring(self, node: ast.AST, clean: bool) -> PythonAstTextResultContract:
        """Responsibilities: _AST documentation lookup_."""
        match node:
            case ast.Module() | ast.ClassDef() | ast.FunctionDef() | ast.AsyncFunctionDef():
                pass
            case _:
                return PythonAstTextResult(available=False, text="")
        documentation = ast.get_docstring(node, clean=clean)
        if documentation is None:
            return PythonAstTextResult(available=False, text="")
        return PythonAstTextResult(available=True, text=documentation)
