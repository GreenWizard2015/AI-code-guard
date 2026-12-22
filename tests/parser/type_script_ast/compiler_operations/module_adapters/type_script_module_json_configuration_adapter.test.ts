import { describe, expect, test } from "@jest/globals";
import { TypeScriptModuleJsonConfigurationAdapter } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_module_json_configuration_adapter";
import type { CallableTypeScriptConfigFileReader } from "src/type_script_config_adapter_protocols";
import { ConfigurationTextReadResultFixture } from "tests/parser/configuration_text_read_result_fixture";

describe("TypeScriptModuleJsonConfigurationAdapter config results", () => {
	test("returns a parsed config result when file text is found", () => {
		const adapter = new TypeScriptModuleJsonConfigurationAdapter();
		/** Responsibilities: _configuration text reading_. **/
		const read_file: CallableTypeScriptConfigFileReader = () => new ConfigurationTextReadResultFixture(true, "{}");
		const outcome = adapter.config_result("tsconfig.json", read_file, {
			parsed: (source_file) => source_file.fileName,
			failed: (error) => String(error.code),
		});
		expect(outcome).toBe("tsconfig.json");
	});

	test("returns a failed config result when file text is missing", () => {
		const adapter = new TypeScriptModuleJsonConfigurationAdapter();
		/** Responsibilities: _configuration text fallback_. **/
		const read_file: CallableTypeScriptConfigFileReader = () => new ConfigurationTextReadResultFixture(false, "");
		const outcome = adapter.config_result("missing.json", read_file, {
			parsed: (source_file) => source_file.fileName,
			failed: (error) => String(error.code),
		});
		expect(outcome).toBe("5083");
	});
});
