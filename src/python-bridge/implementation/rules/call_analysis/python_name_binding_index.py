from __future__ import annotations

import ast

from implementation.ast.constants import AST_DECLARATION_KEY
from implementation.ast.protocols import PythonAstNodeIndexContract
from implementation.rules.call_analysis.data_models import PythonNameBindingEvent, PythonNameBindingTreeState
from implementation.rules.call_analysis.options_protocols import PythonNameBindingEventContract
from implementation.rules.constants import (
    PYTHON_FUNCTION_KIND,
    PYTHON_MODULE_NAME_ABSENT,
    PYTHON_MODULE_NAME_BOUND,
    PYTHON_MODULE_NAME_REASSIGNED,
    PYTHON_NAME_BINDING_CALLABLE_SCOPE,
    PYTHON_NAME_BINDING_CLASS_SCOPE,
    PYTHON_NAME_BINDING_MODULE_SCOPE,
)
from implementation.types import PythonFunctionBoundNames


class PythonNameBindingIndex:
    """Responsibilities: _module binding state_, _callable name ownership_."""

    _tree: ast.AST
    _node_index: PythonAstNodeIndexContract
    _module_bound_names: set[str]
    _module_reassigned_names: set[str]
    _function_bound_names: PythonFunctionBoundNames
    _tree_state: PythonNameBindingTreeState
    _indexed: bool

    def _import_alias_name(self, alias: ast.alias) -> str:
        """Responsibilities: _import local name lookup_."""
        if alias.asname is not None:
            return alias.asname
        if "." in alias.name:
            separator = alias.name.find(".")
            return alias.name[:separator]
        return alias.name

    def _import_names(self, statement: ast.AST) -> list[str]:
        """Responsibilities: _import declaration names_."""
        match statement:
            case ast.Import(names=aliases) | ast.ImportFrom(names=aliases):
                return [self._import_alias_name(alias) for alias in aliases]
            case _:
                return []

    def _record_binding(
        self,
        event: PythonNameBindingEventContract,
        binding_name: str,
        binding_kind: str,
    ) -> None:
        """Responsibilities: _scoped name binding update_."""
        owner = event.owner
        if owner is not self._tree:
            self._function_bound_names.setdefault(owner, set()).add(binding_name)
            return
        if event.scope != PYTHON_NAME_BINDING_MODULE_SCOPE:
            return
        if binding_kind == PYTHON_FUNCTION_KIND and event.parent_node is not self._tree:
            return
        if binding_kind == "stored":
            self._module_reassigned_names.add(binding_name)
            return
        self._module_bound_names.add(binding_name)

    def _parent(self, descendant: ast.AST) -> ast.AST:
        """Responsibilities: _AST parent fallback_."""
        parents = self._node_index.parents(descendant)
        if parents:
            return parents[0]
        return self._tree

    def _event(
        self,
        candidate: ast.AST,
        parent_node: ast.AST,
    ) -> PythonNameBindingEventContract:
        """Responsibilities: _node binding context_."""
        owner = self._tree_state.callable_owners.get(parent_node, self._tree)
        scope = self._tree_state.binding_scopes.get(parent_node, PYTHON_NAME_BINDING_CLASS_SCOPE)
        return PythonNameBindingEvent(candidate, parent_node, owner, scope)

    def _record_node_bindings(self, child: ast.AST, event: PythonNameBindingEventContract) -> None:
        """Responsibilities: _declaration binding registration_."""
        for binding_name in self._import_names(child):
            self._record_binding(event, binding_name, "import")
        match child:
            case ast.FunctionDef(name=definition_name) | ast.AsyncFunctionDef(name=definition_name):
                self._record_binding(event, definition_name, PYTHON_FUNCTION_KIND)
            case ast.Name(id=stored_name, ctx=ast.Store()):
                self._record_binding(event, stored_name, "stored")
            case ast.arg(arg=argument_name) | ast.ClassDef(name=argument_name):
                self._record_binding(event, argument_name, AST_DECLARATION_KEY)

    def _index_scope(self, node: ast.AST, owner: ast.AST, scope: str) -> None:
        """Responsibilities: _lexical scope registration_."""
        callable_owners = self._tree_state.callable_owners
        binding_scopes = self._tree_state.binding_scopes
        match node:
            case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda():
                callable_owners[node] = node
                binding_scopes[node] = PYTHON_NAME_BINDING_CALLABLE_SCOPE
            case ast.ClassDef():
                callable_owners[node] = owner
                binding_scopes[node] = PYTHON_NAME_BINDING_CLASS_SCOPE
            case _:
                callable_owners[node] = owner
                binding_scopes[node] = scope

    def _index_node(self, child: ast.AST) -> None:
        """Responsibilities: _single AST node indexing_."""
        if child is self._tree:
            return
        event = self._event(child, self._parent(child))
        self._record_node_bindings(child, event)
        self._index_scope(event.node, event.owner, event.scope)

    def __init__(self, tree: ast.AST, node_index: PythonAstNodeIndexContract) -> None:
        """Responsibilities: _binding dependency setup_."""
        self._tree: ast.AST = tree
        self._node_index: PythonAstNodeIndexContract = node_index
        self._module_bound_names: set[str] = set()
        self._module_reassigned_names: set[str] = set()
        self._function_bound_names: PythonFunctionBoundNames = {}
        self._tree_state: PythonNameBindingTreeState = PythonNameBindingTreeState(
            {self._tree: self._tree},
            {self._tree: PYTHON_NAME_BINDING_MODULE_SCOPE},
        )
        self._indexed: bool = False

    def index_tree(self) -> None:
        """Responsibilities: _AST binding index construction_."""
        if self._indexed:
            return
        for child in self._node_index.nodes(self._tree):
            self._index_node(child)
        self._indexed = True

    def module_binding(self, module_name: str) -> str:
        """Responsibilities: _module binding lookup_."""
        match self._tree:
            case ast.Module():
                pass
            case _:
                return PYTHON_MODULE_NAME_ABSENT
        if module_name in self._module_reassigned_names:
            return PYTHON_MODULE_NAME_REASSIGNED
        if module_name in self._module_bound_names:
            return PYTHON_MODULE_NAME_BOUND
        return PYTHON_MODULE_NAME_ABSENT

    def function_binds(self, function: ast.AST, function_name: str) -> bool:
        """Responsibilities: _callable binding lookup_."""
        return function_name in self._function_bound_names.get(function, set())
