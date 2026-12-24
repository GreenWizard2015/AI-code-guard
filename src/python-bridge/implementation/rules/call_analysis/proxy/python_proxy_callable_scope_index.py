from __future__ import annotations

import ast

from implementation.ast.protocols import PythonAstTraversalAdapterProtocol
from implementation.protocols import (
    PythonProxyCallableDefinitionContract,
    PythonProxyCallableScopeIndexContract,
)


class PythonProxyCallableScopeIndex(PythonProxyCallableScopeIndexContract):
    """Responsibilities: _lexical scope indexing_, _binding shadow analysis_, _comprehension shadow lookup_."""

    _parents: dict[ast.AST, ast.AST]
    _traversal: PythonAstTraversalAdapterProtocol

    def __init__(self, traversal: PythonAstTraversalAdapterProtocol) -> None:
        """Responsibilities: _lexical scope traversal dependency_."""
        self._traversal = traversal
        self._parents = {}

    def index(self, tree: ast.Module) -> None:
        """Responsibilities: _AST parent relationships_."""
        pending: list[ast.AST] = [tree]
        while pending:
            parent = pending.pop()
            for child in self._traversal.children(parent):
                self._parents[child] = parent
                pending.append(child)

    def _scope_shadows(
        self,
        callable_scope: ast.AST,
        shadow_target: str,
        detected_globals: set[str],
    ) -> bool:
        """Responsibilities: _callable lexical binding shadow_."""
        pending: list[ast.AST]
        match callable_scope:
            case ast.FunctionDef(args=arguments, body=body) | ast.AsyncFunctionDef(args=arguments, body=body):
                pending = []
                pending.extend(body)
            case ast.Lambda(args=arguments, body=body):
                pending = [body]
            case _:
                return False
        return self._bindings_shadow(arguments, pending, shadow_target, detected_globals)

    def _bindings_shadow(
        self,
        arguments: ast.arguments,
        pending: list[ast.AST],
        shadow_target: str,
        detected_globals: set[str],
    ) -> bool:
        """Responsibilities: _callable binding shadow classification_."""
        local_names: set[str] = set()
        for argument in arguments.posonlyargs:
            local_names.add(argument.arg)
        for argument in arguments.args:
            local_names.add(argument.arg)
        for argument in arguments.kwonlyargs:
            local_names.add(argument.arg)
        if arguments.vararg is not None:
            local_names.add(arguments.vararg.arg)
        if arguments.kwarg is not None:
            local_names.add(arguments.kwarg.arg)
        declared_globals: set[str] = set()
        nonlocal_names: set[str] = set()
        self._collect_scope_bindings(pending, local_names, declared_globals, nonlocal_names)
        detected_globals.update(declared_globals)
        if shadow_target in declared_globals or shadow_target in nonlocal_names:
            return False
        return shadow_target in local_names

    def _definition_shadows(
        self,
        definition: PythonProxyCallableDefinitionContract,
        shadow_target: str,
        detected_globals: set[str],
    ) -> bool:
        """Responsibilities: _indexed callable binding shadow_."""
        pending: list[ast.AST] = []
        pending.extend(definition.body)
        return self._bindings_shadow(definition.args, pending, shadow_target, detected_globals)

    def _collect_scope_bindings(
        self,
        pending_nodes: list[ast.AST],
        local_names: set[str],
        global_names: set[str],
        nonlocal_names: set[str],
    ) -> None:
        """Responsibilities: _callable local binding index_."""
        while pending_nodes:
            candidate = pending_nodes.pop()
            match candidate:
                case (
                    ast.FunctionDef(name=local_name)
                    | ast.AsyncFunctionDef(name=local_name)
                    | ast.ClassDef(name=local_name)
                ):
                    local_names.add(local_name)
                    continue
                case ast.Lambda():
                    continue
                case ast.ListComp() | ast.SetComp() | ast.DictComp() | ast.GeneratorExp():
                    local_names.update(self._comprehension_expr_names(candidate))
                    continue
                case _:
                    self._record_scope_binding(candidate, local_names, global_names, nonlocal_names)
            match candidate:
                case ast.Lambda() | ast.ClassDef():
                    continue
                case ast.ListComp() | ast.SetComp() | ast.DictComp() | ast.GeneratorExp():
                    continue
                case _:
                    pending_nodes.extend(self._traversal.children(candidate))

    def _record_scope_binding(
        self,
        candidate: ast.AST,
        local_names: set[str],
        global_names: set[str],
        nonlocal_names: set[str],
    ) -> None:
        """Responsibilities: _single callable binding classification_."""
        match candidate:
            case ast.Name(id=local_name, ctx=ast.Store()):
                local_names.add(local_name)
            case ast.Import(names=aliases) | ast.ImportFrom(names=aliases):
                for alias in aliases:
                    local_name = alias.asname
                    if local_name is None:
                        module_segments = alias.name.split(".")
                        local_name = module_segments[0]
                    local_names.add(local_name)
            case ast.ExceptHandler(name=local_name) if local_name is not None:
                local_names.add(local_name)
            case ast.Global(names=declared):
                global_names.update(declared)
            case ast.Nonlocal(names=declared):
                nonlocal_names.update(declared)
            case _:
                pass

    def _node_within(self, node: ast.AST, containment_scope: ast.AST) -> bool:
        """Responsibilities: _AST scope containment lookup_."""
        candidate = node
        while True:
            if candidate is containment_scope:
                return True
            match self._parents.get(candidate):
                case ast.AST() as parent:
                    candidate = parent
                case _:
                    return False

    def _comprehension_expr_names(self, comprehension_scope: ast.AST) -> set[str]:
        """Responsibilities: _comprehension assignment names_."""
        names: set[str] = set()
        pending = [comprehension_scope]
        while pending:
            candidate = pending.pop()
            if candidate is not comprehension_scope:
                match candidate:
                    case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda() | ast.ClassDef():
                        continue
                    case _:
                        pass
            match candidate:
                case ast.NamedExpr(target=ast.Name(id=name)):
                    names.add(name)
                case _:
                    pass
            pending.extend(self._traversal.children(candidate))
        return names

    def _comprehension_binding_shadows(
        self,
        call: ast.Call,
        comprehension_node: ast.AST,
        shadow_target: str,
    ) -> bool:
        """Responsibilities: _comprehension target shadow lookup_."""
        match comprehension_node:
            case ast.ListComp(generators=generators) | ast.SetComp(generators=generators):
                pass
            case ast.DictComp(generators=generators) | ast.GeneratorExp(generators=generators):
                pass
            case _:
                return False
        active_targets: set[str] = set()
        for generator in generators:
            if self._node_within(call, generator.iter):
                return shadow_target in active_targets
            for target_node in self._traversal.walk(generator.target):
                match target_node:
                    case ast.Name(id=target_name):
                        active_targets.add(target_name)
                    case _:
                        pass
            for condition in generator.ifs:
                if self._node_within(call, condition):
                    return shadow_target in active_targets
        return shadow_target in active_targets

    def callable_binding_shadows(
        self,
        call: ast.Call,
        definition: PythonProxyCallableDefinitionContract,
        shadow_target: str,
    ) -> bool:
        """Responsibilities: _binding shadow lookup_."""
        candidate = self._parents.get(call)
        while candidate is not None:
            match candidate:
                case ast.FunctionDef() | ast.AsyncFunctionDef() | ast.Lambda():
                    declared_globals: set[str] = set()
                    if self._scope_shadows(candidate, shadow_target, declared_globals):
                        return True
                    if shadow_target in declared_globals:
                        return False
                case ast.ListComp() | ast.SetComp() | ast.DictComp() | ast.GeneratorExp():
                    if self._comprehension_binding_shadows(call, candidate, shadow_target):
                        return True
                case _:
                    pass
            candidate = self._parents.get(candidate)
        declared_globals = set()
        return self._definition_shadows(definition, shadow_target, declared_globals)
