import type ts from "typescript";

/** Responsibilities: _configuration text visitor contract_. **/
export interface TypeScriptConfigTextReadVisitorContract<Result> {
	found(text: string): Result;
	missing(): Result;
}

/** Responsibilities: _configuration source text capture_. **/
export type CallableConfigurationTextCapture = (text: string) => void;

/** Responsibilities: _configuration text result contract_. **/
export interface TypeScriptConfigTextReadResultContract {
	visit<Result>(visitor: TypeScriptConfigTextReadVisitorContract<Result>): Result;
}

/** Responsibilities: _configuration file reading_. **/
export type CallableTypeScriptConfigFileReader = (file_name: string) => TypeScriptConfigTextReadResultContract;

/** Responsibilities: _configuration syntax visitor contract_. **/
export interface TypeScriptConfigReadVisitorContract<Result> {
	parsed(source_file: ts.TsConfigSourceFile): Result;
	failed(error: ts.Diagnostic): Result;
}

/** Responsibilities: _TypeScript JSON configuration_. **/
export interface TypeScriptModuleJsonConfigurationAdapterProtocol {
	json_source_file(file_name: string, source_text: string): ts.JsonSourceFile;
	config_result<Result>(
		file_name: string,
		read_file: CallableTypeScriptConfigFileReader,
		visitor: TypeScriptConfigReadVisitorContract<Result>,
	): Result;
	parsed_command_line(
		config_file: ts.TsConfigSourceFile,
		host: ts.ParseConfigHost,
		base_path: string,
	): ts.ParsedCommandLine;
}
