# `assertion-list-size`

Description: Keep hardcoded lists in assertions to at most two items. Longer positional lists do not explain what each value means. Use a dictionary with named keys when comparing several related values. Lists outside assertions are allowed.

## Bad

```python
self.assertEqual(result.keys(), ["first.py", "second.py", "third.py"])
```

## Good

```python
self.assertEqual(result.keys(), ["first.py", "second.py"])

values = ["first.py", "second.py", "third.py"]

self.assertEqual(
    {
        "first": values[0],
        "second": values[1],
        "third": values[2],
    },
    {
        "first": "first.py",
        "second": "second.py",
        "third": "third.py",
    },
)
```
