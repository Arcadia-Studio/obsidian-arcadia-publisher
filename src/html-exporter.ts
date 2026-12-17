import { App, TFile, TFolder, normalizePath } from "obsidian";
import { ArcadiaPublisherSettings, ExportResult } from "./types";
import { MarkdownProcessor } from "./markdown-processor";
import { getDocumentCSS, getHTMLTemplate } from "./templates";

export class HTMLExporter {
	private app: App;
	private settings: ArcadiaPublisherSettings;

	constructor(app: App, settings: ArcadiaPublisherSettings) {
		this.app = app;
		this.settings = settings;
	}

	/**
	 * Export one note. `subDir` (vault-relative, inside the output
	 * directory) is used by batch export to mirror the folder structure.
	 */
	async export(file: TFile, subDir = ""): Promise<ExportResult> {
		try {
			const processor = new MarkdownProcessor(this.app, this.settings);

			// Render the body and read the title from frontmatter or filename
			const { html: bodyContent, metadata } = await processor.process(file);

			// Assemble full HTML document
			const css = getDocumentCSS(this.settings);
			const fullHTML = getHTMLTemplate(metadata.title, css, bodyContent);

			const outputPath = await writeExport(
				this.app,
				joinOutputDir(this.settings.outputDir, subDir),
				`${file.basename}.html`,
				fullHTML
			);

			return {
				success: true,
				outputPath: outputPath,
			};
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			return {
				success: false,
				error: `HTML export failed: ${message}`,
			};
		}
	}
}

/**
 * Normalize the configured output directory to a vault-relative path.
 * Returns an empty string for the vault root.
 */
export function resolveOutputDir(outputDir: string): string {
	const cleaned = (outputDir || "").trim().replace(/\\/g, "/");
	if (!cleaned || cleaned === "/" || cleaned === ".") return "exports";
	const normalized = normalizePath(cleaned);
	if (normalized.split("/").some((part) => part === "..")) {
		throw new Error("The output directory must be inside the vault.");
	}
	return normalized === "/" ? "" : normalized;
}

/** Append a vault-relative subfolder to the configured output directory. */
export function joinOutputDir(outputDir: string, subDir: string): string {
	const base = resolveOutputDir(outputDir);
	const sub = (subDir || "").replace(/^\/+|\/+$/g, "");
	if (!sub) return base;
	return base ? `${base}/${sub}` : sub;
}

/**
 * Write an export into the configured output directory, creating the
 * directory if needed and replacing a previous export of the same name.
 * Returns the vault-relative path that was written.
 */
export async function writeExport(
	app: App,
	outputDirSetting: string,
	outputName: string,
	data: string | ArrayBuffer
): Promise<string> {
	const outputDir = resolveOutputDir(outputDirSetting);
	await ensureDirectory(app, outputDir);

	const outputPath = normalizePath(outputDir ? `${outputDir}/${outputName}` : outputName);
	const existing = app.vault.getAbstractFileByPath(outputPath);
	if (existing && !(existing instanceof TFile)) {
		throw new Error(`"${outputPath}" is a folder, not a file.`);
	}

	if (typeof data === "string") {
		if (existing) {
			await app.vault.modify(existing, data);
		} else {
			await app.vault.create(outputPath, data);
		}
	} else if (existing) {
		await app.vault.modifyBinary(existing, data);
	} else {
		await app.vault.createBinary(outputPath, data);
	}
	return outputPath;
}

/** Create the directory chain if it does not exist yet. */
export async function ensureDirectory(app: App, path: string): Promise<void> {
	if (!path) return; // vault root always exists

	const parts = path.split("/").filter((p) => p.length > 0);
	let current = "";

	for (const part of parts) {
		current = current ? `${current}/${part}` : part;
		const existing = app.vault.getAbstractFileByPath(current);
		if (existing && !(existing instanceof TFolder)) {
			throw new Error(`Cannot create output folder: "${current}" is a file.`);
		}
		if (!existing) {
			try {
				await app.vault.createFolder(current);
			} catch (err) {
				// The folder may already exist with different casing on
				// case-insensitive file systems (Windows, macOS). Only
				// rethrow genuine failures.
				const msg = err instanceof Error ? err.message : String(err);
				if (!msg.toLowerCase().includes("exist")) {
					throw err;
				}
			}
		}
	}
}
