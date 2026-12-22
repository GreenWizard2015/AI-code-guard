from __future__ import annotations

import ast
from collections.abc import Callable
from typing import TypeAlias

from implementation.types import JsonObject
from protocols import PythonRuleNodeDispatchContract

CallablePythonDispatchedNodeAnalysis: TypeAlias = Callable[
    [ast.AST, PythonRuleNodeDispatchContract],
    list[JsonObject],
]

PythonRuleNodeDispatchIndex: TypeAlias = dict[
    type[ast.AST],
    PythonRuleNodeDispatchContract,
]
