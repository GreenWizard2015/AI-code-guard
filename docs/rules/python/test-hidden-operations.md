# test-hidden-operations

Description: Python test files may contain imports, `unittest.TestCase` test classes, and `test_*` methods only. Do not define module or class variables, helper functions/methods, pytest fixtures, or setup/teardown methods (`setUp`, `asyncSetUp`, `setUpClass`, `setUpModule`, `setup_method`, `setup_class`, `setup_module`, `setup_function`, and their teardown counterparts). Create dependencies and clean them up inside each test. Local values inside a test body are allowed.

Explicit parameterized cases are allowed. For example, `@parameterized.expand([...])` supplies test inputs directly and is not hidden fixture injection.

## Bad

```python
# File: tests/test_value.py
import pytest

@pytest.fixture
def value():
    return "ready"

class TestValue:
    def setUp(self):
        self.value = "ready"

    def test_is_ready(self):
        assert self.value == "ready"

def test_uses_injected_value(value): # <- error
    assert value == "ready"
```

## Good

Create the value and its collaborators inside each test method. Perform cleanup in that
method before it returns; avoid `@pytest.fixture`, injected fixture parameters, `setUp`,
and `tearDown` hooks.

```python
# File: src/domain/label_value.py
class LabelValue:
    """Responsibilities: _label value behavior_."""

    def __init__(self, value: str) -> None:
        """Responsibilities: _label value initialization_."""
        self._value: str = value

    def normalized(self) -> str:
        """Responsibilities: _label normalization_."""
        return self._value.strip().lower()

    def prefixed(self, prefix: str) -> str:
        """Responsibilities: _label prefix composition_."""
        return f"{prefix}: {self.normalized()}"

    def word_count(self) -> int:
        """Responsibilities: _label word counting_."""
        return len(self.normalized().split())

    def contains_text(self) -> bool:
        """Responsibilities: _label content classification_."""
        return len(self.normalized()) > 0

    def report(self) -> str:
        """Responsibilities: _label value reporting_."""
        label = self.prefixed("State")
        print(label)
        return label
# File: tests/domain/test_label_value.py
import unittest
from src.domain.label_value import LabelValue

class TestValue(unittest.TestCase):
    def test_normalizes_value(self) -> None:
        value = LabelValue(" READY ")
        normalized = value.normalized()
        word_count = value.word_count()
        self.assertEqual((normalized, word_count), ("ready", 1))

    def test_composes_prefix(self) -> None:
        value = LabelValue("ready")
        prefixed = value.prefixed("State")
        contains_text = value.contains_text()
        self.assertEqual((prefixed, contains_text), ("State: ready", True))
# File: cli.py
from src.domain.label_value import LabelValue

if __name__ == "__main__":
    first = LabelValue("ready")
    second = LabelValue("done")
    normalized = first.normalized()
    word_count = first.word_count()
    contains_text = first.contains_text()
    first_label = first.report()
    second_label = second.report()
```
