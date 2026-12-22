from __future__ import annotations

import ast
import builtins

from implementation.rules.python_syntax.exceptions.protocols import PythonExceptionHandlerBehaviorContract


class PythonExceptionHandlerBehavior(PythonExceptionHandlerBehaviorContract):
    """Responsibilities: _exception handler analysis_, _filesystem race recognition_."""

    _handler: ast.ExceptHandler
    _enclosing_statement: ast.AST

    def _empty_statement(self, statement: ast.stmt) -> bool:
        """Responsibilities: _empty handler statement classification_."""
        match statement:
            case ast.Pass():
                return True
            case ast.Expr(value=ast.Constant(value=value)):
                match value:
                    case builtins.str():
                        return True
                    case _:
                        return False
            case _:
                return False

    def _exception_name(self) -> str:
        """Responsibilities: _exception name extraction_."""
        match self._handler.type:
            case ast.Name(id=name):
                return name
            case ast.Attribute(attr=name):
                return name
            case _:
                return ""

    def _operation_name(self, operation: ast.Expr) -> str:
        """Responsibilities: _direct exception-producing operation name_."""
        match operation.value:
            case ast.Call(func=ast.Name(id=name)):
                return name
            case ast.Call(func=ast.Attribute(attr=name)):
                return name
            case _:
                return ""

    def _idempotent_operation_name(self) -> str:
        """Responsibilities: _handler operation lookup_."""
        match self._enclosing_statement:
            case ast.Try(body=[operation]) | ast.TryStar(body=[operation]):
                pass
            case _:
                return ""
        match operation:
            case ast.Expr():
                pass
            case _:
                return ""
        return self._operation_name(operation)

    def __init__(self, handler: ast.ExceptHandler, enclosing_statement: ast.AST) -> None:
        """Responsibilities: _exception handler behavior inputs_."""
        self._handler = handler
        self._enclosing_statement = enclosing_statement

    def empty_handler(self) -> bool:
        """Responsibilities: _empty handler detection_."""
        if not self._handler.body:
            return True
        return all(self._empty_statement(statement) for statement in self._handler.body)

    def idempotent_empty_handler(self) -> bool:
        """Responsibilities: _idempotent filesystem race suppression_."""
        operation_name = self._idempotent_operation_name()
        if not operation_name:
            return False
        exception_name = self._exception_name()
        if exception_name == "FileNotFoundError":
            return operation_name in ("unlink", "remove")
        if exception_name == "FileExistsError":
            return operation_name == "mkdir"
        return False
