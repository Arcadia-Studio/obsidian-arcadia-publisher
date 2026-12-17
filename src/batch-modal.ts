import { App, FuzzySuggestModal, Modal, Setting, TFolder } from "obsidian";
import type ArcadiaPublisherPlugin from "./main";
import { collectNotes } from "./batch-export";

/** Fuzzy picker over every folder in the vault. */
export class FolderSuggestModal extends FuzzySuggestModal<TFolder> {
	private onChoose: (folder: TFolder) => void;

	constructor(app: App, onChoose: (folder: TFolder) => void) {
		super(app);
		this.onChoose = onChoose;
		this.setPlaceholder("Choose a folder to export");
	}

	getItems(): TFolder[] {
		return this.app.vault
			.getAllLoadedFiles()
			.filter((f): f is TFolder => f instanceof TFolder);
	}

	getItemText(folder: TFolder): string {
		return folder.isRoot() ? "/" : folder.path;
	}

	onChooseItem(folder: TFolder): void {
		this.onChoose(folder);
	}
}

/** Premium: export every note in a folder to PDF or HTML. */
export class BatchExportModal extends Modal {
	private plugin: ArcadiaPublisherPlugin;
	private folder: TFolder;
	private format: "pdf" | "html";
	private includeSubfolders: boolean;

	constructor(app: App, plugin: ArcadiaPublisherPlugin, folder: TFolder) {
		super(app);
		this.plugin = plugin;
		this.folder = folder;
		this.format = plugin.settings.defaultFormat;
		this.includeSubfolders = plugin.settings.batchIncludeSubfolders;
	}

	onOpen(): void {
		this.render();
	}

	private render(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("arcadia-publisher-modal");
		this.titleEl.setText("Export folder");

		new Setting(contentEl)
			.setName("Folder")
			.setDesc(this.folder.isRoot() ? "/ (whole vault)" : this.folder.path)
			.addButton((btn) =>
				btn.setButtonText("Change...").onClick(() => {
					new FolderSuggestModal(this.app, (folder) => {
						this.folder = folder;
						this.render();
					}).open();
				})
			);

		new Setting(contentEl)
			.setName("Include subfolders")
			.setDesc("Also export notes in folders inside this one, keeping the folder structure")
			.addToggle((toggle) =>
				toggle.setValue(this.includeSubfolders).onChange(async (value) => {
					this.includeSubfolders = value;
					this.plugin.settings.batchIncludeSubfolders = value;
					await this.plugin.saveSettings();
					this.render();
				})
			);

		new Setting(contentEl).setName("Export format").addDropdown((dropdown) =>
			dropdown
				.addOption("pdf", "PDF")
				.addOption("html", "HTML")
				.setValue(this.format)
				.onChange((value) => {
					this.format = value as "pdf" | "html";
				})
		);

		const count = collectNotes(this.folder, this.includeSubfolders).length;
		const folderName = this.folder.isRoot() ? "vault" : this.folder.name;
		contentEl.createDiv({ cls: "arcadia-publisher-modal-summary" }, (summary) => {
			summary.createEl("p", { text: `Notes to export: ${count}` });
			summary.createEl("p", {
				text: `Output: ${this.plugin.settings.outputDir}/${folderName}/`,
			});
		});

		const buttons = contentEl.createDiv({ cls: "arcadia-publisher-modal-buttons" });
		const exportBtn = buttons.createEl("button", { text: "Export", cls: "mod-cta" });
		exportBtn.disabled = count === 0;
		buttons.createEl("button", { text: "Cancel" }).addEventListener("click", () => this.close());

		exportBtn.addEventListener("click", () => {
			this.close();
			void this.plugin.exportFolder(this.folder, this.format, this.includeSubfolders);
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
