export type PythonAstWorkerVmScenarioResult = {
	readonly batch_id: string;
	readonly files: readonly string[];
	readonly worker_shared: boolean;
};
