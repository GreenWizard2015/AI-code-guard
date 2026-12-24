from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstSourceAdapterProtocol, PythonAstTraversalAdapterProtocol


class PythonExceptionHandlerTranslations:
    """Responsibilities: _handler-local message aliases_, _translation identity_."""

    _source_adapter: PythonAstSourceAdapterProtocol
    _traversal_adapter: PythonAstTraversalAdapterProtocol
    _aliases: dict[str, str]

    def _record_message(self, name: str, expression: ast.AST) -> None:
        """Responsibilities: _handler message alias update_."""
        message = self.message_value(expression)
        if message:
            self._aliases.update({name: message})

    def _assignment(self, assignment: ast.AST) -> None:
        """Responsibilities: _handler-local message alias indexing_."""
        match assignment:
            case ast.Assign(targets=[ast.Name(id=name)], value=value):
                self._record_message(name, value)
            case ast.AnnAssign(target=ast.Name(id=name), value=ast.AST() as value):
                self._record_message(name, value)

    def _translation_arguments(self, call: ast.Call) -> list[str]:
        """Responsibilities: _exception argument identity_."""
        arguments: list[str] = []
        for index, argument in enumerate(call.args):
            message = ""
            if index == 0:
                message = self.message_value(argument)
            if message:
                arguments.append(f"literal:{message}")
            else:
                arguments.append(self._source_adapter.dump(argument, include_attributes=False))
        return arguments

    def _exception_name(self, function: ast.AST) -> str:
        """Responsibilities: _exception class name resolution_."""
        match function:
            case ast.Name(id=name):
                return name
            case ast.Attribute(attr=name):
                return name
            case _:
                return ""

    def _cause(self, statement: ast.Raise) -> str:
        """Responsibilities: _exception cause identity_."""
        if statement.cause is None:
            return ""
        return self._source_adapter.dump(statement.cause, include_attributes=False)

    def _translation_identity(self, exception: ast.Call, cause: str) -> str:
        """Responsibilities: _translated exception identity construction_."""
        return repr(
            (
                self._source_adapter.dump(exception.func, include_attributes=False),
                self._translation_arguments(exception),
                [self._source_adapter.dump(keyword, include_attributes=False) for keyword in exception.keywords],
                cause,
            ),
        )

    def _translation_key(self, statement: ast.AST) -> str:
        """Responsibilities: _error translation key construction_."""
        match statement:
            case ast.Raise(exc=ast.Call(func=function) as exception):
                name = self._exception_name(function)
                if name.endswith("Error"):
                    return self._translation_identity(exception, self._cause(statement))
            case _:
                pass
        return ""

    def _append_translation(self, current: ast.AST, keys: list[str]) -> None:
        """Responsibilities: _handler translation indexing_."""
        self._assignment(current)
        key = self._translation_key(current)
        if key:
            keys.append(key)

    def __init__(
        self,
        source_adapter: PythonAstSourceAdapterProtocol,
        traversal_adapter: PythonAstTraversalAdapterProtocol,
    ) -> None:
        """Responsibilities: _AST adapter initialization_."""
        self._source_adapter = source_adapter
        self._traversal_adapter = traversal_adapter
        self._aliases = {}

    def message_value(self, expression: ast.AST) -> str:
        """Responsibilities: _literal exception message resolution_."""
        match expression:
            case ast.Constant(value=str() as message):
                return message
            case ast.Name(id=name):
                return self._aliases.get(name, "")
            case _:
                return ""

    def translations(self, handler: ast.ExceptHandler) -> list[str]:
        """Responsibilities: _handler translation collection_."""
        keys: list[str] = []
        for current in self._traversal_adapter.walk(handler):
            if current is not handler:
                match current:
                    case ast.ExceptHandler() | ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda():
                        continue
            self._append_translation(current, keys)
        return keys
