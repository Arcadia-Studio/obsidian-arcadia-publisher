import { TFile } from "obsidian";
import type { LicenseStatus } from "./license";

export interface ArcadiaPublisherSettings {
	outputDir: string;
	defaultFormat: "pdf" | "html";
	authorName: string;
	includeFrontmatter: boolean;
	includeTOC: boolean;
	pageSize: "letter" | "a4";
	fontFamily: "serif" | "sans" | "mono";
	/** Include notes in subfolders when batch exporting a folder (premium). */
	batchIncludeSubfolders: boolean;
	licenseKey: string;
	licenseStatus: LicenseStatus | null;
	isPro: boolean;
}

export const DEFAULT_SETTINGS: ArcadiaPublisherSettings = {
	outputDir: "exports",
	defaultFormat: "pdf",
	authorName: "",
	includeFrontmatter: false,
	includeTOC: false,
	pageSize: "letter",
	fontFamily: "serif",
	batchIncludeSubfolders: false,
	licenseKey: "",
	licenseStatus: null,
	isPro: false,
};

/**
 * Option values used by free exports. Premium options keep their saved
 * values in settings, but exports without an active license use these.
 */
export const FREE_EXPORT_OPTIONS = {
	includeFrontmatter: false,
	includeTOC: false,
	pageSize: "letter",
	fontFamily: "serif",
} as const;

/** Names shown in the premium modal for each premium feature. */
export const PREMIUM_FEATURES = {
	toc: "Table of contents",
	titleBlock: "Title block",
	pageSize: "Page size options",
	font: "Font options",
	html: "HTML export",
	batch: "Batch export",
} as const;

/**
 * Returns the settings an export should use. With premium active this is
 * the saved settings; otherwise premium options are replaced by the free
 * defaults (Letter, serif, no title block, no table of contents).
 */
export function effectiveExportSettings(
	settings: ArcadiaPublisherSettings,
	premium: boolean
): ArcadiaPublisherSettings {
	if (premium) return settings;
	return { ...settings, ...FREE_EXPORT_OPTIONS };
}

/** Names of saved premium options that a free export will not apply. */
export function skippedPremiumOptions(settings: ArcadiaPublisherSettings): string[] {
	const skipped: string[] = [];
	if (settings.includeFrontmatter !== FREE_EXPORT_OPTIONS.includeFrontmatter) skipped.push("title block");
	if (settings.includeTOC !== FREE_EXPORT_OPTIONS.includeTOC) skipped.push("table of contents");
	if (settings.pageSize !== FREE_EXPORT_OPTIONS.pageSize) skipped.push("page size");
	if (settings.fontFamily !== FREE_EXPORT_OPTIONS.fontFamily) skipped.push("font");
	return skipped;
}

export interface ExportOptions {
	format: "pdf" | "html";
	file: TFile;
	settings: ArcadiaPublisherSettings;
}

export interface ExportResult {
	success: boolean;
	outputPath?: string;
	error?: string;
}

export interface DocumentMetadata {
	title: string;
	author: string;
	date: string;
	description?: string;
	tags?: string[];
}

export interface TOCEntry {
	level: number;
	text: string;
	id: string;
}
