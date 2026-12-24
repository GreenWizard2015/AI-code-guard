import type {
	AdapterDependencyFieldCountPolicyContract,
	AdapterNameCache,
	AdapterNameSet,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _adapter field policy_, _protocol declaration cache_. **/
export class AdapterDependencyFieldCountPolicy implements AdapterDependencyFieldCountPolicyContract {
	private readonly _protocol_names: AdapterNameCache;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _adapter protocol declaration names_. **/
	private collect_protocol_names(source_file: ts.SourceFile): Set<string> {
		const names = new Set<string>();
		for (const statement of source_file.statements) {
			this.add_interface(statement, names);
			this.add_import(statement, names);
		}
		return names;
	}

	/** Responsibilities: _adapter interface protocol names_. **/
	private add_interface(statement: ts.Statement, names: Set<string>): void {
		this._typescript.declaration_structure.interface_declaration(statement).visit(
			(declaration) => {
				if (/AdapterProtocol$/u.test(declaration.name.text)) {
					names.add(declaration.name.text);
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _adapter import protocol names_. **/
	private add_import(statement: ts.Statement, names: Set<string>): void {
		this._typescript.module_import.import_declaration(statement).visit(
			(declaration) => {
				const import_clause = declaration.importClause;
				if (import_clause === undefined || import_clause.namedBindings === undefined) {
					return;
				}
				this._typescript.module_import.named_imports(import_clause.namedBindings).visit(
					(bindings) => {
						for (const element of bindings.elements) {
							if (/AdapterProtocol$/u.test(element.name.text)) {
								names.add(element.name.text);
							}
						}
					},
					() => undefined,
				);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _adapter dependency alias eligibility_. **/
	private dependency_members(node: ts.Node): readonly ts.PropertySignature[] {
		return this._typescript.module_analysis.type_alias_declaration(node).visit(
			(declaration) => {
				if (!/AdapterDependencies$/u.test(declaration.name.text)) {
					return [];
				}
				return this._typescript.type_syntax.type_literal_node(declaration.type).visit(
					(type_literal) => {
						const members: ts.PropertySignature[] = [];
						for (const member of type_literal.members) {
							this._typescript.member_declaration.property_signature(member).visit(
								(property) => members.push(property),
								() => undefined,
							);
						}
						return members;
					},
					() => [],
				);
			},
			() => [],
		);
	}

	/** Responsibilities: _adapter protocol reference validation_. **/
	private member_uses_protocol(member: ts.PropertySignature, declared_names: AdapterNameSet): boolean {
		const type = member.type;
		if (type === undefined) {
			return false;
		}
		return this._typescript.type_syntax.type_reference_node(type).visit(
			(reference) =>
				this._typescript.syntax.identifier(reference.typeName).visit(
					(identifier) => /AdapterProtocol$/u.test(identifier.text) && declared_names.has(identifier.text),
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _adapter policy cache initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._protocol_names = new WeakMap<ts.SourceFile, AdapterNameSet>();
		this._typescript = typescript;
	}

	/** Responsibilities: _source protocol declaration names_. **/
	public protocol_names(source_file: ts.SourceFile): AdapterNameSet {
		const cached_names = this._protocol_names.get(source_file);
		if (cached_names !== undefined) {
			return cached_names;
		}
		const names = this.collect_protocol_names(source_file);
		this._protocol_names.set(source_file, names);
		return names;
	}

	/** Responsibilities: _adapter dependency field exemption_. **/
	public exempt(node: ts.Node): boolean {
		const members = this.dependency_members(node);
		if (members.length <= 10) {
			return false;
		}
		const declared_names = this.protocol_names(node.getSourceFile());
		for (const member of members) {
			if (!this.member_uses_protocol(member, declared_names)) {
				return false;
			}
		}
		return true;
	}
}
