const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const PDF_DIR = path.resolve('../pdfs');
const CLI_SCRIPT = path.resolve('check.js');
const OUTPUT_JSON = 'benchmark_temp.json';

// Load .env from root
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const API_KEY = process.env.AXES_API_KEY || process.env.API_KEY;

if (!API_KEY) {
    console.error("Error: API_KEY not found in ../.env");
    process.exit(1);
}

const files = fs.readdirSync(PDF_DIR).filter(f => f.toLowerCase().endsWith('.pdf'));

console.log(`Found ${files.length} PDFs in ${PDF_DIR}`);
console.log('| File Name | Size (MB) | Time (s) | PDF/UA Index | Errors | Status |'); // Changed KB to MB for larger files
console.log('|---|---|---|---|---|---|');

files.forEach(file => {
    const filePath = path.join(PDF_DIR, file);
    const stat = fs.statSync(filePath);
    const sizeMB = (stat.size / (1024 * 1024)).toFixed(2);

    const start = Date.now();
    let status = 'PASS';
    let uaIndex = 'N/A';
    let errors = 'N/A';

    try {
        // Run CLI
        // Pass API Key explicitly
        execSync(`node "${CLI_SCRIPT}" --file "${filePath}" --json-out "${OUTPUT_JSON}" --api-key "${API_KEY}"`, {
            stdio: 'pipe',
            encoding: 'utf-8' // Capture output
        });

        // If we get here, exit code was 0 (Pass)
        status = 'PASS';
    } catch (err) {
        // Exit code non-zero
        if (err.status === 2) {
            status = 'GATE FAIL';
        } else {
            status = 'ERR (Run)';
            // console.error(err.stderr); // Debug if needed
        }
    }

    const duration = ((Date.now() - start) / 1000).toFixed(2);

    // Read JSON if it exists
    if (fs.existsSync(OUTPUT_JSON)) {
        try {
            const data = JSON.parse(fs.readFileSync(OUTPUT_JSON, 'utf8'));
            const report = data.summary || data.body || data;

            // Logic to find index safely
            uaIndex = report.reports?.[0]?.uaIndex
                ?? report.uaIndex
                ?? report.summary?.uaIndex // nested summary case
                ?? report.summary?.reports?.[0]?.uaIndex
                ?? 0;

            // Count errors safely
            let errorCount = 0;
            const issueSummary = report.issueSummaryV2
                || report.summary?.issueSummaryV2
                || (report.body ? report.body.issueSummaryV2 : null);

            if (issueSummary && Array.isArray(issueSummary)) {
                issueSummary.forEach(issue => {
                    if (issue.severityId === 0) errorCount += issue.count;
                    if (issue.severityId === -1) errorCount += issue.count;
                });
            } else if (report.reports && Array.isArray(report.reports)) {
                report.reports.forEach(r => {
                    if (r.report && r.report.value) {
                        errorCount += (r.report.value.errorCount || 0);
                        errorCount += (r.report.value.terminationCount || 0);
                    }
                });
            }
            errors = errorCount;

        } catch (e) {
            status = 'ERR (JSON)';
        }
        // Cleanup
        fs.unlinkSync(OUTPUT_JSON);
    } else if (status === 'PASS' || status === 'GATE FAIL') {
        // check.js might not write json if there was an error before option parsing? 
        // But here we rely on it.
    }

    console.log(`| ${file} | ${sizeMB} | ${duration} | ${uaIndex} | ${errors} | ${status} |`);
});
