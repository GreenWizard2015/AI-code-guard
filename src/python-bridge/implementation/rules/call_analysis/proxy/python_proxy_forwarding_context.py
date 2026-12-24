from __future__ import annotations

import ast

from implementation.protocols import PythonProxyCallableSyntaxContract
from implementation.rules.call_analysis.proxy.protocols import PythonProxyReceiverValidatorContract


class PythonProxyForwardingContext:
    """Responsibilities: _proxy forwarding state_, _argument matching_."""

    def _argument_root(self, expression: ast.AST) -> str:
        """Responsibilities: _forwarded argument identity_."""
        match expression:
            case ast.Name():
                return expression.id
            case ast.Attribute() | ast.Starred():
                return self._argument_root(expression.value)
            case _:
                return ""

    def _forwarded_names(self) -> list[str]:
        """Responsibilities: _forwarded parameter names_."""
        names: list[str] = []
        for argument in self._invocation.args:
            name = self._argument_root(argument)
            if not name:
                return []
            names.append(name)
        for keyword in self._invocation.keywords:
            if keyword.arg is None:
                return []
            name = self._argument_root(keyword.value)
            if not name:
                return []
            names.append(name)
        return names

    def _vararg_forwarded(self) -> bool:
        """Responsibilities: _variadic argument matching_."""
        if self._arguments.vararg is None:
            return True
        vararg_name = self._arguments.vararg.arg
        forwarded_count = 0
        for argument in self._invocation.args:
            match argument:
                case ast.Starred():
                    if self._argument_root(argument) == vararg_name:
                        forwarded_count += 1
        return forwarded_count == 1

    def _positional_parameters_forwarded(self) -> bool:
        """Responsibilities: _positional parameter forwarding_."""
        keyword_only = {argument.arg for argument in self._arguments.kwonlyargs}
        for argument in self._invocation.args:
            forwarded_name = self._argument_root(argument)
            if forwarded_name in keyword_only:
                return False
        return True

    def _argument_mapping_matches(self, parameters: list[str]) -> bool:
        """Responsibilities: _complete argument mapping_."""
        if not self._positional_parameters_forwarded():
            return False
        if not self._vararg_forwarded():
            return False
        forwarded_names = self._forwarded_names()
        if len(forwarded_names) != len(parameters):
            return False
        return sorted(forwarded_names) == sorted(parameters)

    def _forwarding_matches(self) -> bool:
        """Responsibilities: _callable forwarding comparison_."""
        if self._arguments.kwarg is not None:
            return False
        parameters = self.parameter_names()
        forwarded_count = len(self._invocation.args) + len(self._invocation.keywords)
        if forwarded_count != len(parameters):
            return False
        return self._argument_mapping_matches(parameters)

    def _method_receiver_target(self) -> bool:
        """Responsibilities: _method receiver target validation_."""
        positional = [*self._arguments.posonlyargs, *self._arguments.args]
        if not positional or positional[0].arg not in {"self", "cls"}:
            return True
        match self._invocation.func:
            case ast.Attribute(value=receiver):
                return self._receiver_aliases.valid(receiver, positional[0].arg)
            case _:
                return False

    def __init__(
        self,
        invocation: ast.Call,
        arguments: ast.arguments,
        receiver_aliases: PythonProxyReceiverValidatorContract,
        syntax: PythonProxyCallableSyntaxContract,
    ) -> None:
        """Responsibilities: _forwarding invocation ownership_."""
        self._invocation: ast.Call = invocation
        self._arguments: ast.arguments = arguments
        self._receiver_aliases: PythonProxyReceiverValidatorContract = receiver_aliases
        self._syntax: PythonProxyCallableSyntaxContract = syntax

    def parameter_names(self) -> list[str]:
        """Responsibilities: _callable parameter names_."""
        arguments = self._arguments
        positional = [*arguments.posonlyargs, *arguments.args]
        if positional and positional[0].arg in {"self", "cls"}:
            positional = positional[1:]
        names = [argument.arg for argument in positional]
        names.extend(argument.arg for argument in arguments.kwonlyargs)
        if arguments.vararg is not None:
            names.append(arguments.vararg.arg)
        return names

    def matches(self) -> bool:
        """Responsibilities: _proxy argument forwarding_."""
        if not self._syntax.supported_target(self._invocation):
            return False
        if not self._method_receiver_target():
            return False
        if self._syntax.owned_collection_mutation(self._arguments, self._invocation):
            return False
        return self._forwarding_matches()
