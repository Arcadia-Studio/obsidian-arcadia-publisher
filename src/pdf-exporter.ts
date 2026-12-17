import { App, FileSystemAdapter, Platform, TFile, normalizePath } from "obsidian";
import { pathToFileURL } from "url";
import { ArcadiaPublisherSettings, ExportResult } from "./types";
import { MarkdownProcessor } from "./markdown-processor";
import { getDocumentCSS, getHTMLTemplate } from "./templates";
import { joinOutputDir, writeExport } from "./html-exporter";

/** Minimal type for Electron BrowserWindow used in PDF rendering */
interface ElectronBrowserWindowConstructor {
	new (options: Record<string, unknown>): ElectronBrowserWindowInstance;
}

interface ElectronBrowserWindowInstance {
	loadURL(url: string): Promise<void>;
	destroy(): void;
	webContents: {
		on(event: string, listener: (...args: never[]) => void): void;
		printToPDF(options: Record<string, unknown>): Promise<Buffer>;
	};
}

const PDF_RENDER_TIMEOUT_MS = 45000;

export class PDFExporter {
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

			// Render and print through a hidden Electron window
			const pageSizeName = this.settings.pageSize === "a4" ? "A4" : "Letter";
			const pdfBuffer = await this.renderToPDF(fullHTML, pageSizeName);

			const outputPath = await writeExport(
				this.app,
				joinOutputDir(this.settings.outputDir, subDir),
				`${file.basename}.pdf`,
				pdfBuffer
			);

			return {
				success: true,
				outputPath: outputPath,
			};
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			return {
				success: false,
				error: `PDF export failed: ${message}`,
			};
		}
	}

	private async renderToPDF(html: string, pageSizeName: "A4" | "Letter"): Promise<ArrayBuffer> {
		if (!Platform.isDesktopApp) {
			throw new Error("PDF rendering is only available in the Obsidian desktop app.");
		}

		// Access Electron's BrowserWindow through the remote module.
		// Electron remote is only available at runtime in Obsidian's desktop environment.
		// eslint-disable-next-line @typescript-eslint/no-require-imports -- Electron modules must be loaded via require() at runtime in Obsidian
		const electron = require("electron") as {
			remote?: { BrowserWindow?: ElectronBrowserWindowConstructor };
		};
		const BrowserWindow = electron.remote?.BrowserWindow;
		if (!BrowserWindow) {
			throw new Error("PDF rendering is only available in the Obsidian desktop app.");
		}

		const adapter = this.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) {
			throw new Error("PDF export requires a vault stored on the local file system.");
		}

		// Load the document from a temporary file. Chromium caps data: URLs
		// at about 2 MB, which notes with embedded images exceed quickly.
		// A unique name per export keeps overlapping exports from
		// overwriting or deleting each other's temporary file.
		const tmpId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
		const tmpPath = normalizePath(
			`${this.app.vault.configDir}/arcadia-publisher-print-${tmpId}.tmp.html`
		);
		await adapter.write(tmpPath, html);
		const fileUrl = pathToFileURL(adapter.getFullPath(tmpPath)).toString();

		try {
			return await new Promise<ArrayBuffer>((resolve, reject) => {
				const win = new BrowserWindow({
					show: false,
					width: 800,
					height: 600,
					webPreferences: {
						nodeIntegration: false,
						contextIsolation: true,
						sandbox: true,
						// The exported document is static; no scripts need to run
						javascript: false,
					},
				});

				let settled = false;
				const finish = (complete: () => void) => {
					if (settled) return;
					settled = true;
					window.clearTimeout(timeoutId);
					try {
						win.destroy();
					} catch {
						// Window already gone
					}
					complete();
				};

				const timeoutId = window.setTimeout(() => {
					finish(() =>
						reject(
							new Error(
								`PDF rendering timed out after ${PDF_RENDER_TIMEOUT_MS / 1000} seconds.`
							)
						)
					);
				}, PDF_RENDER_TIMEOUT_MS);

				win.webContents.on("did-finish-load", () => {
					if (settled) return;
					// Small delay to let CSS fully render
					window.setTimeout(() => {
						// The window is destroyed once settled (timeout or
						// failure); touching it then would throw.
						if (settled) return;
						win.webContents
							.printToPDF({
								pageSize: pageSizeName,
								printBackground: true,
								margins: { marginType: "none" },
								preferCSSPageSize: true,
							})
							.then((data: Buffer) => {
								// Copy the Buffer into a standalone ArrayBuffer
								const arrayBuffer = new ArrayBuffer(data.byteLength);
								new Uint8Array(arrayBuffer).set(data);
								finish(() => resolve(arrayBuffer));
							})
							.catch((err: Error) => {
								finish(() => reject(err));
							});
					}, 250);
				});

				win.webContents.on(
					"did-fail-load",
					(_event: unknown, errorCode: number, errorDescription: string) => {
						finish(() =>
							reject(
								new Error(
									`Failed to load content for PDF rendering: ${errorDescription} (${errorCode})`
								)
							)
						);
					}
				);

				// loadURL also rejects when loading fails; did-fail-load
				// reports the details, so this only prevents an unhandled
				// rejection and covers failures that emit no event.
				win.loadURL(fileUrl).catch((err: unknown) => {
					finish(() => reject(err instanceof Error ? err : new Error(String(err))));
				});
			});
		} finally {
			try {
				await adapter.remove(tmpPath);
			} catch {
				// Best-effort cleanup of the temporary file
			}
		}
	}
}
