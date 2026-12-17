import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type ArcadiaPublisherPlugin from "./main";
import { PREMIUM_FEATURES } from "./types";
import { PREMIUM_PURCHASE_URL, graceExpiryDate } from "./license";

export class ArcadiaPublisherSettingTab extends PluginSettingTab {
	plugin: ArcadiaPublisherPlugin;

	constructor(app: App, plugin: ArcadiaPublisherPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		const premium = this.plugin.isPremium();
		const refresh = () => this.display();

		// ----- General (free) -----

		new Setting(containerEl)
			.setName("Output directory")
			.setDesc("Folder for exported files (relative to vault root)")
			.addText((text) =>
				text
					.setPlaceholder("exports")
					.setValue(this.plugin.settings.outputDir)
					.onChange(async (value) => {
						// Accept backslash-separated paths from Windows users;
						// vault paths always use forward slashes.
						const cleaned = value.trim().replace(/\\/g, "/");
						this.plugin.settings.outputDir = cleaned || "exports";
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Default export format")
			.setDesc(
				premium
					? "Format used when exporting via ribbon icon or quick command"
					: "Format used when exporting via ribbon icon or quick command. HTML needs premium."
			)
			.addDropdown((dropdown) =>
				dropdown
					.addOption("pdf", "PDF")
					.addOption("html", premium ? "HTML" : "HTML (premium)")
					.setValue(premium ? this.plugin.settings.defaultFormat : "pdf")
					.onChange(async (value) => {
						if (value === "html" && !this.plugin.isPremium()) {
							dropdown.setValue("pdf");
							this.plugin.requirePremium(PREMIUM_FEATURES.html, refresh);
							return;
						}
						this.plugin.settings.defaultFormat = value as "pdf" | "html";
						await this.plugin.saveSettings();
					})
			);

		// ----- Premium options -----

		new Setting(containerEl).setName("Premium options").setHeading();
		if (!premium) {
			containerEl.createEl("p", {
				text: "These options need a premium license. Free exports use Letter size, the serif font, no title block, and no table of contents. Your choices here are kept and apply once a license is active.",
				cls: "setting-item-description arcadia-publisher-locked-note",
			});
		}

		const lock = (setting: Setting, featureName: string): Setting => {
			if (premium) return setting;
			// Disable the existing controls only, so the lock button added
			// below stays clickable
			for (const component of setting.components) {
				component.setDisabled(true);
			}
			setting.settingEl.addClass("arcadia-publisher-locked");
			setting.addExtraButton((btn) =>
				btn
					.setIcon("lock")
					.setTooltip(`${featureName} needs premium`)
					.onClick(() => {
						this.plugin.requirePremium(featureName, refresh);
					})
			);
			return setting;
		};

		lock(
			new Setting(containerEl)
				.setName("Include title block")
				.setDesc("Show title, author, and date at the top of exported documents")
				.addToggle((toggle) =>
					toggle
						.setValue(this.plugin.settings.includeFrontmatter)
						.onChange(async (value) => {
							this.plugin.settings.includeFrontmatter = value;
							await this.plugin.saveSettings();
						})
				),
			PREMIUM_FEATURES.titleBlock
		);

		lock(
			new Setting(containerEl)
				.setName("Author name")
				.setDesc("Shown in the title block when the note has no author frontmatter field")
				.addText((text) =>
					text
						.setPlaceholder("Your name")
						.setValue(this.plugin.settings.authorName)
						.onChange(async (value) => {
							this.plugin.settings.authorName = value;
							await this.plugin.saveSettings();
						})
				),
			PREMIUM_FEATURES.titleBlock
		);

		lock(
			new Setting(containerEl)
				.setName("Include table of contents")
				.setDesc("Generate a linked table of contents from headings")
				.addToggle((toggle) =>
					toggle
						.setValue(this.plugin.settings.includeTOC)
						.onChange(async (value) => {
							this.plugin.settings.includeTOC = value;
							await this.plugin.saveSettings();
						})
				),
			PREMIUM_FEATURES.toc
		);

		lock(
			new Setting(containerEl)
				.setName("Page size")
				.setDesc("Paper size for PDF export")
				.addDropdown((dropdown) =>
					dropdown
						.addOption("letter", "Letter (8.5 x 11 in)")
						.addOption("a4", "A4 (210 x 297 mm)")
						.setValue(this.plugin.settings.pageSize)
						.onChange(async (value) => {
							this.plugin.settings.pageSize = value as "letter" | "a4";
							await this.plugin.saveSettings();
						})
				),
			PREMIUM_FEATURES.pageSize
		);

		lock(
			new Setting(containerEl)
				.setName("Font family")
				.setDesc("Primary font for exported documents")
				.addDropdown((dropdown) =>
					dropdown
						.addOption("serif", "Serif (Georgia)")
						.addOption("sans", "Sans-serif (system UI)")
						.addOption("mono", "Monospace (Consolas)")
						.setValue(this.plugin.settings.fontFamily)
						.onChange(async (value) => {
							this.plugin.settings.fontFamily = value as "serif" | "sans" | "mono";
							await this.plugin.saveSettings();
						})
				),
			PREMIUM_FEATURES.font
		);

		lock(
			new Setting(containerEl)
				.setName("Batch export")
				.setDesc(
					'Export every note in a folder to PDF or HTML. Run "Export folder..." from the command palette, or right-click a folder.'
				),
			PREMIUM_FEATURES.batch
		);

		// ----- License -----

		new Setting(containerEl).setName("License").setHeading();
		containerEl.createEl("p", {
			text: "Premium unlocks HTML export, batch export, the table of contents, the title block, and page size and font options. License checks send only your license key to api.lemonsqueezy.com.",
			cls: "setting-item-description",
		});

		const status = this.plugin.settings.licenseStatus;
		let statusDesc: string;
		if (status?.valid) {
			statusDesc = `Active${status.customerEmail ? ` (${status.customerEmail})` : ""}${status.expiresAt ? `, expires ${status.expiresAt}` : ""}`;
		} else if (status?.offline && premium) {
			const expiry = graceExpiryDate(status);
			statusDesc = `Active (license server unreachable, grace period until ${expiry ? expiry.toLocaleDateString() : "revalidation"})`;
		} else if (status?.offline) {
			statusDesc = "Could not reach the license server. Premium features are paused until the license can be revalidated.";
		} else if (status) {
			statusDesc = status.message || "Invalid or expired. Check your key and click Validate.";
		} else {
			statusDesc = "No active license. Enter your license key and click Validate.";
		}

		containerEl.createEl("p", {
			text: `License status: ${statusDesc}`,
			cls: premium ? "mod-success" : "mod-warning",
		});

		new Setting(containerEl)
			.setName("License key")
			.setDesc("Enter your license key to activate premium features.")
			.addText((text) => {
				text
					.setPlaceholder("xxxx-xxxx-xxxx-xxxx")
					.setValue(this.plugin.settings.licenseKey)
					.onChange(async (value) => {
						const key = value.trim();
						if (key === this.plugin.settings.licenseKey) return;
						// A changed key must be validated before it unlocks anything
						this.plugin.settings.licenseKey = key;
						this.plugin.settings.licenseStatus = null;
						this.plugin.settings.isPro = false;
						await this.plugin.saveSettings();
					});
			})
			.addButton((btn) =>
				btn
					.setButtonText("Validate")
					.setCta()
					.onClick(async () => {
						const key = this.plugin.settings.licenseKey.trim();
						if (!key) {
							new Notice("Enter a license key first.");
							return;
						}
						btn.setButtonText("Checking...").setDisabled(true);
						const result = await this.plugin.refreshLicense();
						btn.setButtonText("Validate").setDisabled(false);
						if (result?.valid) {
							new Notice("License validated. Premium features unlocked.");
						} else if (result?.offline) {
							new Notice("Could not reach the license server. Check your connection and try again.");
						} else {
							new Notice(result?.message || "License key is invalid or expired.");
						}
						this.display();
					})
			);

		new Setting(containerEl).addButton((btn) =>
			btn.setButtonText("Get premium").onClick(() => {
				window.open(PREMIUM_PURCHASE_URL, "_blank");
			})
		);
	}
}
