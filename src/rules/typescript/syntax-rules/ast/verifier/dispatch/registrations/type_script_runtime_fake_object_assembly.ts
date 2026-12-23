import { ExternalImportedTypes } from "src/linting/test-support/external_imported_types";
import { FakeObject } from "src/linting/test-support/fake_object";
import { ModuleLevelObject } from "src/linting/test-support/module_level_object";
import { TypeScriptCallableAliases } from "src/linting/test-support/type_script_callable_aliases";
import { TypeScriptObjectCallableAliases } from "src/linting/test-support/type_script_object_callable_aliases";
import type { FakeObjectAstAdapters, ModuleLevelObjectContract } from "src/linting/test-support/types";
import { TypeScriptStaticKeyAliases } from "src/parser/type_script_static_key_aliases";
import type { TypeScriptRuntimeFakeObjectAssemblyOptions } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { TypeScriptCallableTypeProperties } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_callable_type_properties";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type {
	ExternalImportedTypesContract,
	FakeObjectContract,
	StaticExpressionValuesContract,
} from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptCallableTypePropertiesContract,
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
	TypeScriptObjectCallableAliasesContract,
	TypeScriptStaticKeyAliasesContract,
} from "src/typescript_runtime_protocols";

/** Responsibilities: _runtime fake object composition_, _callable alias assembly_. **/
export class TypeScriptRuntimeFakeObjectAssembly {
	private readonly _aliases: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _values: StaticExpressionValuesContract;

	/** Responsibilities: _external contract type classifier_. **/
	private external_imported_types(): ExternalImportedTypesContract {
		return new ExternalImportedTypes({
			expressions: {
				shape: this._ast_adapters.expressions.shape,
				literals: this._ast_adapters.expressions.literals,
			},
			module_bindings: this._ast_adapters.module_analysis.module_bindings,
			type_nodes: this._ast_adapters.module_analysis.type_nodes,
		});
	}

	/** Responsibilities: _module contract object classifier_. **/
	private module_contract_object(): ModuleLevelObjectContract {
		return new ModuleLevelObject({
			declarations: { members: this._ast_adapters.declarations.members },
			expressions: { shape: this._ast_adapters.expressions.shape },
			module_bindings: this._ast_adapters.module_analysis.module_bindings,
			type_nodes: this._ast_adapters.module_analysis.type_nodes,
		});
	}

	/** Responsibilities: _fake object adapter boundary_. **/
	private fake_object_adapters(): FakeObjectAstAdapters {
		return {
			compiler_semantics: this._ast_adapters.compiler.compiler_semantics,
			traversal: this._ast_adapters.compiler.traversal,
			control_statements: this._ast_adapters.statements.control,
			declarations: {
				callables: this._ast_adapters.declarations.callables,
				members: this._ast_adapters.declarations.members,
				named: this._ast_adapters.declarations.named,
			},
			expressions: { shape: this._ast_adapters.expressions.shape },
			expression_wrappers: this._ast_adapters.expressions.wrappers,
		};
	}

	/** Responsibilities: _runtime fake object dependencies_. **/
	public constructor(options: TypeScriptRuntimeFakeObjectAssemblyOptions) {
		this._aliases = options.aliases;
		this._ast_adapters = options.ast_adapters;
		this._expression_names = options.expression_names;
		this._expression_aliases = options.expression_aliases;
		this._values = options.values;
	}

	/** Responsibilities: _static key aliases_. **/
	public key_aliases(): TypeScriptStaticKeyAliasesContract {
		return new TypeScriptStaticKeyAliases({
			declaration_index: this._aliases,
			expression_names: this._expression_names,
			expression_aliases: this._expression_aliases,
			static_expression_values: this._values,
			object_literals: this._ast_adapters.compiler.factories,
			expression_adapters: this._ast_adapters.expressions,
		});
	}

	/** Responsibilities: _object callable aliases_. **/
	public object_aliases(
		type_properties: TypeScriptCallableTypePropertiesContract,
	): TypeScriptObjectCallableAliasesContract {
		return new TypeScriptObjectCallableAliases(type_properties, this._expression_aliases, {
			declarations: this._ast_adapters.declarations,
			expressions: this._ast_adapters.expressions,
			type_nodes: this._ast_adapters.module_analysis.type_nodes,
		});
	}

	/** Responsibilities: _fake object composition_. **/
	public fake_object(): FakeObjectContract {
		const callable_aliases = new TypeScriptCallableAliases(this._expression_aliases, {
			declarations: this._ast_adapters.declarations,
			expressions: this._ast_adapters.expressions,
		});
		const key_aliases = this.key_aliases();
		const type_properties = new TypeScriptCallableTypeProperties(
			this._expression_names,
			key_aliases,
			this._ast_adapters.typescript,
		);
		const object_aliases = this.object_aliases(type_properties);
		return new FakeObject({
			external_contract_types: this.external_imported_types(),
			callable_aliases,
			expression_aliases: this._expression_aliases,
			object_aliases,
			module_contract_object: this.module_contract_object(),
			ast_adapters: this.fake_object_adapters(),
		});
	}
}
