# `hidden-constructor-dependency`

The constructor hides a project dependency.
Description: Do not create a project-owned class with no arguments inside a constructor. Pass the project object through an explicit constructor dependency. Standard-library and third-party classes are outside this rule. Built-in `list()` and `dict()` construction is also ignored. The rule checks zero-argument syntax and does not infer whether constructor arguments are dependencies.

## Bad

```python
# File: src/protocols.py
from typing import Protocol

class ClockContract(Protocol):
	def now(self, step: int) -> int: ...
	def elapsed_since(self, previous: int, current: int) -> int: ...
	def normalize(self, value: int) -> int: ...
	def maximum(self, first: int, second: int) -> int: ...
	def minimum(self, first: int, second: int) -> int: ...
# File: src/clock.py
from src.protocols import ClockContract

class Clock(ClockContract):
	def __init__(self, offset: int = 0) -> None:
		self._offset: int = offset
	def now(self, step: int) -> int:
		return self._offset + step
	def elapsed_since(self, previous: int, current: int) -> int:
		if current <= previous: return 0
		return current - previous
	def normalize(self, value: int) -> int:
		if value < 0: return 0
		return value
	def maximum(self, first: int, second: int) -> int:
		if first > second: return first
		return second
	def minimum(self, first: int, second: int) -> int:
		if first < second: return first
		return second
# File: src/scheduler.py
from src.clock import Clock

class Scheduler:
	def __init__(self) -> None:
		self._clock: Clock = Clock()  # <- error
	def schedule(self, amount: int) -> int:
		return self._clock.now(self._clock.normalize(amount))
	def run_batch(self, amounts: list[int]) -> int:
		latest = 0
		for amount in amounts:
			scheduled = self.schedule(amount)
			latest = self._clock.maximum(latest, scheduled)
		return latest
	def within_window(self, candidate: int, lower: int, upper: int) -> bool:
		normalized = self._clock.normalize(candidate)
		earliest = self._clock.minimum(lower, upper)
		latest = self._clock.maximum(lower, upper)
		if normalized < earliest: return False
		return normalized <= latest
	def status(self, previous: int, current: int) -> str:
		return f"{self._clock.elapsed_since(previous, current)}:{self.schedule(current)}"
	def report(self, delay: int) -> None:
		scheduled = self.run_batch([delay])
		current_status = self.status(0, delay)
		allowed = self.within_window(delay, 0, scheduled)
		print(f"scheduled:{scheduled}:{current_status}:within={allowed}")
# File: cli.py
from src.scheduler import Scheduler

if __name__ == "__main__":
	scheduler = Scheduler()
	scheduler.report(3)
```

## Good

```python
# File: src/protocols.py
from typing import Protocol

class ClockContract(Protocol):
	def now(self, step: int) -> int: ...
	def elapsed_since(self, previous: int, current: int) -> int: ...
	def normalize(self, value: int) -> int: ...
	def maximum(self, first: int, second: int) -> int: ...
	def minimum(self, first: int, second: int) -> int: ...
# File: src/clock.py
from src.protocols import ClockContract

class Clock(ClockContract):
	def __init__(self, offset: int = 0) -> None:
		self._offset: int = offset
	def now(self, step: int) -> int:
		return self._offset + step
	def elapsed_since(self, previous: int, current: int) -> int:
		if current <= previous: return 0
		return current - previous
	def normalize(self, value: int) -> int:
		if value < 0: return 0
		return value
	def maximum(self, first: int, second: int) -> int:
		if first > second: return first
		return second
	def minimum(self, first: int, second: int) -> int:
		if first < second: return first
		return second
# File: src/scheduler.py
from src.protocols import ClockContract

class Scheduler:
	def __init__(self, clock: ClockContract) -> None:
		self._clock: ClockContract = clock
	def schedule(self, amount: int) -> int:
		return self._clock.now(self._clock.normalize(amount))
	def run_batch(self, amounts: list[int]) -> int:
		latest = 0
		for amount in amounts:
			scheduled = self.schedule(amount)
			latest = self._clock.maximum(latest, scheduled)
		return latest
	def within_window(self, candidate: int, lower: int, upper: int) -> bool:
		normalized = self._clock.normalize(candidate)
		earliest = self._clock.minimum(lower, upper)
		latest = self._clock.maximum(lower, upper)
		if normalized < earliest: return False
		return normalized <= latest
	def status(self, previous: int, current: int) -> str:
		return f"{self._clock.elapsed_since(previous, current)}:{self.schedule(current)}"
	def report(self, delay: int) -> None:
		scheduled = self.run_batch([delay])
		current_status = self.status(0, delay)
		allowed = self.within_window(delay, 0, scheduled)
		print(f"scheduled:{scheduled}:{current_status}:within={allowed}")
# File: cli.py
from src.clock import Clock
from src.scheduler import Scheduler

if __name__ == "__main__":
	scheduler = Scheduler(Clock(5))
	scheduler.report(3)
```
