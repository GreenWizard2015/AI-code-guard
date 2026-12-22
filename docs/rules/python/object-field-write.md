# `object-field-write`

Description: Assign only to `self._field` and its nested named fields.

## Bad

```python
# File: src/store.py
from __future__ import annotations
from src.state_contract import StateContract
from src.state import State

class Store:
    def __init__(self, state: StateContract) -> None:
        self._state: StateContract = state

    def update(self, other: Store) -> None:
        self.state = "public"  # <- error
        other._state.value = "foreign"  # <- error
        create_store().state = "temporary"  # <- error

    def ready(self) -> bool:
        return len(self._state.value) > 0

    def state_label(self) -> str:
        value = self._state.value
        return value.strip()

    def summary(self) -> str:
        state = "ready" if self.ready() else "empty"
        return f"{self.state_label()}: {state}"

    def report(self) -> None:
        print(f"Store: {self.summary()}")

def create_store() -> Store:
    return Store(State())
# File: src/state.py
from src.state_contract import StateContract

class State(StateContract):
    value: str = "ready"
# File: src/state_contract.py
from typing import Protocol

class StateContract(Protocol):
    value: str
# File: cli.py
from src.store import Store
from src.state import State

if __name__ == "__main__":
    store = Store(State())
    store.update(Store(State()))
    store.report()
```

## Good

```python
# File: src/store.py
from __future__ import annotations

class Store:
    def __init__(self, state: dict[str, str]) -> None:
        self._state: dict[str, str] = state

    def update(self) -> None:
        self._state["value"] = "updated"

    def ready(self) -> bool:
        return len(self._state["value"]) > 0

    def state_label(self) -> str:
        value = self._state["value"]
        return value.strip()

    def summary(self) -> str:
        state = "ready" if self.ready() else "empty"
        return f"{self.state_label()}: {state}"

    def report(self) -> None:
        print(f"Store: {self.summary()}")
# File: cli.py
from src.store import Store

if __name__ == "__main__":
    store = Store({"value": "ready"})
    store.update()
    store.report()
```
