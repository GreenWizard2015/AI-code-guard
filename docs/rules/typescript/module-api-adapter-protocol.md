# `module-api-adapter-protocol`

Description: Keep calls to imported module functions and external APIs inside a class implementing an interface whose name ends in `AdapterProtocol`. Calls in that adapter implementation file are exempt, including thin proxy methods.

Named imports that are type-only or use an all-uppercase constant name (for example, `UPPER_CAMEL_CASE`) are not treated as callable module APIs. Default imports, namespace imports, and lowercase named value imports are tracked, including aliases. The linter emits one diagnostic per imported module and lists every source location that uses it. That grouped report can be addressed with one or several narrow adapters, according to the responsibilities callers need.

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
import path from "node:path";

interface FileNameAdapterProtocol {
	getFileName(pathname: string): string;
}

interface DirectoryNameAdapterProtocol {
	getDirectoryName(pathname: string): string;
}

export class FileNameAdapter implements FileNameAdapterProtocol {
	public getFileName(pathname: string): string {
		return path.basename(pathname);
	}
}

export class DirectoryNameAdapter implements DirectoryNameAdapterProtocol {
	public getDirectoryName(pathname: string): string {
		return path.dirname(pathname);
	}
}
```

One imported module can have several narrow `AdapterProtocol` interfaces for
separate responsibilities. Here, callers can receive distinct adapters for
file paths and directory paths. The linter still groups usage by the imported
module and reports its call sites together. The example uses `node:path` for
path calculations; it does not read or write files.
