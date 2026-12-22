import type { RuleContextContract } from "src/linting/types";
import type { DiagnosticRuleContract } from "src/model/protocols";
import type {
	TypeScriptStateNodeVisitorContract,
	TypeScriptStateRuleAdapters,
} from "src/rules/typescript/syntax-rules/ast/verifier/class-state/types";
import ts from "typescript";

/** Responsibilities: _state member classification_, _state member rule selection_. **/
export class TypeScriptStateMemberSelector {
	private readonly _adapters: TypeScriptStateRuleAdapters;
	private readonly _getter_rule: DiagnosticRuleContract;
	private readonly _setter_rule: DiagnosticRuleContract;
	private readonly _public_state_rule: DiagnosticRuleContract;

	/** Responsibilities: _collection type classification_. **/
	private collection_type(type: ts.TypeNode): boolean {
		if (this._adapters.type_nodes.is_array_type(type)) {
			return true;
		}
		return this._adapters.syntax.type_reference_node(type).visit(
			(reference) => {
				const type_name = reference.typeName.getText(reference.getSourceFile());
				return ["Array", "Map", "Set", "Record"].includes(type_name);
			},
			() => false,
		);
	}

	/** Responsibilities: _public parameter property classification_. **/
	private public_parameter(node: ts.ParameterDeclaration): boolean {
		const modifiers = this._adapters.modifiers.modifiers(node);
		let exposed = false;
		let hidden = false;
		if (modifiers !== undefined) {
			exposed = modifiers.some(
				(item) => item.kind === ts.SyntaxKind.PublicKeyword || item.kind === ts.SyntaxKind.ReadonlyKeyword,
			);
			hidden = modifiers.some(
				(item) => item.kind === ts.SyntaxKind.PrivateKeyword || item.kind === ts.SyntaxKind.ProtectedKeyword,
			);
		}
		return Boolean(exposed && !hidden);
	}

	/** Responsibilities: _readonly member modifier classification_. **/
	private excluded_collection_modifier(modifier: ts.ModifierLike): boolean {
		if (modifier.kind === ts.SyntaxKind.PrivateKeyword || modifier.kind === ts.SyntaxKind.ProtectedKeyword) {
			return true;
		}
		return modifier.kind === ts.SyntaxKind.ReadonlyKeyword;
	}

	/** Responsibilities: _contract property visibility_. **/
	private contract_property_visible(member: ts.PropertyDeclaration): boolean {
		if (member.name.kind === ts.SyntaxKind.PrivateIdentifier) {
			return false;
		}
		for (const modifier of member.modifiers ?? []) {
			if (modifier.kind === ts.SyntaxKind.PrivateKeyword || modifier.kind === ts.SyntaxKind.ProtectedKeyword) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _public collection field eligibility_. **/
	private public_collection_field(node: ts.PropertyDeclaration): boolean {
		if (node.name.kind === ts.SyntaxKind.PrivateIdentifier) {
			return false;
		}
		for (const modifier of node.modifiers ?? []) {
			if (this.excluded_collection_modifier(modifier)) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _contract member field extraction_. **/
	private contract_member_fields(member: ts.ClassElement): ts.Node[] {
		if (this._adapters.callables.is_constructor_declaration(member)) {
			return member.parameters.filter((parameter) => this.public_parameter(parameter));
		}
		if (!this._adapters.members.is_property_declaration(member) || !this.contract_property_visible(member)) {
			return [];
		}
		return [member];
	}

	/** Responsibilities: _accessor diagnostic selection_. **/
	private accessor_rules(
		accessor_candidate: ts.Node,
		is_test_file: boolean,
	): readonly DiagnosticRuleContract[] {
		if (this._adapters.callables.is_set_accessor(accessor_candidate)) {
			return [this._setter_rule];
		}
		if (this._adapters.callables.is_get_accessor(accessor_candidate)) {
			if (this._adapters.named.is_interface_declaration(accessor_candidate.parent) && !is_test_file) {
				return [];
			}
			return [this._getter_rule];
		}
		return [];
	}

	/** Responsibilities: _collection field diagnostic selection_. **/
	private collection_rules(
		collection_candidate: ts.Node,
		is_test_source: boolean,
	): readonly DiagnosticRuleContract[] {
		if (is_test_source || !this._adapters.members.is_property_declaration(collection_candidate)) {
			return [];
		}
		if (!this.public_collection_field(collection_candidate)) {
			return [];
		}
		if (collection_candidate.type === undefined || !this.collection_type(collection_candidate.type)) {
			return [];
		}
		return [this._public_state_rule];
	}

	/** Responsibilities: _state member selector setup_. **/
	public constructor(
		adapters: TypeScriptStateRuleAdapters,
		getter_rule: DiagnosticRuleContract,
		setter_rule: DiagnosticRuleContract,
		public_state_rule: DiagnosticRuleContract,
	) {
		this._adapters = adapters;
		this._getter_rule = getter_rule;
		this._setter_rule = setter_rule;
		this._public_state_rule = public_state_rule;
	}

	/** Responsibilities: _implemented contract field selection_. **/
	public implemented_class_fields(candidate: ts.Node): ts.Node[] {
		if (!this._adapters.callables.is_class_declaration(candidate)) {
			return [];
		}
		const clauses = candidate.heritageClauses;
		if (clauses === undefined || !clauses.some((clause) => clause.token === ts.SyntaxKind.ImplementsKeyword)) {
			return [];
		}
		return candidate.members.flatMap((member) => this.contract_member_fields(member));
	}

	/** Responsibilities: _contract getter collection_. **/
	public contract_getters(candidate: ts.Node): ts.Node[] {
		if (!this._adapters.named.is_interface_declaration(candidate)) {
			return [];
		}
		return candidate.members.filter((member) => this._adapters.callables.is_get_accessor(member));
	}

	/** Responsibilities: _member diagnostic selection_. **/
	public member_rules(member_candidate: ts.Node, test_file: boolean): readonly DiagnosticRuleContract[] {
		const accessor_rules = this.accessor_rules(member_candidate, test_file);
		if (accessor_rules.length > 0) {
			return accessor_rules;
		}
		return this.collection_rules(member_candidate, test_file);
	}

	/** Responsibilities: _state node classification_. **/
	public visit(node: ts.Node, context: RuleContextContract, visitor: TypeScriptStateNodeVisitorContract): void {
		if (this._adapters.callables.is_class_declaration(node)) {
			visitor.class_declaration(node, context);
			return;
		}
		if (this._adapters.named.is_interface_declaration(node)) {
			visitor.interface_declaration(node, context);
			return;
		}
		visitor.member(node, context);
	}
}
