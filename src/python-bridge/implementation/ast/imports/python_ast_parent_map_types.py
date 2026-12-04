from __future__ import annotations

import ast
from typing import TypeAlias

PythonAstParentNodes: TypeAlias = list[ast.AST]
PythonAstParentGraph: TypeAlias = dict[ast.AST, PythonAstParentNodes]
PythonAstParentGraphCache: TypeAlias = dict[ast.AST, PythonAstParentGraph]
