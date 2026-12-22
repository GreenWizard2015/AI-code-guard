import {
	AGENT_TASK_PACKAGE_INVALID_JOURNAL_FILE_CONTENTS_MESSAGE,
	AGENT_TASK_PACKAGE_INVALID_JOURNAL_STRUCTURE_MESSAGE,
} from "src/core/support/task/reporting/workspace/task_selection/constants";
import {
	PUBLICATION_JOURNAL_DESTINATION_FIELD,
	PUBLICATION_JOURNAL_HAD_DESTINATION_FIELD,
	PUBLICATION_JOURNAL_TASK_FILES_FIELD,
} from "src/core/support/task/reporting/workspace/task_selection/types";
import type {
	AgentTaskPackagePublicationJournal,
	AgentTaskPackagePublicationJournalDecoderAdapterProtocol,
	PublicationJournalDescriptors,
} from "src/core/support/task/reporting/workspace/task_selection/types";

/** Responsibilities: _journal JSON adaptation_, _journal field validation_. **/
export class AgentTaskPackagePublicationJournalDecoderAdapter implements AgentTaskPackagePublicationJournalDecoderAdapterProtocol {
	private readonly _json_api: JSON;

	/** Responsibilities: _journal task file validation_. **/
	private task_file_contents(task_files_descriptor: PropertyDescriptor): Map<string, string> {
		const task_files: unknown = task_files_descriptor.value;
		if (task_files === null || typeof task_files !== "object" || Array.isArray(task_files)) {
			throw new TypeError(AGENT_TASK_PACKAGE_INVALID_JOURNAL_STRUCTURE_MESSAGE);
		}
		const file_contents = new Map<string, string>();
		for (const [name, text] of Object.entries(task_files)) {
			if (typeof text !== "string") {
				throw new TypeError(AGENT_TASK_PACKAGE_INVALID_JOURNAL_FILE_CONTENTS_MESSAGE);
			}
			file_contents.set(name, text);
		}
		return file_contents;
	}

	/** Responsibilities: _journal field extraction_. **/
	private descriptors(serialized: string): PublicationJournalDescriptors {
		const parsed: unknown = this._json_api.parse(serialized);
		if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
			throw new TypeError(AGENT_TASK_PACKAGE_INVALID_JOURNAL_STRUCTURE_MESSAGE);
		}
		const destination = Object.getOwnPropertyDescriptor(parsed, PUBLICATION_JOURNAL_DESTINATION_FIELD);
		const had_destination = Object.getOwnPropertyDescriptor(parsed, PUBLICATION_JOURNAL_HAD_DESTINATION_FIELD);
		const task_files = Object.getOwnPropertyDescriptor(parsed, PUBLICATION_JOURNAL_TASK_FILES_FIELD);
		if (destination === undefined) { throw new TypeError(AGENT_TASK_PACKAGE_INVALID_JOURNAL_STRUCTURE_MESSAGE); }
		if (had_destination === undefined) { throw new TypeError(AGENT_TASK_PACKAGE_INVALID_JOURNAL_STRUCTURE_MESSAGE); }
		if (task_files === undefined) { throw new TypeError(AGENT_TASK_PACKAGE_INVALID_JOURNAL_STRUCTURE_MESSAGE); }
		return { destination, had_destination, task_files };
	}

	/** Responsibilities: _publication journal value validation_. **/
	private validated_journal(fields: PublicationJournalDescriptors): AgentTaskPackagePublicationJournal {
		const destination: unknown = fields.destination.value;
		const had_destination: unknown = fields.had_destination.value;
		if (typeof destination !== "string" || typeof had_destination !== "boolean") {
			throw new TypeError(AGENT_TASK_PACKAGE_INVALID_JOURNAL_STRUCTURE_MESSAGE);
		}
		return {
			destination,
			had_destination,
			task_files: this.task_file_contents(fields.task_files),
		};
	}

	/** Responsibilities: _journal JSON adapter injection_. **/
	public constructor(json_api: JSON) {
		this._json_api = json_api;
	}

	/** Responsibilities: _publication journal decoding_. **/
	public decode(serialized: string): AgentTaskPackagePublicationJournal {
		return this.validated_journal(this.descriptors(serialized));
	}
}
