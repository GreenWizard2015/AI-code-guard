from __future__ import annotations

import ast

from implementation.references.protocols import (
    PythonContainerAssemblyContract,
    PythonReferenceAliasesContract,
)
from implementation.rules.constants import (
    PYTHON_COLLECTION_TYPE_FACTORIES,
    PYTHON_COLLECTIONS_MODULE,
    PYTHON_TYPING_EXTENSIONS_MODULE,
    PYTHON_TYPING_MODULE,
    PYTHON_TYPING_TYPE_FACTORIES,
    TYPE_FACTORIES,
)


class PythonTypeFactoryNames:
    """Responsibilities: _factory import alias tracking_, _factory expression matching_."""

    def _local_name(self, imported: ast.alias) -> str:
        """Responsibilities: _resolution imported factory name_."""
        if imported.asname is not None:
            return imported.asname
        return imported.name

    def _factory_module(self, module: str, name: str) -> bool:
        """Responsibilities: _factory declaration origin validation_."""
        if module in (PYTHON_TYPING_MODULE, PYTHON_TYPING_EXTENSIONS_MODULE):
            return name in PYTHON_TYPING_TYPE_FACTORIES
        return module == PYTHON_COLLECTIONS_MODULE and name in PYTHON_COLLECTION_TYPE_FACTORIES

    def _configure_import(self, node: ast.ImportFrom) -> None:
        """Responsibilities: _configuration imported factory aliases_."""
        module = node.module or ""
        for imported in node.names:
            if imported.name not in self._factory_names:
                continue
            if not self._factory_module(module, imported.name):
                continue
            self._aliases.add(self._local_name(imported))

    def _attribute_factory_name(self, expression: ast.Attribute) -> str:
        """Responsibilities: _qualified factory name resolution_."""
        match expression.value:
            case ast.Name(id=module_name):
                module = self._module_aliases.get(module_name, module_name)
            case _:
                return ""
        if not self._factory_module(module, expression.attr):
            return ""
        return expression.attr

    def _expression_name(self, factory_expression: ast.AST) -> str:
        """Responsibilities: _resolution factory expression name_."""
        match factory_expression:
            case ast.Subscript():
                return self._subscript_factory_name(factory_expression)
            case ast.Name(id=name):
                if name in self._aliases:
                    return name
                return ""
            case ast.Attribute(attr=name):
                if name in self._factory_names:
                    return self._attribute_factory_name(factory_expression)
                return ""
            case _:
                return ""

    def _subscript_factory_name(self, expression: ast.Subscript) -> str:
        """Responsibilities: _subscripted factory alias resolution_."""
        resolved = self._container_assembly.container_values().container_value(expression)
        if not resolved.found():
            return ""
        return self._expression_name(resolved.expression_node())

    def _configure_assignment_targets(
        self,
        targets: list[ast.expr],
        assigned_expression: ast.AST,
    ) -> None:
        """Responsibilities: _configuration assigned factory aliases_."""
        target_values: dict[str, ast.AST] = {}
        for target in targets:
            target_values.update(
                self._assignment_aliases.target_values(
                    target,
                    assigned_expression,
                    references_only=False,
                ),
            )
        for target_name, source in target_values.items():
            name = self._expression_name(source)
            self._aliases.discard(target_name)
            if name:
                self._aliases.add(target_name)

    def _configure_assignment(self, assignment_statement: ast.AST) -> None:
        """Responsibilities: _configuration factory assignment aliases_."""
        match assignment_statement:
            case ast.Assign(targets=targets, value=value):
                self._configure_assignment_targets(targets, value)
            case ast.AnnAssign(target=target, value=value) if value is not None:
                self._configure_assignment_targets([target], value)

    def __init__(
        self,
        container_assembly: PythonContainerAssemblyContract,
        assignment_aliases: PythonReferenceAliasesContract,
    ) -> None:
        """Responsibilities: _initialization factory alias state_."""
        self._factory_names: frozenset[str] = TYPE_FACTORIES
        self._aliases: set[str] = set()
        self._module_aliases: dict[str, str] = {}
        self._assignment_aliases: PythonReferenceAliasesContract = assignment_aliases
        self._container_assembly: PythonContainerAssemblyContract = container_assembly

    def observe(self, module_statement: ast.AST) -> None:
        """Responsibilities: _factory alias observation_."""
        self._container_assembly.observe(module_statement)
        match module_statement:
            case ast.ImportFrom():
                self._configure_import(module_statement)
            case ast.Import(names=imports):
                for imported in imports:
                    if imported.name in (PYTHON_TYPING_MODULE, PYTHON_TYPING_EXTENSIONS_MODULE):
                        self._module_aliases.update({imported.asname or imported.name: imported.name})
        self._configure_assignment(module_statement)

    def configure(self, tree: ast.AST) -> None:
        """Responsibilities: _configuration factory import aliases_."""
        self._container_assembly.clear()
        match tree:
            case ast.Module(body=nodes):
                for node in nodes:
                    self.observe(node)

    def matches(self, factory_candidate: ast.AST) -> bool:
        """Responsibilities: _classification factory expression_."""
        return bool(self._expression_name(factory_candidate))
