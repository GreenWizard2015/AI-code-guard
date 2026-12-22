import type { RuleContextContract } from "src/linting/types";
import { TypeScriptCollaboratorImports } from "src/rules/typescript/syntax-rules/types/collaborators/type_script_collaborator_imports";
import type {
	TypeScriptCollaboratorTypeIndexContract,
	TypeScriptImportedImplementationIndex,
	TypeScriptNameMap,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleSymbolReference } from "src/type_script_module_protocols";
import { SyntaxKind } from "typescript";
import type ts from "typescript";

/** Responsibilities: _imported class resolution_, _contract membership indexing_. **/
export class TypeScriptCollaboratorTypeIndex implements TypeScriptCollaboratorTypeIndexContract {
	private readonly _implementations: TypeScriptImportedImplementationIndex;
	private readonly _context: RuleContextContract;
	private readonly _imports: TypeScriptCollaboratorImports;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _named: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _local class declaration lookup_. **/
	private declaration(class_source: ts.SourceFile, class_name: string): ts.Node {
		for (const statement of class_source.statements) {
			if (this._callables.is_class_declaration(statement)) {
				const name = statement.name;
				if (name !== undefined && name.text === class_name) {
					return statement;
				}
			}
		}
		return class_source;
	}

	/** Responsibilities: _interface method membership_. **/
	private contract_members(contract_source: ts.SourceFile, contract_name: string): Set<string> {
		const declaration = contract_source.statements.find(
			(item) => this._named.is_interface_declaration(item) && item.name.text === contract_name,
		);
		if (declaration === undefined || !this._named.is_interface_declaration(declaration)) {
			return new Set();
		}
		return new Set(
			declaration.members
				.filter((member) => this._members.is_method_signature(member))
				.map((member) => member.name.getText(contract_source)),
		);
	}

	/** Responsibilities: _interface member association_. **/
	private append_contract_members(
		contract: TypeScriptModuleSymbolReference,
		contract_source: ts.SourceFile,
		implemented: ReadonlySet<string>,
		contracts: TypeScriptNameMap,
	): void {
		const members = this.contract_members(contract_source, contract.name);
		if (members.size === 0) {
			return;
		}
		const member_list = [...members];
		const implemented_all = member_list.every((member) => implemented.has(member));
		if (implemented_all) {
			contracts.set(`${contract.file}\u0000${contract.name}`, members);
		}
	}

	/** Responsibilities: _single imported interface association_. **/
	private append_contract(
		heritage: ts.ExpressionWithTypeArguments,
		implemented: ReadonlySet<string>,
		contracts: TypeScriptNameMap,
	): void {
		if (!this._expressions.is_identifier(heritage.expression)) {
			return;
		}
		const contract = this._imports.symbol(heritage.expression.text);
		if (contract.file.length === 0) {
			return;
		}
		const source_resolver = this._context.state().analysis.source_resolver;
		if (!source_resolver.contains_source_file(contract.file)) {
			return;
		}
		this.append_contract_members(contract, source_resolver.source_file(contract.file), implemented, contracts);
	}

	/** Responsibilities: _implemented class method names_. **/
	private implemented_methods(implementation: ts.ClassDeclaration, source_file: ts.SourceFile): ReadonlySet<string> {
		const names = new Set<string>();
		for (const member of implementation.members) {
			if (this._callables.is_method_declaration(member)) {
				names.add(member.name.getText(source_file));
			}
		}
		return names;
	}

	/** Responsibilities: _class interface associations_. **/
	private append_class_contracts(
		implementation: ts.ClassDeclaration,
		implementation_file: ts.SourceFile,
	): TypeScriptNameMap {
		const contracts: TypeScriptNameMap = new Map();
		const clauses = implementation.heritageClauses;
		if (clauses === undefined) {
			return contracts;
		}
		const implemented = this.implemented_methods(implementation, implementation_file);
		for (const clause of clauses) {
			if (clause.token !== SyntaxKind.ImplementsKeyword) {
				continue;
			}
			for (const heritage of clause.types) {
				this.append_contract(heritage, implemented, contracts);
			}
		}
		return contracts;
	}

	/** Responsibilities: _class contract registration_. **/
	private append_resolved_class(local_class_alias: string, resolved: TypeScriptModuleSymbolReference): void {
		const source_resolver = this._context.state().analysis.source_resolver;
		if (!source_resolver.contains_source_file(resolved.file)) {
			return;
		}
		const imported_file = source_resolver.source_file(resolved.file);
		const class_declaration = this.declaration(imported_file, resolved.name);
		if (!this._callables.is_class_declaration(class_declaration)) {
			return;
		}
		const contracts = this.append_class_contracts(class_declaration, imported_file);
		if (contracts.size > 0) {
			this._implementations.set(local_class_alias, contracts);
		}
	}

	/** Responsibilities: _collaborator contract index initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		context: RuleContextContract,
		adapters: TypeScriptAstAdapterDependencies,
	) {
		this._implementations = new Map();
		this._context = context;
		this._callables = adapters.declarations.callables;
		this._named = adapters.declarations.named;
		this._members = adapters.declarations.members;
		this._expressions = adapters.expressions.shape;
		this._imports = new TypeScriptCollaboratorImports(
			source_file,
			context,
			adapters.module_analysis.module_bindings,
			adapters.expressions.literals,
		);
	}

	/** Responsibilities: _imported contract index preparation_. **/
	public prepare(): void {
		this._implementations.clear();
		this._imports.prepare();
		for (const [local_name, symbol] of this._imports.named_symbols()) {
			this.append_resolved_class(local_name, symbol);
		}
	}

	/** Responsibilities: _class contract lookup_. **/
	public for_class(class_name: string): TypeScriptNameMap {
		const contracts = this._implementations.get(class_name);
		if (contracts !== undefined) {
			return contracts;
		}
		return new Map();
	}
}
