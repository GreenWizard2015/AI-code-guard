from __future__ import annotations

import ast

from implementation.ast.constants import AST_INTERFACES_KEY, CLASS_BASE_CLASS_NAMES_KEY
from implementation.ast.protocols import (
    PythonAstNodeIndexContract,
    PythonAstSourceAdapterProtocol,
    PythonCallableSourceSpanAnalysisContract,
)
from implementation.rules.constants import (
    PYTHON_DATACLASS_DECORATOR,
    PYTHON_INIT_METHOD,
    PYTHON_PROTOCOL_NAME,
)
from implementation.types import JsonObject, JsonValueList

NodeData = JsonObject


class PythonClassNodeDetails:
    """Responsibilities: _class metric collection_, _base and dataclass analysis_."""

    _node: ast.ClassDef
    _node_index: PythonAstNodeIndexContract
    _source_span_analysis: PythonCallableSourceSpanAnalysisContract
    _source_adapter: PythonAstSourceAdapterProtocol

    def _class_body(self) -> list[ast.stmt]:
        """Responsibilities: _output class body nested_."""
        body: list[ast.stmt] = []
        for item in self._node.body:
            match item:
                case ast.Expr(value=ast.Constant(value=str())):
                    continue
                case _:
                    body.append(item)
        return body

    def _class_sloc(self, method_nodes: list[NodeData]) -> int:
        """Responsibilities: _calculation class source lines_."""
        method_sloc: dict[int, int] = {}
        for item in method_nodes:
            start = item["start"]
            sloc = item["sloc"]
            match start, sloc:
                case int() as line_number, int() as source_lines:
                    method_sloc[line_number] = source_lines
                case _:
                    raise TypeError("method source metrics must be integers")
        total = 1 + len(self._node.decorator_list)
        for statement in self._source_span_analysis.body_without_docstring(
            self._node.body,
        ):
            total += method_sloc.get(statement.lineno - 1, 1)
        return total

    def _class_lines(self) -> int:
        """Responsibilities: _calculation line span covered_."""
        body = self._source_span_analysis.body_without_docstring(self._node.body)
        if not body:
            return 0
        first_line = body[0].lineno
        if self._node.decorator_list:
            first_line = min(first_line, self._node.decorator_list[0].lineno)
        last_line = body[-1].end_lineno
        if last_line is None:
            last_line = body[-1].lineno
        return self._source_span_analysis.count_code_lines(
            self._node,
            first_line,
            last_line,
        )

    def _is_dataclass(self) -> bool:
        """Responsibilities: _detection dataclass decorators class_."""
        aliases = self._dataclass_import_aliases()
        for decorator in self._node.decorator_list:
            match decorator:
                case ast.Call(func=function):
                    value = function
                case _:
                    value = decorator
            if self._is_dataclass_name(value, aliases):
                return True
        return False

    def _module_dataclass_aliases(self, module: ast.Module) -> set[str]:
        """Responsibilities: _module dataclass aliases_."""
        aliases: set[str] = set()
        for statement in module.body:
            match statement:
                case ast.ImportFrom(module="dataclasses") as import_statement:
                    aliases.update(
                        imported.asname or imported.name
                        for imported in import_statement.names
                        if imported.name == PYTHON_DATACLASS_DECORATOR
                    )
        return aliases

    def _dataclass_import_aliases(self) -> set[str]:
        """Responsibilities: _dataclass import aliases_."""
        current: ast.AST = self._node
        while True:
            parents = self._node_index.parents(current)
            if not parents:
                return set()
            parent = parents[-1]
            match parent:
                case ast.Module() as module:
                    return self._module_dataclass_aliases(module)
                case _:
                    current = parent

    def _is_dataclass_name(self, value: ast.AST, aliases: set[str]) -> bool:
        """Responsibilities: _classification decorator expression dataclass_."""
        match value:
            case ast.Name(id=name):
                return name == PYTHON_DATACLASS_DECORATOR or name in aliases
            case ast.Attribute(attr=name):
                return name == PYTHON_DATACLASS_DECORATOR
            case _:
                return False

    def _is_protocol(self) -> bool:
        """Responsibilities: _detection Protocol inheritance class_."""
        for base in self._node.bases:
            match base:
                case ast.Name(id=name) | ast.Attribute(attr=name) if name == PYTHON_PROTOCOL_NAME:
                    return True
        return False

    def _is_type_contract(self) -> bool:
        """Responsibilities: _detection class bases define_."""
        body = self._class_body()
        if not body:
            return False
        for item in body:
            match item:
                case ast.AnnAssign():
                    continue
                case _:
                    return False
        return True

    def _constructor_nodes(self) -> list[ast.AST]:
        """Responsibilities: _collection constructor nodes_."""
        for item in self._node.body:
            match item:
                case ast.FunctionDef(name=name) | ast.AsyncFunctionDef(name=name) if name == PYTHON_INIT_METHOD:
                    return self._node_index.nodes(item)
        return []

    def _field_nodes(self) -> list[ast.AST]:
        """Responsibilities: _collection class field nodes_."""
        nodes: list[ast.AST] = []
        for item in self._node.body:
            match item:
                case ast.AnnAssign(value=value) if value is not None:
                    nodes.extend(self._node_index.nodes(value))
                case ast.Assign(value=value):
                    nodes.extend(self._node_index.nodes(value))
        return nodes

    def __init__(
        self,
        node: ast.ClassDef,
        node_index: PythonAstNodeIndexContract,
        source_span_analysis: PythonCallableSourceSpanAnalysisContract,
        source_adapter: PythonAstSourceAdapterProtocol,
    ) -> None:
        """Responsibilities: _initialization source class node_."""
        self._node: ast.ClassDef = node
        self._node_index: PythonAstNodeIndexContract = node_index
        self._source_span_analysis: PythonCallableSourceSpanAnalysisContract = source_span_analysis
        self._source_adapter = source_adapter

    def dependencies(self) -> list[str]:
        """Responsibilities: _collection construction dependencies_."""
        nodes = self._constructor_nodes()
        nodes.extend(self._field_nodes())
        dependencies: list[str] = []
        for item in nodes:
            match item:
                case ast.Call(func=ast.Name(id=name)):
                    dependencies.append(name)
        return dependencies

    def metadata(self, method_nodes: list[NodeData]) -> NodeData:
        """Responsibilities: _normalization class identity assembly_."""
        end_line = self._node.end_lineno
        if end_line is None:
            end_line = self._node.lineno
        base_class_names: JsonValueList = []
        base_class_names.extend(self._source_adapter.unparse(base) for base in self._node.bases)
        return {
            "name": self._node.name,
            "start": self._node.lineno - 1,
            "end": end_line - 1,
            "lines": self._class_lines(),
            "sloc": self._class_sloc(method_nodes),
            "is_data_class": self._is_dataclass(),
            "type_contract": self._is_type_contract(),
            "protocol": self._is_protocol(),
            "extends_external_class": bool(self._node.bases),
            CLASS_BASE_CLASS_NAMES_KEY: base_class_names,
            AST_INTERFACES_KEY: [],
        }
