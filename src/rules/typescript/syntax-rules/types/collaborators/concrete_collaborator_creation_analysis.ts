import { TypeScriptCollaboratorAliasIndex } from "src/rules/typescript/syntax-rules/types/collaborators/type_script_collaborator_alias_index";
import { TypeScriptCollaboratorImportIndex } from "src/rules/typescript/syntax-rules/types/collaborators/type_script_collaborator_import_index";
import type {
	ConcreteCollaboratorShadowQuery,
	ConcreteCollaboratorUsageQuery,
} from "src/rules/typescript/syntax-rules/types/collaborators/types";
import type { ConcreteCollaboratorCreationAnalysisContract } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptNameMap } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _concrete collaborator method analysis_, _name shadow analysis_. **/
export class ConcreteCollaboratorCreationAnalysis implements ConcreteCollaboratorCreationAnalysisContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _adapters: TypeScriptAstAdapterDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _loops: TypeScriptAstLoopStatementAdapterProtocol;

	/** Responsibilities: _callable boundary classification_. **/
	private is_function_boundary(node: ts.Node): boolean {
		if (this._callables.is_constructor_declaration(node)) {
			return true;
		}
		return this._callables.is_function_like(node);
	}

	/** Responsibilities: _shadowed constructor detection_. **/
	private shadowed(request: ConcreteCollaboratorShadowQuery): boolean {
		for (const parameter of request.owning_method.parameters) {
			if (this.parameter_shadows_name(parameter, request.candidate_class_name)) {
				return true;
			}
		}
		let current = request.creation_expression.parent;
		while (current !== undefined && current !== request.owning_method) {
			if (this._loops.is_block(current)) {
				const shadow = this.block_declares(current, request.candidate_class_name);
				if (shadow) {
					return true;
				}
			}
			current = current.parent;
		}
		return false;
	}

	/** Responsibilities: _parameter name shadow lookup_. **/
	private parameter_shadows_name(parameter: ts.ParameterDeclaration, candidate_name: string): boolean {
		if (!this._expression_shape.is_identifier(parameter.name)) {
			return false;
		}
		return parameter.name.text === candidate_name;
	}

	/** Responsibilities: _block-scoped name lookup_. **/
	private block_declares(scope_block: ts.Block, block_class_name: string): boolean {
		for (const statement of scope_block.statements) {
			const declarations = this.statement_declares(statement, block_class_name);
			if (declarations) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _single statement binding detection_. **/
	private statement_declares(statement: ts.Statement, statement_class_name: string): boolean {
		let found = false;
		const visit = (node: ts.Node): void => {
			if (found || this.is_nested_scope(node, statement)) {
				return;
			}
			if (this.declares_name(node, statement_class_name)) {
				found = true;
				return;
			}
			node.forEachChild(visit);
		};
		visit(statement);
		return found;
	}

	/** Responsibilities: _nested lexical scope classification_. **/
	private is_nested_scope(node: ts.Node, statement: ts.Statement): boolean {
		if (node === statement) {
			return false;
		}
		if (this._loops.is_block(node)) {
			return true;
		}
		if (this._callables.is_function_like(node)) {
			return true;
		}
		return this._callables.is_class_like(node);
	}

	/** Responsibilities: _declaration name match_. **/
	private declares_name(declaration_candidate: ts.Node, declared_class_name: string): boolean {
		if (this._members.is_variable_declaration(declaration_candidate)) {
			if (this._expression_shape.is_identifier(declaration_candidate.name)) {
				return declaration_candidate.name.text === declared_class_name;
			}
		}
		if (this._callables.is_function_declaration(declaration_candidate)) {
			return declaration_candidate.name !== undefined && declaration_candidate.name.text === declared_class_name;
		}
		if (this._callables.is_class_declaration(declaration_candidate)) {
			return declaration_candidate.name !== undefined && declaration_candidate.name.text === declared_class_name;
		}
		return false;
	}

	/** Responsibilities: _contract-backed collaborator usage_. **/
	private uses_contract(request: ConcreteCollaboratorUsageQuery): boolean {
		const contract_imports = new TypeScriptCollaboratorImportIndex(
			this._source_file,
			request.module_resolver,
			this._adapters,
		);
		const alias_index = new TypeScriptCollaboratorAliasIndex(
			request.owning_method,
			request.contracts,
			contract_imports,
			this._adapters,
		);
		alias_index.prepare();
		return alias_index.uses(request.method_creation);
	}

	/** Responsibilities: _collaborator analysis dependencies_. **/
	public constructor(source_file: ts.SourceFile, adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._adapters = adapters;
		this._expression_shape = adapters.expressions.shape;
		this._callables = adapters.declarations.callables;
		this._members = adapters.declarations.members;
		this._loops = adapters.statements.loops;
	}

	/** Responsibilities: _method contract usage_. **/
	public method_uses_contract(
		method_creation: ts.NewExpression,
		owning_method: ts.MethodDeclaration,
		collaborator_class: string,
		contracts: TypeScriptNameMap,
		module_resolver: TypeScriptModuleExportsContract,
	): boolean {
		if (
			this.shadowed({
				creation_expression: method_creation,
				owning_method,
				candidate_class_name: collaborator_class,
			})
		) {
			return false;
		}
		return this.uses_contract({
			method_creation,
			owning_method,
			contracts,
			module_resolver,
		});
	}
	/** Responsibilities: _nearest method ownership_. **/
	public owner(creation_candidate: ts.Node): ts.Node {
		let current = creation_candidate.parent;
		while (current !== undefined) {
			if (this._callables.is_method_declaration(current)) {
				return current;
			}
			if (this.is_function_boundary(current)) {
				return creation_candidate.getSourceFile();
			}
			current = current.parent;
		}
		return creation_candidate.getSourceFile();
	}
}
