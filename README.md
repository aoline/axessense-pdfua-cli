# axesSense Cloud CLI

A Node.js CLI tool to integrate axesSense Cloud accessibility checks into your CI/CD pipeline.
Learn more about axesSense Cloud: [What is axesSense Cloud?](https://support.axes4.com/hc/en-us/articles/26256923356690-What-is-axesSense-Cloud)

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
| `-n, --name` | Job name for the report | `ci-job` |
| `--checksets` | Checks to run (csv: `pdfua`,`wcag2`) | `pdfua` |
| `--max-errors` | Fail build if errors > N | |
| `--max-warnings` | Fail build if warnings > N | |
| `--min-ua-index` | Fail build if PDF/UA Index < N | |
| `--json-out` | Path to save summary JSON | |
| `--details-out` | Path to save detailed JSON | |

### Examples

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

## Disclaimer

This project is not affiliated with or endorsed by axes4. Users must obtain their own API key from axes4 or their on‑prem installation.

## Support / Contact

API keys and service access are provided by axes4. Contact axes4 directly for account setup and credentials.

## Exit Codes

- `0`: Success (Gate passed)
- `1`: System/API Error
- `2`: Accessibility Gate Failed

## Artifacts

The tool can output JSON reports for your CI pipeline to consume or archive.
