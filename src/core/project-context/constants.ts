import type { ProjectNames } from "src/project_analysis_types";
import ts from "typescript";

const TYPE_SCRIPT_READY_VALUE_RULE_NODE_KINDS: readonly ts.SyntaxKind[] = [
	ts.SyntaxKind.CallExpression,
	ts.SyntaxKind.ElementAccessExpression,
	ts.SyntaxKind.Identifier,
	ts.SyntaxKind.ObjectLiteralExpression,
];

const TYPE_SCRIPT_READY_NAMING_RULE_NODE_KINDS: readonly ts.SyntaxKind[] = [
	ts.SyntaxKind.FunctionDeclaration,
	ts.SyntaxKind.MethodDeclaration,
	ts.SyntaxKind.MethodSignature,
	ts.SyntaxKind.PropertyDeclaration,
	ts.SyntaxKind.PropertySignature,
	ts.SyntaxKind.Parameter,
	ts.SyntaxKind.VariableDeclaration,
	ts.SyntaxKind.ImportClause,
	ts.SyntaxKind.ImportSpecifier,
	ts.SyntaxKind.NamespaceImport,
	ts.SyntaxKind.ClassDeclaration,
	ts.SyntaxKind.ClassExpression,
	ts.SyntaxKind.InterfaceDeclaration,
	ts.SyntaxKind.TypeAliasDeclaration,
	ts.SyntaxKind.EnumDeclaration,
];

const TYPE_SCRIPT_READY_VALUE_KIND_SET: ReadonlySet<number> = new Set(TYPE_SCRIPT_READY_VALUE_RULE_NODE_KINDS);
const TYPE_SCRIPT_READY_NAMING_KIND_SET: ReadonlySet<number> = new Set(TYPE_SCRIPT_READY_NAMING_RULE_NODE_KINDS);

const TYPE_SCRIPT_READY_REGISTERED_KIND_FLAGS: readonly number[] = Array.from(
	{ length: ts.SyntaxKind.Count },
	(_, kind) => {
		const is_value_kind = TYPE_SCRIPT_READY_VALUE_KIND_SET.has(kind);
		if (is_value_kind) {
			return 1;
		}
		const is_naming_kind = TYPE_SCRIPT_READY_NAMING_KIND_SET.has(kind);
		if (is_naming_kind) {
			return 1;
		}
		return 0;
	},
);

/** Responsibilities: _ready TypeScript rule kinds_. **/
export const TYPE_SCRIPT_READY_RULE_KINDS = {
	registered: TYPE_SCRIPT_READY_REGISTERED_KIND_FLAGS,
	value: TYPE_SCRIPT_READY_VALUE_KIND_SET,
	naming: TYPE_SCRIPT_READY_NAMING_KIND_SET,
};

/** Responsibilities: _empty project-name indexes_. **/
export const EMPTY_PROJECT_NAMES: ProjectNames = {
	project_class_names: new Set(),
	python_class_names: new Set(),
	typescript_class_names: new Set(),
	project_protocol_names: new Set(),
	project_interface_names: new Set(),
	project_contract_names: new Set(),
	project_type_names: new Set(),
	project_alias_names: new Set(),
	typescript_type_names: new Set(),
	typescript_alias_names: new Set(),
};
