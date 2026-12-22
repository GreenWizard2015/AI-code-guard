import { describe, expect, test } from "@jest/globals";
import type { AstClassNode } from "src/types";
import type { ViolationContract } from "src/reporting_protocols";
import { DeclarationNames } from "src/rules/declaration_names";

describe("contract naming rule", () => {
	test("requires a domain Contract suffix without protocol words", () => {
		const type_contract_node: AstClassNode = {
			identity: { name: "UserRepositoryContract", start: 0, end: 1, lines: 1, sloc: 1 },
			structure: { methods: [], interfaces: [], base_class_names: [], dependencies: [] },
			classification: { extends_external_class: false, is_data_class: false, type_contract: true, protocol: false },
			field_analysis: { callback_fields: 0, inline_callback_fields: 0, fields: [], untyped_fields: [] },
		};
		const typescript_contracts: AstClassNode[] = [
			type_contract_node,
			{
				...type_contract_node,
				identity: { ...type_contract_node.identity, name: "UserProtocolContract", start: 1, end: 2 },
			},
			{
				...type_contract_node,
				identity: { ...type_contract_node.identity, name: "UserInterfaceContract", start: 2, end: 3 },
			},
			{
				...type_contract_node,
				identity: { ...type_contract_node.identity, name: "UserProtoContract", start: 3, end: 4 },
			},
			{
				...type_contract_node,
				identity: { ...type_contract_node.identity, name: "UserProtContract", start: 4, end: 5 },
			},
			{
				...type_contract_node,
				identity: { ...type_contract_node.identity, name: "ContractNameAliasLookupContract", start: 5, end: 6 },
			},
			{
				...type_contract_node,
				identity: { ...type_contract_node.identity, name: "ConcreteContract", start: 6, end: 7 },
				classification: { ...type_contract_node.classification, type_contract: false },
			},
			{
				...type_contract_node,
				identity: { ...type_contract_node.identity, name: "Repository", start: 7, end: 8 },
			},
		];
		const violations: ViolationContract[] = [];
		const contract_names = new DeclarationNames("source.ts", typescript_contracts, [
			{ name: "ResultContract", line: 6 },
			{ name: "ResultInterface", line: 7 },
		]);
		contract_names.append(violations);

		const violation_lines = violations.map((violation) => violation.line());
		expect({
			count: violation_lines.length,
			protocol_word: violation_lines.filter((line) => line === 2).length,
			proto_word: violation_lines.filter((line) => line === 3).length,
			prot_word: violation_lines.filter((line) => line === 4).length,
			interface_word: violation_lines.filter((line) => line === 5).length,
			alias_name: violation_lines.filter((line) => line === 6).length,
			concrete_contract: violation_lines.filter((line) => line === 7).length,
			non_contract_name: violation_lines.filter((line) => line === 8).length,
		}).toEqual({
			count: 9,
			protocol_word: 1,
			proto_word: 1,
			prot_word: 1,
			interface_word: 1,
			alias_name: 1,
			concrete_contract: 2,
			non_contract_name: 2,
		});
	});

	test("accepts a domain contract name", () => {
		const type_contract_node: AstClassNode = {
			identity: { name: "UserRepositoryContract", start: 0, end: 1, lines: 1, sloc: 1 },
			structure: { methods: [], interfaces: [], base_class_names: [], dependencies: [] },
			classification: { extends_external_class: false, is_data_class: false, type_contract: true, protocol: false },
			field_analysis: { callback_fields: 0, inline_callback_fields: 0, fields: [], untyped_fields: [] },
		};
		const violations: ViolationContract[] = [];
		const contract_names = new DeclarationNames("source.ts", [type_contract_node]);
		contract_names.append(violations);
		expect(violations).toEqual([]);
	});

	test("accepts the required AdapterProtocol suffix on interfaces", () => {
		const protocol_node: AstClassNode = {
			identity: { name: "TypeScriptAstMemberDeclarationAdapterProtocol", start: 0, end: 1, lines: 1, sloc: 1 },
			structure: { methods: [], interfaces: [], base_class_names: [], dependencies: [] },
			classification: { extends_external_class: false, is_data_class: false, type_contract: true, protocol: false },
			field_analysis: { callback_fields: 0, inline_callback_fields: 0, fields: [], untyped_fields: [] },
		};
		const ordinary_class: AstClassNode = {
			...protocol_node,
			identity: { ...protocol_node.identity, name: "ConcreteAdapterProtocol", start: 2, end: 3 },
			classification: { ...protocol_node.classification, type_contract: false },
		};
		const violations: ViolationContract[] = [];
		const declaration_names = new DeclarationNames("source.ts", [protocol_node, ordinary_class]);
		declaration_names.append(violations);
		expect(violations.map((violation) => `${violation.file()}:${violation.line()}`)).toEqual(["source.ts:3"]);
	});

	test("accepts AdapterProtocol on Python Protocol declarations only", () => {
		const adapter_protocol: AstClassNode = {
			identity: { name: "PythonAstSourceAdapterProtocol", start: 0, end: 1, lines: 1, sloc: 1 },
			structure: { methods: [], interfaces: [], base_class_names: [], dependencies: [] },
			classification: { extends_external_class: false, is_data_class: false, type_contract: false, protocol: true },
			field_analysis: { callback_fields: 0, inline_callback_fields: 0, fields: [], untyped_fields: [] },
		};
		const concrete_class: AstClassNode = {
			...adapter_protocol,
			identity: { ...adapter_protocol.identity, name: "ConcreteAdapterProtocol", start: 2, end: 3 },
			classification: { ...adapter_protocol.classification, protocol: false },
		};
		const violations: ViolationContract[] = [];
		const declaration_names = new DeclarationNames("source.py", [adapter_protocol, concrete_class]);
		declaration_names.append(violations);
		expect(violations.map((violation) => `${violation.file()}:${violation.line()}`)).toEqual(["source.py:3"]);
	});

	test("rejects protocol words in Python Protocol names", () => {
		const protocol_node: AstClassNode = {
			identity: { name: "UserRepositoryContract", start: 0, end: 1, lines: 1, sloc: 1 },
			structure: { methods: [], interfaces: [], base_class_names: [], dependencies: [] },
			classification: { extends_external_class: false, is_data_class: false, type_contract: false, protocol: true },
			field_analysis: { callback_fields: 0, inline_callback_fields: 0, fields: [], untyped_fields: [] },
		};
		const python_protocols: AstClassNode[] = [
			{
				...protocol_node,
				identity: { ...protocol_node.identity, name: "UserProtocolContract", start: 0, end: 1 },
			},
			{
				...protocol_node,
				identity: { ...protocol_node.identity, name: "UserProtContract", start: 1, end: 2 },
			},
			{
				...protocol_node,
				identity: { ...protocol_node.identity, name: "UserRepositoryContract", start: 2, end: 3 },
			},
			{
				...protocol_node,
				identity: { ...protocol_node.identity, name: "UserContractRepository", start: 3, end: 4 },
			},
			{
				...protocol_node,
				identity: { ...protocol_node.identity, name: "ConcreteContract", start: 4, end: 5 },
				classification: { ...protocol_node.classification, protocol: false },
			},
			{
				...protocol_node,
				identity: { ...protocol_node.identity, name: "Reader", start: 5, end: 6 },
			},
		];
		const violations: ViolationContract[] = [];
		const contract_names = new DeclarationNames("source.py", python_protocols, [{ name: "ResponseContract", line: 6 }]);
		contract_names.append(violations);
		const violation_lines = violations.map((violation) => violation.line());
		expect({
			count: violation_lines.length,
			protocol_word: violation_lines.filter((line) => line === 1).length,
			prot_word: violation_lines.filter((line) => line === 2).length,
			repository_contract: violation_lines.filter((line) => line === 4).length,
			contract_repository: violation_lines.filter((line) => line === 5).length,
			concrete_contract: violation_lines.filter((line) => line === 6).length,
			reader: violation_lines.filter((line) => line === 7).length,
		}).toEqual({
			count: 6,
			protocol_word: 1,
			prot_word: 1,
			repository_contract: 1,
			contract_repository: 1,
			concrete_contract: 1,
			reader: 1,
		});
	});
});
