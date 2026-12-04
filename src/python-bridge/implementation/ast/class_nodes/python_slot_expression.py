from __future__ import annotations

import ast


class PythonSlotExpression:
    """Responsibilities: _slot expression value_, _slot alias context_."""

    def _alias_names(self) -> list[str]:
        """Responsibilities: _slot alias value expansion_."""
        match self._expression:
            case ast.Name(id=name) if name not in self._seen:
                pass
            case _:
                return []
        alias = self._bindings.get(name)
        if alias is None:
            return []
        next_seen = self._seen.copy()
        next_seen.add(name)
        nested = PythonSlotExpression(alias, self._bindings, next_seen)
        return nested.names()

    def _container_names(self) -> list[str]:
        """Responsibilities: _slot container value expansion_."""
        match self._expression:
            case ast.Tuple(elts=elements) | ast.List(elts=elements) | ast.Set(elts=elements):
                return self.names_from(elements)
            case ast.Dict(keys=keys):
                return self.names_from([key for key in keys if key is not None])
            case _:
                return []

    def __init__(
        self,
        expression: ast.expr,
        bindings: dict[str, ast.expr],
        seen: set[str],
    ) -> None:
        """Responsibilities: _slot expression initialization_."""
        self._expression: ast.expr = expression
        self._bindings: dict[str, ast.expr] = bindings
        self._seen: set[str] = seen

    def names(self) -> list[str]:
        """Responsibilities: _slot expression name extraction_."""
        match self._expression:
            case ast.Constant(value=str() as name):
                return [name]
            case ast.Name():
                return self._alias_names()
            case _:
                return self._container_names()

    def names_from(self, expressions: list[ast.expr]) -> list[str]:
        """Responsibilities: _slot name sequence_."""
        names: list[str] = []
        for expression in expressions:
            value = PythonSlotExpression(expression, self._bindings, self._seen)
            names.extend(value.names())
        return names
