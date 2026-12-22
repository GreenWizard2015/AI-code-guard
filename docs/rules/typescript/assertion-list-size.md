# `assertion-list-size`

Description: Keep hardcoded lists in assertions to at most two items. Longer positional lists do not explain what each value means. Use an inline object with named keys when comparing several related values. Lists outside assertions are allowed.

## Bad

```ts
expect(result.asts.keys()).toEqual(["first.py", "second.py", "third.py"]);
```

## Good

```ts
expect(result.asts.keys()).toEqual(["first.py", "second.py"]);

const values = ["first.py", "second.py", "third.py"];

expect({
	first: values[0],
	second: values[1],
	third: values[2],
}).toEqual({
	first: "first.py",
	second: "second.py",
	third: "third.py",
});
```
