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
# File: src/path_adapters_protocols.py
from typing import Protocol

class FileNameAdapterProtocol(Protocol):
    def file_name(self, pathname: str) -> str: ...

class DirectoryNameAdapterProtocol(Protocol):
    def directory_name(self, pathname: str) -> str: ...

# File: src/file_name_adapter.py
import posixpath
from src.path_adapters_protocols import FileNameAdapterProtocol

class FileNameAdapter(FileNameAdapterProtocol):
    def file_name(self, pathname: str) -> str:
        return posixpath.basename(pathname)

# File: src/directory_name_adapter.py
import posixpath
from src.path_adapters_protocols import DirectoryNameAdapterProtocol

class DirectoryNameAdapter(DirectoryNameAdapterProtocol):
    def directory_name(self, pathname: str) -> str:
        return posixpath.dirname(pathname)

# File: tests/test_path_adapters.py
from src.directory_name_adapter import DirectoryNameAdapter
from src.file_name_adapter import FileNameAdapter

def test_path_adapters_use_the_protocols() -> None:
    file_name_adapter = FileNameAdapter()
    directory_name_adapter = DirectoryNameAdapter()

    assert file_name_adapter.file_name("/workspace/source.py") == "source.py"
    assert directory_name_adapter.directory_name("/workspace/source.py") == "/workspace"
```

One imported module can have several narrow `AdapterProtocol` interfaces for separate responsibilities. The linter groups usage by imported module; each adapter implementation owns its direct `posixpath` access.
