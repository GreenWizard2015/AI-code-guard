import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { RuleContract } from "src/reporting_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { ObjectCallableAliases } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_callable_aliases";
import { ObjectCallableExpression } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_callable_expression";
import { ObjectLiteralAliases } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_literal_aliases";
import { ObjectLiteralTypeAliasChain } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_literal_type_alias_chain";
import { ObjectLiteralTypeNameLookupSet } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_literal_type_name_lookup_set";
import { ObjectLiteralTypeReferenceChecker } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_literal_type_reference_checker";
import type {
	ObjectCallableOutputMatchState,
	ObjectLiteralReturnsOptions,
	ObjectReturnTypeCheckRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { ObjectLiteralReturnsContract, ObjectLiteralTypeNameLookupContract } from "src/shared_services_protocols";
import type {
	FakeObjectContract,
	ObjectCallableAliasesContract,
	ObjectLiteralAliasesContract,
} from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptTypeNameLookupContract } from "src/typescript_runtime_protocols";
import type { TypeScriptAstNodeCollection } from "src/typescript_runtime_types";
import ts from "typescript";

/** Responsibilities: _contract results_, _type aliases_. **/
export class ObjectLiteralReturns implements ObjectLiteralReturnsContract {
	private readonly _rule: RuleContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _fake_object: FakeObjectContract;
	private readonly _object_aliases: ObjectLiteralAliasesContract;
	private readonly _callable_aliases: ObjectCallableAliasesContract;
	private readonly _project_contract_names: ReadonlySet<string>;
	private readonly _project_interface_names: ReadonlySet<string>;
	private readonly _project_class_names: ReadonlySet<string>;
	private readonly _local_type_aliases: ReadonlySet<string>;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _typescript_adapters: TypeScriptModuleAdapterDependencies;
	private readonly _function_parent_kinds: Set<ts.SyntaxKind>;

	/** Responsibilities: _resolution textual name output_. **/
	private type_name(node: ts.EntityName): string {
		if (this._expression_adapters.shape.is_identifier(node)) {
			return node.text;
		}
		return node.right.text;
	}

	/** Responsibilities: _contract alias grouping_. **/
	private aliases_by_target(aliases: readonly ts.TypeAliasDeclaration[]): Map<string, ts.TypeAliasDeclaration[]> {
		const grouped = new Map<string, ts.TypeAliasDeclaration[]>();
		for (const alias of aliases) {
			this._typescript_adapters.type_syntax.type_reference_node(alias.type).visit(
				(reference) => {
					const target = this.type_name(reference.typeName);
					const target_aliases = grouped.get(target);
					if (target_aliases === undefined) {
						grouped.set(target, [alias]);
						return;
					}
					target_aliases.push(alias);
				},
				() => undefined,
			);
		}
		return grouped;
	}

	/** Responsibilities: _contract alias chain_. **/
	private append_alias_chain(
		names: ObjectLiteralTypeNameLookupContract,
		aliases_by_target: ReadonlyMap<string, readonly ts.TypeAliasDeclaration[]>,
	): void {
		const contract_sources = [
			...this._project_contract_names,
			...this._project_interface_names,
			...this._project_class_names,
		];
		const seeds = contract_sources.filter((name) => !this._local_type_aliases.has(name));
		const chain = new ObjectLiteralTypeAliasChain(names, aliases_by_target, this._typescript_adapters);
		chain.append(seeds);
	}

	/** Responsibilities: _callable type resolution_. **/
	private callable_parent_match(
		parent: ts.Node,
		request: ObjectReturnTypeCheckRequest,
	): ObjectCallableOutputMatchState {
		return this._typescript_adapters.callable_declaration.function_like(parent).visit<ObjectCallableOutputMatchState>(
			(callable) => {
				if (callable.type === undefined) {
					return { is_callable: true, matches: false };
				}
				const checker = new ObjectLiteralTypeReferenceChecker(request.contract_names, this._typescript_adapters);
				return { is_callable: true, matches: checker.contains(callable.type) };
			},
			() => ({ is_callable: false, matches: false }),
		);
	}

	/** Responsibilities: _callable type matching_. **/
	private callable_type_matches(request: ObjectReturnTypeCheckRequest): boolean {
		let parent = request.node.parent;
		while (parent !== undefined) {
			if (this._function_parent_kinds.has(parent.kind)) {
				const match_state = this.callable_parent_match(parent, request);
				if (match_state.is_callable) {
					return match_state.matches;
				}
			}
			parent = parent.parent;
		}
		return false;
	}

	/** Responsibilities: _aggregation diagnostic inline object_. **/
	private append_return_violation(
		violations: ViolationContract[],
		file: string,
		source_file: ts.SourceFile,
		node: ts.ReturnStatement,
		contract_names: TypeScriptTypeNameLookupContract,
	): void {
		if (!this.object_return(node, contract_names)) {
			return;
		}
		const line = source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line + 1;
		violations.push(this._rule.violation(file, line));
	}

	/** Responsibilities: _initialization source context contract_. **/
	public constructor(options: ObjectLiteralReturnsOptions) {
		this._rule = new DiagnosticRule("typescript-object-literal-return");
		this._expression_names = options.expression_names;
		this._ast_adapters = options.ast_adapters;
		this._expression_adapters = options.ast_adapters.expressions;
		this._typescript_adapters = options.ast_adapters.typescript;
		this._fake_object = options.fake_object;
		this._object_aliases = new ObjectLiteralAliases(
			this._fake_object,
			options.expression_names,
			options.declaration_index,
			options.expression_adapters,
			options.ast_adapters,
		);
		this._callable_aliases = new ObjectCallableAliases(
			this._fake_object,
			options.expression_names,
			options.ast_adapters,
		);
		this._function_parent_kinds = new Set([
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.ArrowFunction,
		]);
		this._project_contract_names = options.project_contract_names;
		this._project_interface_names = options.project_interface_names;
		this._project_class_names = options.project_class_names;
		this._local_type_aliases = options.local_type_aliases;
	}

	/** Responsibilities: _resolution contract type aliases_. **/
	public contract_names_for(aliases: readonly ts.TypeAliasDeclaration[]): TypeScriptTypeNameLookupContract {
		const names = new ObjectLiteralTypeNameLookupSet(
			this._project_contract_names,
			this._project_interface_names,
			this._project_class_names,
			this._local_type_aliases,
		);
		if (aliases.length === 0) {
			return names;
		}
		const aliases_by_target = this.aliases_by_target(aliases);
		this.append_alias_chain(names, aliases_by_target);
		return names;
	}

	/** Responsibilities: _aggregation object-literal output violations_. **/
	public append_violations(
		violations: ViolationContract[],
		file: string,
		source_file: ts.SourceFile,
		index: TypeScriptAstNodeCollection,
	): void {
		const contract_names = this.contract_names_for(index.type_aliases);
		for (const node of index.return_statements) {
			this.append_return_violation(violations, file, source_file, node, contract_names);
		}
	}

	/** Responsibilities: _reporting output statement contains_. **/
	public object_return(node: ts.ReturnStatement, contract_names: TypeScriptTypeNameLookupContract): boolean {
		const output = new ObjectCallableExpression({
			expression_names: this._expression_names,
			fake_object: this._fake_object,
			object_aliases: this._object_aliases,
			callable_aliases: this._callable_aliases,
			return_statement: node,
			ast_adapters: this._ast_adapters,
		});
		if (!output.matches_return()) {
			return false;
		}
		return this.callable_type_matches({ node, contract_names });
	}
}
