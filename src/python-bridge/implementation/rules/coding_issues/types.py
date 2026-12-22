from collections.abc import Callable
from typing import TYPE_CHECKING, TypeAlias

if TYPE_CHECKING:
    from implementation.types import JsonObject

CallablePythonGlobalRuleCollection: TypeAlias = Callable[[], list["JsonObject"]]
