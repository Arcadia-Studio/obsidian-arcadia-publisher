import { App, Modal, Notice, Setting } from "obsidian";
import { validateLicense, LicenseStatus, PREMIUM_PURCHASE_URL } from "./license";

interface PremiumPlugin {
	settings: {
		licenseKey: string;
		licenseStatus: LicenseStatus | null;
		isPro: boolean;
	};
	saveSettings(): Promise<void>;
}

/**
 * Shown when a feature needs a premium license. Lets the user paste a key
 * and activate it in place, or open the store.
 */
export class PremiumModal extends Modal {
	private plugin: PremiumPlugin;
	private featureName: string;
	private onActivated?: () => void;
	private statusEl: HTMLElement | null = null;

	constructor(app: App, plugin: PremiumPlugin, featureName: string, onActivated?: () => void) {
		super(app);
		this.plugin = plugin;
		this.featureName = featureName;
		this.onActivated = onActivated;
	}

	onOpen(): void {
		const { contentEl } = this;
		this.titleEl.setText("Premium feature");
		contentEl.createEl("p", {
			text: `${this.featureName} is part of Arcadia Publisher premium.`,
		});
		contentEl.createEl("p", {
			text: "Premium adds HTML export, batch export of a folder, a table of contents, a title block, and page size and font options. Enter a license key to unlock them, or get one below.",
			cls: "setting-item-description",
		});

		let enteredKey = "";

		new Setting(contentEl)
			.setName("License key")
			.setDesc("Paste the key from your purchase email")
			.addText((text) => {
				text
					.setPlaceholder("xxxx-xxxx-xxxx-xxxx")
					.onChange((value) => {
						enteredKey = value.trim();
					});
			})
			.addButton((btn) =>
				btn
					.setButtonText("Activate")
					.setCta()
					.onClick(() => {
						void (async () => {
							if (!enteredKey) {
								this.showStatus("Enter a license key first.");
								return;
							}
							btn.setButtonText("Checking...").setDisabled(true);
							const status = await validateLicense(enteredKey);
							btn.setButtonText("Activate").setDisabled(false);

							if (status.valid) {
								this.plugin.settings.licenseKey = enteredKey;
								this.plugin.settings.licenseStatus = status;
								this.plugin.settings.isPro = true;
								await this.plugin.saveSettings();
								new Notice("License activated. Premium features unlocked.");
								this.close();
								this.onActivated?.();
							} else if (status.offline) {
								this.showStatus("Could not reach the license server. Check your connection and try again.");
							} else {
								this.showStatus(status.message || "License key is invalid or expired. Check the key and try again.");
							}
						})();
					})
			);

		this.statusEl = contentEl.createEl("p", { cls: "arcadia-publisher-license-status" });

		new Setting(contentEl).addButton((btn) =>
			btn.setButtonText("Get premium").onClick(() => {
				window.open(PREMIUM_PURCHASE_URL, "_blank");
			})
		);
	}

	private showStatus(message: string): void {
		this.statusEl?.setText(message);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
