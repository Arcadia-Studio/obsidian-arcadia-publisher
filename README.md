# Arcadia Publisher

![Arcadia Publisher](docs/screenshot.png)

Arcadia Publisher turns any note into a polished, shareable document. Export the active note to PDF with print-ready typography and embedded images, free, from the ribbon or the command palette. Premium adds HTML export, batch export of a whole folder, a table of contents, a frontmatter title block, and page size and font options. Exports are self-contained: images are embedded directly in the output, so the file you send is the file people see.

![Version](https://img.shields.io/badge/version-1.1.0-blue)
![Obsidian](https://img.shields.io/badge/Obsidian-1.4.0+-purple)
![License](https://img.shields.io/badge/license-MIT-green)

> Desktop only. PDF rendering uses the desktop app's built-in print engine.

## Free vs Premium

| Feature | Free | Premium |
| --- | :---: | :---: |
| PDF export of the active note (default template) | Yes | Yes |
| Embedded images (markdown and wiki-style embeds) | Yes | Yes |
| Output folder setting | Yes | Yes |
| Export modal, ribbon icon, and commands | Yes | Yes |
| HTML export (single self-contained file) | No | Yes |
| Batch export: every note in a folder to PDF or HTML, with progress | No | Yes |
| Table of contents with working anchor links | No | Yes |
| Title block from frontmatter (title, author, date) | No | Yes |
| Page size (Letter or A4) | No (Letter) | Yes |
| Font family (serif, sans-serif, monospace) | No (serif) | Yes |

Free exports use Letter pages, the serif font, no title block, and no table of contents. The free tier needs no account and has no time limit.

Premium options appear in settings for everyone, locked with a short explanation until a license is active. Your saved choices are kept and apply as soon as a license is active. Choosing a premium feature without a license opens a window where you can paste a key and activate it, or open the store.

If the license server is unreachable, a validated license keeps working offline for a 14-day grace period. Premium features pause (the free features keep working) if the grace period ends before the license can be revalidated.

## Installation

The Community Plugins listing is pending review. Until it is approved, install with one of these methods:

### Manual install (GitHub releases)

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest release on [GitHub Releases](https://github.com/Arcadia-Studio/obsidian-arcadia-publisher/releases)
2. Create the folder `.obsidian/plugins/arcadia-publisher/` inside your vault and copy the three files into it
3. Reload Obsidian, then enable Arcadia Publisher under Settings > Community plugins

### BRAT

1. Install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) plugin from Community Plugins
2. In BRAT, choose "Add a beta plugin" and enter `Arcadia-Studio/obsidian-arcadia-publisher`
3. Enable Arcadia Publisher under Settings > Community plugins

## Quick start

1. Open the note you want to publish
2. Click the export ribbon icon (file-output), or run "Export current note..." from the command palette
3. Pick PDF (or HTML, with premium) and click Export
4. The finished file lands in your output folder (default: `exports/` in your vault)

Direct commands skip the modal and use your current settings:

- **Export current note to PDF** (free)
- **Export current note to HTML** (premium)

### Batch export (premium)

Run **Export folder...** from the command palette, or right-click a folder in the file explorer and choose **Export folder with Arcadia Publisher**. Pick PDF or HTML and whether to include subfolders. Every note in the folder is exported to `<output folder>/<folder name>/`, keeping the subfolder structure, with a progress notice you can cancel.

## Settings

| Setting | Tier | Default | Description |
| --- | --- | --- | --- |
| Output directory | Free | `exports` | Vault-relative folder for exported files. Created automatically if missing. |
| Default export format | Free (HTML needs premium) | PDF | Format used by the ribbon icon and export modal. |
| Include title block | Premium | Off | Adds a title block with title, author, and date to the top of the document. |
| Author name | Premium | (empty) | Shown in the title block when the note has no `author` frontmatter field. |
| Include table of contents | Premium | Off | Generates a linked table of contents from the note's headings. |
| Page size | Premium | Letter | Letter (8.5 x 11 in) or A4 (210 x 297 mm), used for PDF export. |
| Font family | Premium | Serif | Serif (Georgia), sans-serif (system UI), or monospace (Consolas). |
| License key | | (empty) | Premium license key. Click "Validate" to activate. |

With a title block on, frontmatter fields `title`, `author`, and `date` override the filename, the author setting, and the file's modified date in the header.

## Pricing

The free tier has no time limit and needs no account. Premium is a subscription, sold at [arcadia-studio.lemonsqueezy.com](https://arcadia-studio.lemonsqueezy.com), where current prices are listed. Your license key arrives by email after purchase; paste it under Settings > Arcadia Publisher > License, or in the window that opens when you choose a premium feature.

## Network and privacy

- No telemetry, no analytics, no account.
- Exports are made on your computer. Note content never leaves your vault.
- The only network call is license validation. When a license key is entered, the plugin sends that key, and nothing else, to `api.lemonsqueezy.com`: when you click Validate or Activate, and again when the cached result is more than 24 hours old. With no key entered, the plugin makes no network requests.

## Support

Questions, bug reports, and feature requests: [arcadiastudio77@gmail.com](mailto:arcadiastudio77@gmail.com), or open an issue on [GitHub](https://github.com/Arcadia-Studio/obsidian-arcadia-publisher/issues).

## License

The plugin code is MIT licensed. See [LICENSE](LICENSE).

## About Arcadia Studio

Arcadia Studio builds productivity tools for Obsidian users.
