import { TypeScriptJsonConfigurationTextVisitor } from "src/parser/type_script_ast/compiler_operations/module_adapters/type_script_json_configuration_text_visitor";
import type {
	CallableConfigurationTextCapture,
	CallableTypeScriptConfigFileReader,
	TypeScriptConfigReadVisitorContract,
	TypeScriptModuleJsonConfigurationAdapterProtocol,
} from "src/type_script_config_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _JSON configuration loading_, _JSON source construction_, _command-line interpretation_. **/
export class TypeScriptModuleJsonConfigurationAdapter implements TypeScriptModuleJsonConfigurationAdapterProtocol {
	/** Responsibilities: _JSON config file reading_. **/
	private read_config_file(
		file_name: string,
		read_file: CallableTypeScriptConfigFileReader,
		capture_source_text: CallableConfigurationTextCapture,
	): ReturnType<typeof ts.readConfigFile> {
		return ts.readConfigFile(file_name, (path) => {
			const text_result = read_file(path).visit(
				new TypeScriptJsonConfigurationTextVisitor(file_name, path, capture_source_text),
			);
			if (text_result.text_present()) {
				return text_result.text();
			}
			return undefined;
		});
	}

	/** Responsibilities: _JSON source parsing_. **/
	public json_source_file(source_path: string, source_text: string): ts.JsonSourceFile {
		return ts.parseJsonText(source_path, source_text);
	}

	/** Responsibilities: _compiler configuration interpretation_. **/
	public parsed_command_line(
		config_file: ts.TsConfigSourceFile,
		host: ts.ParseConfigHost,
		base_path: string,
	): ts.ParsedCommandLine {
		return ts.parseJsonSourceFileConfigFileContent(config_file, host, base_path);
	}

	/** Responsibilities: _compiler configuration loading_. **/
	public config_result<Result>(
		file_name: string,
		read_file: CallableTypeScriptConfigFileReader,
		visitor: TypeScriptConfigReadVisitorContract<Result>,
	): Result {
		let source_text_found = false;
		let source_text = "";
		const read_result = this.read_config_file(file_name, read_file, (text) => {
			source_text_found = true;
			source_text = text;
		});
		let json_text: string;
		if (source_text_found) {
			json_text = source_text;
		} else {
			json_text = "{}";
		}
		const source_file = this.json_source_file(file_name, json_text);
		if (read_result.error !== undefined) {
			return visitor.failed(read_result.error);
		}
		return visitor.parsed(source_file);
	}
}
