# `assertion-list-size`

Description: Keep hardcoded lists in assertions to at most two items. Longer positional lists do not explain what each value means. Use a dictionary with named keys when comparing several related values. Lists outside assertions are allowed.

## Bad

```python
# File: tests/test_assertion_list_size.py
import unittest

class AssertionListSizeTest(unittest.TestCase):
    def test_compares_file_names(self) -> None:
        self.assertEqual(result.keys(), ["first.py", "second.py", "third.py"])
```

## Good

```python
# File: tests/test_assertion_list_size.py
import unittest

class AssertionListSizeTest(unittest.TestCase):
    def test_compares_file_names_by_meaning(self) -> None:
        file_names = {"first": "first.py", "second": "second.py", "third": "third.py"}
        actual_file_names = list(result.keys())

        self.assertEqual(actual_file_names, [file_names["first"], file_names["second"]])
        self.assertEqual(
            {"first": actual_file_names[0], "second": actual_file_names[1], "third": actual_file_names[2]},
            file_names,
        )
```
