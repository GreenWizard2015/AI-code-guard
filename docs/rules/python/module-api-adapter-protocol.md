# `module-api-adapter-protocol`

Description: Keep calls to imported module functions and external APIs inside a class implementing a `Protocol` whose name ends in `AdapterProtocol`. Calls in that adapter implementation file are exempt, including thin proxy methods.

The linter emits one diagnostic per imported module and lists every source location that uses it. That grouped report can be addressed with one or several narrow adapters, according to the responsibilities callers need. `from` imports whose imported name is an all-uppercase constant are not treated as callable module APIs. Module imports such as `import ast` are tracked by their imported module name, including aliases.

## Bad

```python
import ast

class TypeScriptParser:
    def parse(self, source: str):
        return ast.parse(source)
```

## Good

```python
import posixpath
from typing import Protocol

class FileNameAdapterProtocol(Protocol):
    def get_file_name(self, pathname: str) -> str: ...

class DirectoryNameAdapterProtocol(Protocol):
    def get_directory_name(self, pathname: str) -> str: ...

class FileNameAdapter(FileNameAdapterProtocol):
    def get_file_name(self, pathname: str) -> str:
        return posixpath.basename(pathname)

class DirectoryNameAdapter(DirectoryNameAdapterProtocol):
    def get_directory_name(self, pathname: str) -> str:
        return posixpath.dirname(pathname)
```

One imported module can have several narrow `AdapterProtocol` interfaces for
separate responsibilities. Here, callers can receive distinct adapters for
file paths and directory paths. The linter still groups usage by the imported
module and reports its call sites together. The example uses `posixpath` for
path calculations; it does not read or write files.
