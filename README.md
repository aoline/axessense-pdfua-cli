# axesSense Cloud CLI

A Node.js CLI tool to integrate axesSense Cloud accessibility checks into your CI/CD pipeline.

## Prerequisites

- Node.js 18+
- An axesSense Cloud API Key

## Installation

1. Install dependencies:
   ```bash
   cd axes-cli
   npm install
   ```

2. (Optional) Create a `.env` file in `axes-cli/` with your API key:
   ```env
   AXES_API_KEY=your_actual_api_key_here
   ```

## Usage

Run the tool from the project root:

```bash
node axes-cli/check.js --file <path_to_pdf> [options]
```

### Options

| Option | Description | Default |
|--------|-------------|---------|
| `-f, --file` | Path to the PDF file to check | **Required** |
| `-k, --api-key` | API Key (overrides env var) | |
| `--base-url` | API base URL (overrides env var) | `https://api.axes4.com/sense/v2` |
| `-n, --name` | Job name for the report | `ci-job` |
| `--checksets` | Checks to run (csv: `pdfua`,`wcag2`) | `pdfua` |
| `--max-errors` | Fail build if errors > N | |
| `--max-warnings` | Fail build if warnings > N | |
| `--min-ua-index` | Fail build if PDF/UA Index < N | |
| `--json-out` | Path to save summary JSON | |
| `--details-out` | Path to save detailed JSON | |

### Examples

Note: This repo does not ship sample PDFs. Generate one locally if you need a quick test.

```bash
node axes-cli/gen_pdf.js
```

**Basic Check (Just print results):**
```bash
node axes-cli/check.js --file ./dist/document.pdf
```

**CI Gate (Fail if any errors OR UA Index < 100):**
```bash
node axes-cli/check.js \
  --file ./dist/document.pdf \
  --max-errors 0 \
  --min-ua-index 100 \
  --json-out ./reports/axes-summary.json
```

## On-Premise Usage

If you are running axesSense On-Prem, set the API base URL to your on‑prem instance and provide a valid API key issued by your installation. You can pass it via `--base-url` or `AXES_API_URL`.

```bash
AXES_API_URL="https://your-onprem-host/sense/v2" \
node axes-cli/check.js --file ./dist/document.pdf
```

On‑prem facts to keep in mind:
- axesSense On‑Prem runs as a local web API; you start it by running `A4.Sense.Api.OnPrem.exe` and stop it with `Ctrl+C`.
- The service is HTTPS‑only and requires a certificate configured on the server.
- Default port is `29376` and Swagger is available at `/swagger/index.html`.
- A valid license file (default `axesSense.lic` next to the EXE) is required.
- .NET 8 Hosting Bundle is required.

For installation and operation details, follow the axes4 on‑prem guide:

```text
https://support.axes4.com/hc/en-us/articles/26258930949906-Installation-and-operation-of-axesSense-On-Prem
```

## Disclaimer

This project is not affiliated with or endorsed by axes4. Users must obtain their own API key from axes4 or their on‑prem installation.

## Exit Codes

- `0`: Success (Gate passed)
- `1`: System/API Error
- `2`: Accessibility Gate Failed

## Artifacts

The tool can output JSON reports for your CI pipeline to consume or archive.
