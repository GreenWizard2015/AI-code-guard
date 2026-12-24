# `module-api-adapter-protocol`

Description: Keep calls to imported module functions and external APIs inside a class implementing an interface whose name ends in `AdapterProtocol`. Calls in that adapter implementation file are exempt, including thin proxy methods.

Named imports that are type-only or use an all-uppercase constant name (for example, `UPPER_CAMEL_CASE`) are not treated as callable module APIs. Default imports, namespace imports, and lowercase named value imports are tracked, including aliases. The linter emits one diagnostic per imported module and lists every source location that uses it. That grouped report can be addressed with one or several narrow adapters, according to the responsibilities callers need.

Ambient TypeScript APIs are covered too, even when no import exists. This includes global runtime objects such as `JSON`, `window`, and `document`, and ambient platform types such as `Window`, `Document`, `Node`, and `HTMLElement`. Reads and calls through those globals belong behind an injected `AdapterProtocol`; a local declaration that shadows a global name is not treated as a global API use.

Base ECMAScript types and constructors such as `Array`, `Map`, `Promise`, and `Error` are language building blocks and are excluded. This boundary is derived by parsing the TypeScript standard library declarations, so platform globals remain covered without maintaining a hardcoded API-name list.

## Bad

```ts
import ts from "typescript";

export class TypeScriptParser {
	public parse(source: string) {
		return ts.createSourceFile("source.ts", source, ts.ScriptTarget.Latest);
	}
}
```

## Good

```ts
// File: src/path_adapters_protocols.ts
export interface FileNameAdapterProtocol {
	file_name(pathname: string): string;
}

export interface DirectoryNameAdapterProtocol {
	directory_name(pathname: string): string;
}

// File: src/file_name_adapter.ts
import path from "node:path";
import type { FileNameAdapterProtocol } from "src/path_adapters_protocols";

export class FileNameAdapter implements FileNameAdapterProtocol {
	public file_name(pathname: string): string {
		return path.basename(pathname);
	}
}

// File: src/directory_name_adapter.ts
import path from "node:path";
import type { DirectoryNameAdapterProtocol } from "src/path_adapters_protocols";

export class DirectoryNameAdapter implements DirectoryNameAdapterProtocol {
	public directory_name(pathname: string): string {
		return path.dirname(pathname);
	}
}

// File: tests/path_adapters.test.ts
import { expect, test } from "@jest/globals";
import { DirectoryNameAdapter } from "src/directory_name_adapter";
import { FileNameAdapter } from "src/file_name_adapter";

test("uses path adapters through their protocols", () => {
	const file_name_adapter = new FileNameAdapter();
	const directory_name_adapter = new DirectoryNameAdapter();

	expect(file_name_adapter.file_name("/workspace/source.ts")).toBe("source.ts");
	expect(directory_name_adapter.directory_name("/workspace/source.ts")).toBe("/workspace");
});
```

One imported module can have several narrow `AdapterProtocol` interfaces for separate responsibilities. The linter groups usage by imported module; callers receive only the adapter behavior they need. Each adapter implementation owns its direct `node:path` access.
