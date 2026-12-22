from __future__ import annotations

import ast

from implementation.ast.callables.signature_analysis.callable_decorator_metadata import (
    CallableDecoratorMetadata,
)
from implementation.ast.constants import BUILTIN_TYPES, PYTHON_DECORATORS_KEY
from implementation.ast.protocols import PythonAstNodeIndexContract, PythonAstSourceAdapterProtocol
from implementation.references.protocols import PythonScopedTypeAliasesContract
from implementation.types import JsonObject, JsonValueList


class CallableArgumentContext:
    """Responsibilities: _callable signature state_, _callable parameter metadata_."""

    _node: ast.AST
    _node_index: PythonAstNodeIndexContract
    _type_aliases: PythonScopedTypeAliasesContract
    _source_adapter: PythonAstSourceAdapterProtocol
    _arguments: list[ast.arg]
    _callable_name: str
    _decorator_names: list[str]
    _parameterized_case_count: int
    _static_method: bool
    _decorators_ready: bool

    def _callable_parameters(self, callable_node: ast.AST) -> list[ast.arg]:
        """Responsibilities: _callable parameter selection_."""
        match callable_node:
            case ast.FunctionDef() | ast.AsyncFunctionDef():
                arguments = [
                    *callable_node.args.posonlyargs,
                    *callable_node.args.args,
                    *callable_node.args.kwonlyargs,
                ]
                if callable_node.args.vararg:
                    arguments.append(callable_node.args.vararg)
                if callable_node.args.kwarg:
                    arguments.append(callable_node.args.kwarg)
                return arguments
            case _:
                raise TypeError(
                    f"Expected a function AST node, received {type(callable_node).__name__}.",
                )

    def _typed_argument(self, argument: ast.arg) -> list[JsonObject]:
        """Responsibilities: _typed callable parameter normalization_."""
        annotation = argument.annotation
        if annotation is None:
            return []
        match annotation:
            case ast.Name() | ast.Attribute() | ast.Subscript():
                pass
            case _:
                return []
        type_name = self._annotation_type(argument, annotation)
        kind = "generic"
        match annotation:
            case ast.Subscript():
                pass
            case _:
                kind = "basic" if type_name in BUILTIN_TYPES else "named"
        return [{"name": argument.arg, "type": type_name, "kind": kind}]

    def _parameter_types(self) -> JsonValueList:
        """Responsibilities: _callable annotation metadata normalization_."""
        parameter_types: JsonValueList = []
        for argument in self._arguments:
            if argument.annotation is not None:
                parameter_types.append(self._source_adapter.unparse(argument.annotation))
        return parameter_types

    def _typed_arguments(self) -> JsonValueList:
        """Responsibilities: _typed parameter metadata_."""
        typed_arguments: JsonValueList = []
        for argument in self._arguments:
            typed_arguments.extend(self._typed_argument(argument))
        return typed_arguments

    def _receiver_name(self) -> str:
        """Responsibilities: _implicit receiver identification_."""
        if not self._arguments:
            return ""
        first_argument_name = self._arguments[0].arg
        if first_argument_name not in ("self", "cls"):
            return ""
        parents = self._node_index.parents(self._node)
        if not parents:
            return ""
        match parents[-1]:
            case ast.ClassDef():
                if not self._static_method:
                    return first_argument_name
            case _:
                pass
        return ""

    def _untyped_parameters(self) -> list[str]:
        """Responsibilities: _untyped callable parameter collection_."""
        receiver_name = self._receiver_name()
        return [
            argument.arg
            for index, argument in enumerate(self._arguments)
            if argument.annotation is None and not (index == 0 and argument.arg == receiver_name)
        ]

    def _uses(self) -> list[JsonObject]:
        """Responsibilities: _callable parameter reference counts_."""
        arguments = self._arguments
        counts: dict[str, int] = {argument.arg: 0 for argument in arguments}
        argument_names = set(counts)
        for item in self._node_index.nodes(self._node):
            match item:
                case ast.Name(id=name, ctx=ast.Load()) if name in argument_names:
                    counts[name] += 1
        return [{"name": name, "count": count} for name, count in counts.items()]

    def _annotation_type(self, argument: ast.arg, annotation: ast.AST) -> str:
        """Responsibilities: _parameter annotation names_."""
        type_name = self._source_adapter.unparse(annotation)
        match annotation:
            case ast.Name():
                resolved_type = self._type_aliases.resolve(annotation.id, argument)
                if resolved_type in BUILTIN_TYPES:
                    return resolved_type
                return type_name
            case _:
                return type_name

    def _load_decorator_metadata(self) -> None:
        """Responsibilities: _callable decorator metadata_."""
        if self._decorators_ready:
            return
        match self._node:
            case ast.FunctionDef(name=name, decorator_list=decorators):
                metadata = CallableDecoratorMetadata(name, decorators)
            case ast.AsyncFunctionDef(name=name, decorator_list=decorators):
                metadata = CallableDecoratorMetadata(name, decorators)
            case _:
                raise TypeError("Callable decorator metadata requires a function definition")
        self._callable_name = metadata.callable_name()
        self._decorator_names = metadata.names()
        self._parameterized_case_count = metadata.parameterized_case_count()
        self._static_method = metadata.static_method()
        self._decorators_ready = True

    def __init__(
        self,
        node: ast.AST,
        node_index: PythonAstNodeIndexContract,
        type_aliases: PythonScopedTypeAliasesContract,
        source_adapter: PythonAstSourceAdapterProtocol,
    ) -> None:
        """Responsibilities: _callable signature ownership_."""
        self._node = node
        self._node_index = node_index
        self._type_aliases = type_aliases
        self._source_adapter = source_adapter
        self._arguments = []
        self._callable_name = ""
        self._decorator_names = []
        self._parameterized_case_count = 0
        self._static_method = False
        self._decorators_ready = False

    def initialize_parameters(self) -> None:
        """Responsibilities: _callable parameter initialization_."""
        self._arguments = self._callable_parameters(self._node)

    def visibility(self) -> str:
        """Responsibilities: _Python method visibility classification_."""
        self._load_decorator_metadata()
        name = self._callable_name
        if name.startswith("__"):
            if name.endswith("__"):
                return "public"
        if name.startswith("_"):
            return "private"
        return "public"

    def metadata(self, characters: int) -> JsonObject:
        """Responsibilities: _callable signature metadata_."""
        self._load_decorator_metadata()
        arguments = self._arguments
        untyped_parameters: JsonValueList = []
        untyped_parameters.extend(self._untyped_parameters())
        argument_uses: JsonValueList = []
        argument_uses.extend(self._uses())
        decorator_names: JsonValueList = []
        decorator_names.extend(self._decorator_names)
        return {
            "argument_count": len(arguments),
            "characters": characters,
            "parameter_types": self._parameter_types(),
            "untyped_parameters": untyped_parameters,
            "argument_uses": argument_uses,
            "typed_arguments": self._typed_arguments(),
            PYTHON_DECORATORS_KEY: decorator_names,
            "parameterized_case_count": self._parameterized_case_count,
            "has_self": bool(arguments) and arguments[0].arg == "self",
            "visibility": self.visibility(),
        }
