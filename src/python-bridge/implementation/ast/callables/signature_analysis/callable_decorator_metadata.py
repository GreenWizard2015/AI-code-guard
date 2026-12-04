from __future__ import annotations

import ast

from implementation.rules.constants import PYTHON_STATIC_METHOD_DECORATOR


class CallableDecoratorMetadata:
    """Responsibilities: _decorator names_, _parameterized case metadata_."""

    _decorators: list[ast.expr]
    _callable_name: str

    def _name(self, decorator: ast.expr) -> str:
        """Responsibilities: _decorator expression name_."""
        match decorator:
            case ast.Call(func=ast.Name(id=name)):
                return name
            case ast.Call(func=ast.Attribute(attr=name)):
                return name
            case ast.Name(id=name):
                return name
            case ast.Attribute(attr=name):
                return name
            case _:
                return ""

    def __init__(self, name: str, decorators: list[ast.expr]) -> None:
        """Responsibilities: _callable decorator data initialization_."""
        self._callable_name = name
        self._decorators = decorators

    def callable_name(self) -> str:
        """Responsibilities: _callable identity_."""
        return self._callable_name

    def names(self) -> list[str]:
        """Responsibilities: _callable decorator name collection_."""
        names: list[str] = []
        for decorator in self._decorators:
            name = self._name(decorator)
            if name:
                names.append(name)
        return names

    def parameterized_case_count(self) -> int:
        """Responsibilities: _parameterized case metadata_."""
        for decorator in self._decorators:
            match decorator:
                case ast.Call(
                    func=ast.Attribute(attr="expand") | ast.Name(id="expand"),
                    args=[ast.List(elts=elements), *_],
                ):
                    return len(elements)
                case ast.Call(
                    func=ast.Attribute(attr="expand") | ast.Name(id="expand"),
                    args=[ast.Tuple(elts=elements), *_],
                ):
                    return len(elements)
        return 0

    def static_method(self) -> bool:
        """Responsibilities: _static method classification_."""
        return PYTHON_STATIC_METHOD_DECORATOR in self.names()
