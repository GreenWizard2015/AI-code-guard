import ast
from collections.abc import Callable
from typing import TYPE_CHECKING, TypeAlias

if TYPE_CHECKING:
    from implementation.types import JsonObject

JsonObjectList: TypeAlias = list["JsonObject"]
CallablePythonGlobalRuleCollection: TypeAlias = Callable[[], JsonObjectList]
CallablePythonModuleTypeIssues: TypeAlias = Callable[[ast.Module], JsonObjectList]
