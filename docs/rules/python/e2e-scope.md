# e2e-scope

Description: Put every Python file below `tests/` that imports a listed module in an `e2e` directory. A listed package root also covers its submodules; the import counts even when unused. For the per-test reverse requirement, see `e2e-without-integration-import`.

## Marked imports

- `aiohttp`
- `amqp`
- `confluent_kafka`
- `httpx`
- `kafka`
- `os`
- `pathlib`
- `playwright`
- `psycopg`
- `psycopg2`
- `pymongo`
- `requests`
- `selenium`
- `shutil`
- `shutils`
- `socket`
- `subprocess`
- `tempfile`

## Bad

```python
# File: src/commands/command_runner.py
class CommandRunner:
    """Responsibilities: _command result ownership_."""

    def __init__(self, content: str) -> None:
        """Responsibilities: _command result state_."""
        self._content: str = content

    def content(self) -> str:
        """Responsibilities: _command result retrieval_."""
        return self._content.strip()

    def ready(self) -> bool:
        """Responsibilities: _command readiness_."""
        return len(self.content()) > 0
# File: tests/commands/test_command_runner.py
import shutils  # <- error
import unittest
from src.commands.command_runner import CommandRunner

class TestCommandRunner(unittest.TestCase):
    """Responsibilities: _command runner behavior_."""

    def test_content(self) -> None:
        """Responsibilities: _content retrieval behavior_."""
        runner = CommandRunner('ready')
        content = runner.content()
        shutils.run('echo ready')
        self.assertEqual(content, 'ready')
# File: cli.py
from src.commands.command_runner import CommandRunner

runner = CommandRunner('ready')
print(runner.ready())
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
        trimmed = self._value.strip()
        normalized_value = trimmed.lower()
        return normalized_value

    def ready(self) -> bool:
        """Responsibilities: _status readiness_."""
        expected_value = 'ready'
        return self.normalized() == expected_value

    def label(self, prefix: str) -> str:
        """Responsibilities: _status label formatting_."""
        clean_prefix = prefix.strip()
        return clean_prefix + ': ' + self.normalized()

    def contains(self, fragment: str) -> bool:
        """Responsibilities: _status fragment lookup_."""
        normalized_fragment = fragment.strip().lower()
        status_value = self.normalized()
        if not normalized_fragment:
            return False
        return normalized_fragment in status_value

    def report(self) -> None:
        """Responsibilities: _status output_."""
        normalized = self.normalized()
        label = self.label('State')
        contains = self.contains('ead')
        if self.ready():
            print(normalized, label, contains)
            return
        print('not ready', label)
# File: tests/domain/e2e/test_status.py
import shutils
import unittest
from src.domain.status import Status

class TestStatus(unittest.TestCase):
    """Responsibilities: _status behavior_."""

    def test_normalizes(self) -> None:
        """Responsibilities: _status normalization behavior_."""
        status = Status(' READY ')
        value = status.normalized()
        shutils.run('echo ready')
        self.assertEqual(value, 'ready')

    def test_classifies(self) -> None:
        """Responsibilities: _status readiness behavior_."""
        status = Status('ready')
        value = status.ready()
        shutils.run('echo ready')
        status.report()
        self.assertTrue(value)
# File: cli.py
from src.domain.status import Status

if __name__ == '__main__':
    status = Status(' READY ')
    status.report()
```

