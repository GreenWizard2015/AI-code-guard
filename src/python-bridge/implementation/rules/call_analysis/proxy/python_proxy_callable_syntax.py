from __future__ import annotations

import ast

from implementation.protocols import PythonProxyCallableSyntaxContract
from implementation.rules.constants import (
    PYTHON_COLLECTION_MUTATION_METHODS,
    PYTHON_PROXY_PROPERTY_DECORATORS,
)


class PythonProxyCallableSyntax(PythonProxyCallableSyntaxContract):
    """Responsibilities: _proxy invocation syntax_, _property declaration syntax_."""

    def _supported_attribute_owner(self, owner: ast.AST) -> bool:
        """Responsibilities: _attribute owner eligibility_."""
        match owner:
            case ast.Name():
                name = owner.id
                if name.startswith("_"):
                    return False
                return not name[:1].isupper()
            case ast.Attribute():
                return True
            case _:
                return False

    def _property_decorator(self, decorator: ast.AST) -> bool:
        """Responsibilities: _property decorator identity_."""
        match decorator:
            case ast.Name():
                return decorator.id in PYTHON_PROXY_PROPERTY_DECORATORS
            case ast.Call():
                match decorator.func:
                    case ast.Name():
                        return decorator.func.id in PYTHON_PROXY_PROPERTY_DECORATORS
                    case _:
                        return False
            case _:
                return False

    def supported_target(self, invocation: ast.Call) -> bool:
        """Responsibilities: _proxy target eligibility_."""
        match invocation.func:
            case ast.Name():
                return True
            case ast.Attribute():
                return self._supported_attribute_owner(invocation.func.value)
            case _:
                return False

    def property_decorated(self, callable_definition: ast.AST) -> bool:
        """Responsibilities: _property decorator detection_."""
        match callable_definition:
            case ast.FunctionDef() | ast.AsyncFunctionDef():
                return any(self._property_decorator(item) for item in callable_definition.decorator_list)
            case _:
                return False

    def owned_collection_mutation(
        self,
        arguments: ast.arguments,
        mutation_call: ast.Call,
    ) -> bool:
        """Responsibilities: _owned collection mutation_."""
        match mutation_call.func:
            case ast.Attribute(attr=method, value=ast.Attribute(value=ast.Name(id=owner_name))):
                if method not in PYTHON_COLLECTION_MUTATION_METHODS:
                    return False
            case _:
                return False
        parameters = arguments.posonlyargs or arguments.args
        if not parameters:
            return False
        return parameters[0].arg == owner_name
