import { App, Notice, TFile, TFolder } from "obsidian";
import { ArcadiaPublisherSettings } from "./types";
import { HTMLExporter } from "./html-exporter";
import { PDFExporter } from "./pdf-exporter";

/** Markdown notes in a folder, optionally including subfolders, sorted by path. */
export function collectNotes(folder: TFolder, includeSubfolders: boolean): TFile[] {
	const notes: TFile[] = [];
	const walk = (current: TFolder) => {
		for (const child of current.children) {
			if (child instanceof TFile && child.extension === "md") {
				notes.push(child);
			} else if (includeSubfolders && child instanceof TFolder) {
				walk(child);
			}
		}
	};
	walk(folder);
	return notes.sort((a, b) => a.path.localeCompare(b.path));
}

export interface BatchResult {
	exported: number;
	failed: { path: string; error: string }[];
	cancelled: boolean;
}

/**
 * Export every note in `folder` one at a time, showing progress in a
 * persistent Notice with a Cancel button. Output goes to
 * `<output dir>/<folder name>/`, mirroring subfolders.
 */
export async function runBatchExport(
	app: App,
	settings: ArcadiaPublisherSettings,
	folder: TFolder,
	format: "pdf" | "html",
	includeSubfolders: boolean
): Promise<BatchResult> {
	const notes = collectNotes(folder, includeSubfolders);
	const result: BatchResult = { exported: 0, failed: [], cancelled: false };
	if (notes.length === 0) return result;

	const folderName = folder.isRoot() ? "vault" : folder.name;
	const prefix = folder.isRoot() ? "" : `${folder.path}/`;

	const fragment = createFragment();
	const progressEl = fragment.createDiv({ text: "Starting batch export..." });
	const cancelBtn = fragment.createEl("button", { text: "Cancel" });
	cancelBtn.addEventListener("click", (evt) => {
		evt.stopPropagation();
		result.cancelled = true;
		cancelBtn.disabled = true;
		cancelBtn.textContent = "Cancelling...";
	});
	const notice = new Notice(fragment, 0);

	const exporter =
		format === "html" ? new HTMLExporter(app, settings) : new PDFExporter(app, settings);

	try {
		for (let i = 0; i < notes.length; i++) {
			if (result.cancelled) break;
			const note = notes[i];
			progressEl.setText(
				`Exporting ${i + 1} of ${notes.length} to ${format.toUpperCase()}: ${note.basename}`
			);

			// Mirror the note's location relative to the chosen folder
			const parentPath = note.parent?.path ?? "";
			const atTop = parentPath === folder.path || parentPath === "/";
			const relative =
				!atTop && parentPath.startsWith(prefix) ? parentPath.slice(prefix.length) : "";
			const subDir = relative ? `${folderName}/${relative}` : folderName;

			try {
				const res = await exporter.export(note, subDir);
				if (res.success) {
					result.exported++;
				} else {
					result.failed.push({ path: note.path, error: res.error ?? "Unknown error" });
				}
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err);
				result.failed.push({ path: note.path, error: msg });
			}
		}
	} finally {
		notice.hide();
	}

	return result;
}
