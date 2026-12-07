import { getProject } from "./projects";

const PROJECT_REFERENCE_REGEX = /\{\{project:([^}]+)\}\}/g;

/** Replaces each `{{project:id}}` with a link to that project's page, or a
 *  visible placeholder when the id names no project. */
export function replaceProjectReferencesWithHTML(description: string): string {
	const references = [...description.matchAll(PROJECT_REFERENCE_REGEX)]
		.map((match) => {
			const projectId = match[1];
			if (!projectId || match.index === undefined) return null;
			return {
				projectId,
				startIndex: match.index,
				endIndex: match.index + match[0].length,
			};
		})
		.filter((reference) => reference !== null)
		.sort((a, b) => b.startIndex - a.startIndex);

	let result = description;

	for (const reference of references) {
		const project = getProject(reference.projectId);
		let replacement: string;
		if (project) {
			replacement = `<a href="/projects/${reference.projectId}" class="project-link">${project.title}</a>`;
		} else {
			console.warn(
				`Project not found: ${reference.projectId}. Displaying as plain text.`,
			);
			replacement = `<span class="project-missing" title="Project data not available">${reference.projectId}</span>`;
		}
		result =
			result.substring(0, reference.startIndex) +
			replacement +
			result.substring(reference.endIndex);
	}

	return result;
}
