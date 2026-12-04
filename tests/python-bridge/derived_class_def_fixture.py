from __future__ import annotations

import ast


class DerivedClassDef(ast.ClassDef):
    """Responsibilities: _derived node identity_, _class declaration fields_."""

    def add_statement(self, statement: ast.stmt) -> None:
        """Responsibilities: _class fixture body construction_."""
        self.body.append(statement)

    def add_annotated_field(self, name: str, annotation: str) -> None:
        """Responsibilities: _annotated field fixture construction_."""
        target = ast.Name(id=name, ctx=ast.Store())
        field_type = ast.Name(id=annotation, ctx=ast.Load())
        field = ast.AnnAssign(target=target, annotation=field_type, value=None, simple=1)
        self.add_statement(field)

    def add_method(self, name: str, body: list[ast.stmt]) -> None:
        """Responsibilities: _method fixture construction_."""
        arguments = ast.arguments(
            posonlyargs=[],
            args=[],
            vararg=None,
            kwonlyargs=[],
            kw_defaults=[],
            kwarg=None,
            defaults=[],
        )
        method = ast.FunctionDef(name=name, args=arguments, body=body, decorator_list=[])
        self.add_statement(method)

    def add_base(self, name: str) -> None:
        """Responsibilities: _class base fixture construction_."""
        self.bases.append(ast.Name(id=name, ctx=ast.Load()))

    def add_decorator(self, name: str) -> None:
        """Responsibilities: _class decorator fixture construction_."""
        self.decorator_list.append(ast.Name(id=name, ctx=ast.Load()))
