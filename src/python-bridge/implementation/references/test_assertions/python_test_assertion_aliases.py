from __future__ import annotations

import ast
from collections.abc import Set as AbstractSet
from functools import cached_property

from implementation.references.constants import PYTHON_ASSERT_RAISES_NAME
from implementation.references.protocols import (
    PythonTestAssertionAliasNamesContract,
    PythonTestAssertionAliasOptionsContract,
)
from implementation.references.test_assertions.data_models import (
    PythonTestAssertionAliasNames,
)


class PythonTestAssertionAliases:
    """Responsibilities: _assertion alias resolution_, _exception assertion resolution_."""

    _options: PythonTestAssertionAliasOptionsContract

    def _getattr_reference(self, getattr_expression: ast.AST, prefix: str) -> bool:
        """Responsibilities: _getattr assertion reference classification_."""
        match getattr_expression:
            case ast.Call(
                func=ast.Name(id="getattr"),
                args=[ast.Name(id="self"), name, *_],
            ):
                return self._options.container_keys.static_key(name).startswith(prefix)
            case _:
                return False

    def _attribute_reference(self, value: ast.Attribute, prefix: str) -> bool:
        """Responsibilities: _attribute assertion reference classification_."""
        match value:
            case ast.Attribute(value=ast.Name(id="self"), attr=attribute):
                return attribute.startswith(prefix)
            case _:
                return False

    def _is_assertion_reference(
        self,
        candidate: ast.AST,
        assertion_aliases: AbstractSet[str],
    ) -> bool:
        """Responsibilities: _assertion method reference classification_."""
        match candidate:
            case ast.Subscript():
                resolved = self._options.container_values.container_value(candidate)
                if not resolved.found():
                    return False
                return self._is_assertion_reference(
                    resolved.expression_node(),
                    assertion_aliases,
                )
            case ast.Name(id=name):
                return name in assertion_aliases
            case ast.Call():
                return self._getattr_reference(candidate, "assert")
            case ast.Attribute():
                return self._attribute_reference(candidate, "assert")
            case _:
                return False

    def _is_exception_reference(
        self,
        candidate: ast.AST,
        exception_aliases: AbstractSet[str],
    ) -> bool:
        """Responsibilities: _exception method reference classification_."""
        match candidate:
            case ast.Subscript():
                resolved = self._options.container_values.container_value(candidate)
                if not resolved.found():
                    return False
                return self._is_exception_reference(
                    resolved.expression_node(),
                    exception_aliases,
                )
            case ast.Name(id=name):
                return name in exception_aliases
            case ast.Call():
                return self._getattr_reference(candidate, PYTHON_ASSERT_RAISES_NAME)
            case ast.Attribute():
                return self._attribute_reference(candidate, PYTHON_ASSERT_RAISES_NAME)
            case _:
                return False

    def _assignment_targets(self, assignment: ast.AST) -> dict[str, ast.AST]:
        """Responsibilities: _assignment alias targets_."""
        match assignment:
            case ast.Assign(targets=targets, value=value):
                target_values: dict[str, ast.AST] = {}
                for target in targets:
                    target_values.update(
                        self._options.assignment_aliases.target_values(
                            target,
                            value,
                            references_only=False,
                        ),
                    )
                return target_values
            case ast.AnnAssign(target=target, value=value) if value is not None:
                return self._options.assignment_aliases.target_values(
                    target,
                    value,
                    references_only=False,
                )
            case _:
                return {}

    def _configure_aliases(
        self,
        assignment: ast.AST,
        assertion_aliases: set[str],
        exception_aliases: set[str],
    ) -> None:
        """Responsibilities: _assertion alias state_."""
        for target, value in self._assignment_targets(assignment).items():
            if self._is_assertion_reference(value, assertion_aliases):
                assertion_aliases.add(target)
            else:
                assertion_aliases.discard(target)
            if self._is_exception_reference(value, exception_aliases):
                exception_aliases.add(target)
            else:
                exception_aliases.discard(target)

    def _observe_alias_node(
        self,
        node: ast.AST,
        assertion_aliases: set[str],
        exception_aliases: set[str],
    ) -> None:
        """Responsibilities: _ordered assertion alias observation_."""
        match node:
            case ast.Import() | ast.Assign() | ast.AnnAssign():
                self._options.container_aliases.observe(node)
            case _:
                return
        match node:
            case ast.Assign() | ast.AnnAssign():
                self._configure_aliases(node, assertion_aliases, exception_aliases)

    @cached_property
    def _aliases(self) -> PythonTestAssertionAliasNamesContract:
        """Responsibilities: _assertion alias cache_."""
        assertion_aliases: set[str] = set()
        exception_aliases: set[str] = set()
        container_aliases = self._options.container_aliases
        nodes = self._options.node_index.nodes(self._options.node)
        for node in nodes:
            self._observe_alias_node(node, assertion_aliases, exception_aliases)
        if nodes:
            container_aliases.state().scope().select_scope_node(nodes[-1])
        return PythonTestAssertionAliasNames(
            frozenset(assertion_aliases),
            frozenset(exception_aliases),
        )

    def _exception_function_reference(self, function: ast.AST) -> bool:
        """Responsibilities: _exception assertion reference_."""
        aliases = self._aliases
        match function:
            case ast.Name(id=name):
                return name in aliases.exception_names
            case ast.Subscript():
                resolved = self._options.container_values.container_value(function)
                if not resolved.found():
                    return False
                return self._is_exception_reference(
                    resolved.expression_node(),
                    aliases.exception_names,
                )
            case ast.Call():
                return self._is_exception_reference(function, aliases.exception_names)
            case ast.Attribute(attr=attribute):
                return attribute.startswith(PYTHON_ASSERT_RAISES_NAME)
            case _:
                return False

    def __init__(self, options: PythonTestAssertionAliasOptionsContract) -> None:
        """Responsibilities: _initialization assertion alias state_."""
        self._options: PythonTestAssertionAliasOptionsContract = options

    def assertion_call(self, node: ast.Call) -> bool:
        """Responsibilities: _assertion reference classification_."""
        aliases = self._aliases
        function: ast.AST = node.func
        match function:
            case ast.Subscript():
                resolved = self._options.container_values.container_value(function)
                if not resolved.found():
                    return False
                function = resolved.expression_node()
        return self._is_assertion_reference(function, aliases.assertion_names)

    def exception_assertion(self, node: ast.Call) -> bool:
        """Responsibilities: _exception assertion classification_."""
        if not self.assertion_call(node):
            return False
        return self._exception_function_reference(node.func)

    def assertion_alias_present(self) -> bool:
        """Responsibilities: _assertion alias presence_."""
        aliases = self._aliases.assertion_names
        for item in self._options.node_index.nodes(self._options.node):
            match item:
                case ast.Call(func=ast.Name(id=name)) if name in aliases:
                    return True
                case ast.Call(func=ast.Subscript()) if self.assertion_call(item):
                    return True
        return False
