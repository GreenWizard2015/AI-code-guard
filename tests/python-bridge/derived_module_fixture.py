from __future__ import annotations

import ast


class DerivedModule(ast.Module):
    """Responsibilities: _derived node identity_, _module body fields_."""

    def add_statement(self, statement: ast.stmt) -> None:
        """Responsibilities: _module fixture body construction_."""
        self.body.append(statement)

    def add_statements(self, statements: list[ast.stmt]) -> None:
        """Responsibilities: _module fixture body extension_."""
        for statement in statements:
            self.add_statement(statement)

    def add_import(self, module_name: str) -> None:
        """Responsibilities: _module import fixture construction_."""
        imported = ast.alias(name=module_name, asname=None)
        self.add_statement(ast.Import(names=[imported]))

    def add_class(self, name: str, bases: list[ast.expr], body: list[ast.stmt]) -> None:
        """Responsibilities: _class declaration fixture construction_."""
        declaration = ast.ClassDef(name=name, bases=bases, keywords=[], body=body, decorator_list=[])
        self.add_statement(declaration)

    def add_function(self, name: str, body: list[ast.stmt]) -> None:
        """Responsibilities: _function declaration fixture construction_."""
        arguments = ast.arguments(
            posonlyargs=[],
            args=[],
            vararg=None,
            kwonlyargs=[],
            kw_defaults=[],
            kwarg=None,
            defaults=[],
        )
        declaration = ast.FunctionDef(name=name, args=arguments, body=body, decorator_list=[])
        self.add_statement(declaration)
