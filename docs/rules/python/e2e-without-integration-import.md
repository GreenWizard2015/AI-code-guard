# e2e-without-integration-import

Description: Move a Python test outside `e2e` when that specific test uses neither an integration import listed by [`e2e-scope`](e2e-scope.md) nor an imported helper under `tests/**/e2e/**`. Attribute helper imports to the test that uses the imported binding; unused and side-effect-only imports do not count. Split files that mix E2E tests and ordinary tests.

## Bad

```python
# File: src/domain/status.py
class Status:
    """Responsibilities: _status reporting_."""

    def __init__(self, value: str) -> None:
        """Responsibilities: _status state_."""
        self._value: str = value

    def normalized(self) -> str:
        """Responsibilities: _status normalization_."""
        return self._value.strip().lower()

    def ready(self) -> bool:
        """Responsibilities: _status readiness_."""
        return self.normalized() == "ready"

    def label(self, prefix: str) -> str:
        """Responsibilities: _status label formatting_."""
        return prefix.strip() + ": " + self.normalized()

    def contains(self, fragment: str) -> bool:
        """Responsibilities: _status fragment lookup_."""
        return fragment.strip().lower() in self.normalized()

    def report(self) -> str:
        """Responsibilities: _status report formatting_."""
        parts = [self.normalized(), str(self.ready()), self.label("Status"), str(self.contains("ead"))]
        return " ".join(parts)
# File: tests/domain/e2e/test_status.py
import unittest
from src.domain.status import Status

class TestStatus(unittest.TestCase):
    """Responsibilities: _status behavior_."""

    def test_normalizes(self) -> None:  # <- error
        """Responsibilities: _status normalization behavior_."""
        status = Status(" READY ")
        value = status.normalized()
        self.assertEqual(value, "ready")

    def test_classifies(self) -> None:  # <- error
        """Responsibilities: _status readiness behavior_."""
        status = Status("ready")
        value = status.ready()
        status.report()
        self.assertTrue(value)
# File: cli.py
from src.domain.status import Status

if __name__ == "__main__":
    status = Status(" READY ")
    print(status.report())
```

## Good

```python
# File: src/domain/status.py
class Status:
    """Responsibilities: _status reporting_."""

    def __init__(self, value: str) -> None:
        """Responsibilities: _status state_."""
        self._value: str = value

    def normalized(self) -> str:
        """Responsibilities: _status normalization_."""
        return self._value.strip().lower()

    def ready(self) -> bool:
        """Responsibilities: _status readiness_."""
        return self.normalized() == "ready"

    def label(self, prefix: str) -> str:
        """Responsibilities: _status label formatting_."""
        return prefix.strip() + ": " + self.normalized()

    def contains(self, fragment: str) -> bool:
        """Responsibilities: _status fragment lookup_."""
        return fragment.strip().lower() in self.normalized()

    def report(self) -> str:
        """Responsibilities: _status report formatting_."""
        parts = [self.normalized(), str(self.ready()), self.label("Status"), str(self.contains("ead"))]
        return " ".join(parts)
# File: tests/domain/test_status.py
import unittest
from src.domain.status import Status

class TestStatus(unittest.TestCase):
    """Responsibilities: _status behavior_."""

    def test_normalizes(self) -> None:
        """Responsibilities: _status normalization behavior_."""
        status = Status(" READY ")
        value = status.normalized()
        self.assertEqual(value, "ready")

    def test_classifies(self) -> None:
        """Responsibilities: _status readiness behavior_."""
        status = Status("ready")
        value = status.ready()
        status.report()
        self.assertTrue(value)
# File: cli.py
from src.domain.status import Status

if __name__ == "__main__":
    status = Status(" READY ")
    print(status.report())
```
