# `assertion-list-size`

Description: Keep hardcoded lists in assertions to at most two items. Longer positional lists do not explain what each value means. Use an inline object with named keys when comparing several related values. Lists outside assertions are allowed.

## Bad

```ts
// File: tests/assertion-list-size.test.ts
import { expect, test } from "@jest/globals";

test("compares file names", () => {
	expect(result.asts.keys()).toEqual(["first.py", "second.py", "third.py"]);
});
```

## Good

```ts
// File: tests/assertion-list-size.test.ts
import { expect, test } from "@jest/globals";

test("compares file names by meaning", () => {
	const file_names = { first: "first.py", second: "second.py", third: "third.py" };
	const actual_file_names = [...result.asts.keys()];

	expect(actual_file_names).toEqual([file_names.first, file_names.second]);
	expect({ first: actual_file_names[0], second: actual_file_names[1], third: actual_file_names[2] }).toEqual(
		file_names,
	);
});
```
