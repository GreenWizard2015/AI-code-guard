import { PROPERTY_HELPER_KIND } from "src/constants";

/** Responsibilities: _instance declaration category values_. **/
export const TYPESCRIPT_DECLARATION_CATEGORY = {
	BINDING: "binding",
	PROPERTY_HELPER: PROPERTY_HELPER_KIND,
	OTHER: "other",
} as const;
