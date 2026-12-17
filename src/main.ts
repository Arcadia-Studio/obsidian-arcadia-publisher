import { Notice, Plugin, TFile, TFolder } from "obsidian";
import {
	ArcadiaPublisherSettings,
	DEFAULT_SETTINGS,
	PREMIUM_FEATURES,
	effectiveExportSettings,
	skippedPremiumOptions,
} from "./types";
import { ArcadiaPublisherSettingTab } from "./settings";
import { ExportModal } from "./export-modal";
import { BatchExportModal, FolderSuggestModal } from "./batch-modal";
import { runBatchExport } from "./batch-export";
import { HTMLExporter } from "./html-exporter";
import { PDFExporter } from "./pdf-exporter";
import { PremiumModal } from "./premium-modal";
import {
	LicenseStatus,
	graceExpiryDate,
	isCacheValid,
	isPremiumActive,
	validateLicense,
} from "./license";

const LICENSE_RECHECK_INTERVAL_MS = 60 * 60 * 1000; // hourly; refetch only when the cached status is stale

export default class ArcadiaPublisherPlugin extends Plugin {
	settings: ArcadiaPublisherSettings = { ...DEFAULT_SETTINGS };
	private offlineNoticeShown = false;
	private skippedNoticeShown = false;
	private batchRunning = false;

	async onload(): Promise<void> {
		await this.loadSettings();

		this.addSettingTab(new ArcadiaPublisherSettingTab(this.app, this));

		// Command: Export current note to PDF (free)
		this.addCommand({
			id: "export-to-pdf",
			name: "Export current note to PDF",
			checkCallback: (checking: boolean) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "md") return false;
				if (!checking) {
					void this.exportFile(file, "pdf");
				}
				return true;
			},
		});

		// Command: Export current note to HTML (premium)
		this.addCommand({
			id: "export-to-html",
			name: "Export current note to HTML",
			checkCallback: (checking: boolean) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "md") return false;
				if (!checking) {
					void this.exportFile(file, "html");
				}
				return true;
			},
		});

		// Command: Export current note (opens modal)
		this.addCommand({
			id: "export-current-note",
			name: "Export current note...",
			checkCallback: (checking: boolean) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || file.extension !== "md") return false;
				if (!checking) {
					new ExportModal(this.app, file, this).open();
				}
				return true;
			},
		});

		// Command: Export every note in a folder (premium)
		this.addCommand({
			id: "export-folder",
			name: "Export folder...",
			callback: () => {
				if (!this.requirePremium(PREMIUM_FEATURES.batch)) return;
				new FolderSuggestModal(this.app, (folder) => this.openBatchModal(folder)).open();
			},
		});

		// Folder context menu: batch export (premium)
		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file) => {
				if (!(file instanceof TFolder)) return;
				menu.addItem((item) =>
					item
						.setTitle("Export folder with Arcadia Publisher")
						.setIcon("file-output")
						.onClick(() => this.openBatchModal(file))
				);
			})
		);

		// Ribbon icon
		this.addRibbonIcon("file-output", "Export note", () => {
			const file = this.app.workspace.getActiveFile();
			if (!file || file.extension !== "md") {
				new Notice("Open a Markdown note to export it.");
				return;
			}
			new ExportModal(this.app, file, this).open();
		});

		this.app.workspace.onLayoutReady(() => {
			void this.refreshLicenseIfStale();
		});

		// Periodically revalidate the license while Obsidian stays open
		this.registerInterval(
			window.setInterval(() => {
				void this.refreshLicenseIfStale();
			}, LICENSE_RECHECK_INTERVAL_MS)
		);
	}

	onunload(): void {
		// Commands, events, the interval, the ribbon icon, and the settings
		// tab are released automatically by the plugin lifecycle.
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	/** True when premium features are available right now. */
	isPremium(): boolean {
		return isPremiumActive(this.settings);
	}

	/**
	 * Returns true when premium features are available. Otherwise shows
	 * the premium modal for the named feature and returns false.
	 */
	requirePremium(featureName: string, onActivated?: () => void): boolean {
		if (this.isPremium()) return true;
		new PremiumModal(this.app, this, featureName, onActivated).open();
		return false;
	}

	/** Settings that exports use: premium options fall back to free defaults without a license. */
	exportSettings(): ArcadiaPublisherSettings {
		return effectiveExportSettings(this.settings, this.isPremium());
	}

	/**
	 * Once per session, tell a free user which saved premium options were
	 * left out of an export.
	 */
	noteSkippedOptions(): void {
		if (this.isPremium() || this.skippedNoticeShown) return;
		const skipped = skippedPremiumOptions(this.settings);
		if (skipped.length === 0) return;
		this.skippedNoticeShown = true;
		new Notice(
			`Arcadia Publisher: exported with the free options. Premium options not applied: ${skipped.join(", ")}.`,
			8000
		);
	}

	private openBatchModal(folder: TFolder): void {
		if (!this.requirePremium(PREMIUM_FEATURES.batch)) return;
		new BatchExportModal(this.app, this, folder).open();
	}

	async exportFile(file: TFile, format: "pdf" | "html"): Promise<void> {
		if (format === "html" && !this.requirePremium(PREMIUM_FEATURES.html)) return;

		new Notice(`Exporting ${file.basename} to ${format.toUpperCase()}...`);
		const settings = this.exportSettings();

		try {
			const result =
				format === "html"
					? await new HTMLExporter(this.app, settings).export(file)
					: await new PDFExporter(this.app, settings).export(file);

			if (result.success) {
				new Notice(`Exported: ${result.outputPath}`, 5000);
				this.noteSkippedOptions();
			} else {
				new Notice(`Export failed: ${result.error}`, 8000);
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			new Notice(`Export error: ${msg}`, 8000);
		}
	}

	/** Premium: export every note in a folder to PDF or HTML. */
	async exportFolder(folder: TFolder, format: "pdf" | "html", includeSubfolders: boolean): Promise<void> {
		if (!this.requirePremium(PREMIUM_FEATURES.batch)) return;
		if (this.batchRunning) {
			new Notice("A batch export is already running.");
			return;
		}
		this.batchRunning = true;
		try {
			const result = await runBatchExport(
				this.app,
				this.exportSettings(),
				folder,
				format,
				includeSubfolders
			);
			const total = result.exported + result.failed.length;
			if (total === 0 && !result.cancelled) {
				new Notice("No notes to export in that folder.");
				return;
			}
			let message = `Batch export ${result.cancelled ? "cancelled" : "finished"}: ${result.exported} exported`;
			if (result.failed.length > 0) {
				message += `, ${result.failed.length} failed`;
				console.error("Arcadia Publisher batch export failures:", result.failed);
			}
			new Notice(`${message}.`, result.failed.length > 0 ? 10000 : 6000);
		} finally {
			this.batchRunning = false;
		}
	}

	/**
	 * Revalidates the stored license key when the cached status is stale.
	 * Network failure keeps the last successful validation and applies the
	 * offline grace period; it never deactivates a previously valid license
	 * outright.
	 */
	private async refreshLicenseIfStale(): Promise<void> {
		const key = this.settings.licenseKey.trim();
		if (!key) return;
		const status = this.settings.licenseStatus;
		if (status && isCacheValid(status)) return;
		await this.refreshLicense();
	}

	async refreshLicense(): Promise<LicenseStatus | null> {
		const key = this.settings.licenseKey.trim();
		if (!key) {
			if (this.settings.isPro || this.settings.licenseStatus) {
				this.settings.isPro = false;
				this.settings.licenseStatus = null;
				await this.saveData(this.settings);
			}
			return null;
		}

		const previous = this.settings.licenseStatus;
		const status = await validateLicense(key);

		if (status.offline && previous) {
			// Carry over details from the last successful validation so the
			// grace period and settings display keep working offline
			status.lastValidated =
				previous.lastValidated ?? (previous.valid ? previous.lastChecked : undefined);
			status.customerEmail = previous.customerEmail;
			status.expiresAt = previous.expiresAt;
			status.instanceId = previous.instanceId;
		}

		this.settings.licenseStatus = status;
		this.settings.isPro = status.valid;
		await this.saveData(this.settings);

		if (status.offline && !this.offlineNoticeShown) {
			this.offlineNoticeShown = true;
			const expiry = graceExpiryDate(status);
			if (isPremiumActive(this.settings) && expiry) {
				new Notice(
					`Arcadia Publisher: license server unreachable. Premium features stay active until ${expiry.toLocaleDateString()}.`
				);
			} else if (previous?.lastValidated) {
				new Notice(
					"Arcadia Publisher: license server unreachable and the offline grace period has ended. Premium features are paused until the license can be revalidated."
				);
			}
		}

		return status;
	}
}
