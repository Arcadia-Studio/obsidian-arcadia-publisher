import { App, DropdownComponent, Modal, Notice, Setting, TFile } from "obsidian";
import { ArcadiaPublisherSettings, PREMIUM_FEATURES } from "./types";
import { HTMLExporter } from "./html-exporter";
import { PDFExporter } from "./pdf-exporter";
import type ArcadiaPublisherPlugin from "./main";

export class ExportModal extends Modal {
	private file: TFile;
	private plugin: ArcadiaPublisherPlugin;
	private settings: ArcadiaPublisherSettings;
	private selectedFormat: "pdf" | "html";
	private exporting = false;

	constructor(app: App, file: TFile, plugin: ArcadiaPublisherPlugin) {
		super(app);
		this.file = file;
		this.plugin = plugin;
		this.settings = plugin.exportSettings();
		// HTML is premium; without a license the modal starts on PDF
		this.selectedFormat =
			plugin.settings.defaultFormat === "html" && plugin.isPremium() ? "html" : "pdf";
	}

	onOpen(): void {
		this.render();
	}

	private render(): void {
		const { contentEl } = this;
		contentEl.empty();
		this.settings = this.plugin.exportSettings();
		const premium = this.plugin.isPremium();
		contentEl.addClass("arcadia-publisher-modal");

		this.titleEl.setText("Export note");

		// Note name display
		contentEl.createEl("p", {
			text: this.file.basename,
			cls: "arcadia-publisher-modal-filename",
		});

		// Format selector (HTML is premium)
		new Setting(contentEl)
			.setName("Export format")
			.addDropdown((dropdown: DropdownComponent) =>
				dropdown
					.addOption("pdf", "PDF")
					.addOption("html", premium ? "HTML" : "HTML (premium)")
					.setValue(this.selectedFormat)
					.onChange((value) => {
						if (value === "html" && !this.plugin.isPremium()) {
							dropdown.setValue("pdf");
							this.selectedFormat = "pdf";
							this.plugin.requirePremium(PREMIUM_FEATURES.html, () => {
								this.selectedFormat = "html";
								this.render();
							});
							return;
						}
						this.selectedFormat = value as "pdf" | "html";
					})
			);

		// Settings summary
		const summaryEl = contentEl.createDiv({
			cls: "arcadia-publisher-modal-summary",
		});
		summaryEl.createEl("p", {
			text: `Output: ${this.settings.outputDir}/`,
		});
		summaryEl.createEl("p", {
			text: `Page size: ${this.settings.pageSize === "a4" ? "A4" : "Letter"}`,
		});
		summaryEl.createEl("p", {
			text: `Font: ${this.settings.fontFamily}`,
		});
		summaryEl.createEl("p", {
			text: `Title block: ${this.settings.includeFrontmatter ? "yes" : "no"}`,
		});
		summaryEl.createEl("p", {
			text: `Table of contents: ${this.settings.includeTOC ? "yes" : "no"}`,
		});
		if (!premium) {
			summaryEl.createEl("p", {
				text: "Free export: Letter size, serif font, no title block or table of contents. Premium unlocks these options and HTML export.",
			});
		}

		// Progress area (hidden by default)
		const progressEl = contentEl.createDiv({
			cls: "arcadia-publisher-modal-progress",
		});
		progressEl.addClass("arcadia-publisher-hidden");

		// Export button
		const buttonContainer = contentEl.createDiv({
			cls: "arcadia-publisher-modal-buttons",
		});

		const exportBtn = buttonContainer.createEl("button", {
			text: "Export",
			cls: "mod-cta",
		});

		const cancelBtn = buttonContainer.createEl("button", {
			text: "Cancel",
		});

		exportBtn.addEventListener("click", () => {
			void (async () => {
				if (this.exporting) return;
				this.exporting = true;
				exportBtn.disabled = true;
				exportBtn.textContent = "Exporting...";
				progressEl.removeClass("arcadia-publisher-hidden");
				progressEl.textContent = `Exporting to ${this.selectedFormat.toUpperCase()}...`;

				try {
					const result = await this.runExport();
					if (result.success) {
						new Notice(
							`Exported to ${result.outputPath}`,
							5000
						);
						this.plugin.noteSkippedOptions();
					} else {
						new Notice(
							`Export failed: ${result.error}`,
							8000
						);
					}
				} catch (err) {
					const msg = err instanceof Error ? err.message : String(err);
					new Notice(`Export error: ${msg}`, 8000);
				}

				this.close();
			})();
		});

		cancelBtn.addEventListener("click", () => {
			this.close();
		});
	}

	onClose(): void {
		const { contentEl } = this;
		contentEl.empty();
	}

	private async runExport() {
		// Re-read in case the license changed while the modal was open
		this.settings = this.plugin.exportSettings();
		if (this.selectedFormat === "html") {
			if (!this.plugin.isPremium()) {
				return { success: false, error: "HTML export needs a premium license." };
			}
			const exporter = new HTMLExporter(this.app, this.settings);
			return exporter.export(this.file);
		} else {
			const exporter = new PDFExporter(this.app, this.settings);
			return exporter.export(this.file);
		}
	}
}
