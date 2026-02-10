#!/usr/bin/env node

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');
const { program } = require('commander');

// CLI Configuration
program
  .name('axessense-check')
  .description('CLI for axesSense Cloud accessibility checks')
  .requiredOption('-f, --file <path>', 'PDF file to check')
  .option('-k, --api-key <key>', 'axesSense API Key (or set AXES_API_KEY env var)')
  .option('--base-url <url>', 'axesSense API base URL (or set AXES_API_URL env var)')
  .option('-n, --name <string>', 'Job name', 'ci-job')
  .option('-c, --checksets <items>', 'Comma-separated checksets (pdfua, wcag2)', 'pdfua')
  .option('--max-errors <n>', 'Fail if errors > n', parseInt)
  .option('--max-warnings <n>', 'Fail if warnings > n', parseInt)
  .option('--min-ua-index <n>', 'Fail if PDF/UA index < n', parseInt)
  .option('--json-out <path>', 'Save summary JSON to path')
  .option('--details-out <path>', 'Save detailed report JSON to path')
  .parse(process.argv);

const options = program.opts();

// Configuration validation
const apiKey = options.apiKey || process.env.AXES_API_KEY || process.env.API_KEY;
if (!apiKey) {
  console.error('Error: API key is required via --api-key or AXES_API_KEY env var');
  process.exit(1);
}

const AXES_API_URL = options.baseUrl || process.env.AXES_API_URL || 'https://api.axes4.com/sense/v2';
const POLLING_INTERVAL_MS = 2000;
const MAX_POLLING_ATTEMPTS = 60; // 2 minutes timeout

const apiClient = axios.create({
  baseURL: AXES_API_URL,
  headers: {
    'api-key': apiKey
  },
  maxBodyLength: Infinity,
  maxContentLength: Infinity
});

// Helper to delay
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  try {
    const filePath = path.resolve(options.file);
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    console.log(`Uploading ${filePath} to axesSense Cloud...`);

    // 1. Create Job
    const formData = new FormData();
    // Note: axesSense expects binary body or specific handling. 
    // "Request body: Raw PDF binary" according to Project.md
    // So we don't use FormData for the file content itself if it's a direct binary upload?
    // Project.md says: POST ... --data-binary "@example.pdf" -H "Content-Type: application/octet-stream"
    // So we stream the file directly.

    const fileStream = fs.createReadStream(filePath);
    const stat = fs.statSync(filePath);

    // Build query params
    const checksets = options.checksets.split(',').map(s => s.trim());
    const queryParams = new URLSearchParams();
    queryParams.append('name', options.name);
    checksets.forEach(cs => queryParams.append('checksets', cs));

    const uploadResponse = await apiClient.post(`/jobs?${queryParams.toString()}`, fileStream, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': stat.size
      }
    });

    const responseData = uploadResponse.data;

    // Check if result is returned immediately (Synchronous)
    if (responseData.summary || responseData.reports) {
      console.log('Job completed synchronously.');
      await processResults(responseData);
      return;
    }

    // Check if result is wrapped in 'body'
    if (responseData.body && responseData.version) {
      console.log('Job completed synchronously (wrapped response).');
      await processResults(responseData.body);
      return;
    }

    const jobId = responseData.jobId;
    if (!jobId) {
      console.error('Unexpected response format:', JSON.stringify(responseData, null, 2));
      throw new Error('No jobId and no report in response');
    }

    console.log(`Job started: ${jobId}`);

    // 2. Poll for Completion
    let summary = null;
    let attempts = 0;

    process.stdout.write('Waiting for results');

    while (attempts < MAX_POLLING_ATTEMPTS) {
      await delay(POLLING_INTERVAL_MS);
      process.stdout.write('.');
      attempts++;

      try {
        const summaryResponse = await apiClient.get(`/jobs/${jobId}/report/summary`);
        summary = summaryResponse.data;
        console.log('\nProcessing complete!');
        break;
      } catch (error) {
        if (error.response && error.response.status === 404) {
          continue;
        } else if (error.response && error.response.status === 202) {
          continue;
        } else {
          console.error('\nError polling job:', error.message);
          if (attempts > 5) throw error;
        }
      }
    }

    if (!summary) {
      throw new Error('\nTimeout waiting for job completion');
    }

    // Fetch details if requested (and not already in summary)
    if (options.detailsOut) {
      console.log('Fetching detailed report...');
      const detailsResponse = await apiClient.get(`/jobs/${jobId}/report/details`);
      await processResults(detailsResponse.data);
    } else {
      await processResults(summary);
    }
  } catch (err) {
    if (err.response) {
      console.error(`API Error: ${err.response.status} ${err.response.statusText}`);
      console.error(JSON.stringify(err.response.data, null, 2));
    } else {
      console.error(`Error: ${err.message}`);
    }
    process.exit(1);
  }
}

async function processResults(data) {
  // 3. Output Results
  if (options.jsonOut) {
    fs.writeFileSync(options.jsonOut, JSON.stringify(data, null, 2));
    console.log(`Summary saved to ${options.jsonOut}`);
  }

  if (options.detailsOut && !options.jsonOut) {
    fs.writeFileSync(options.detailsOut, JSON.stringify(data, null, 2));
    console.log(`Details saved to ${options.detailsOut}`);
  }

  // 4. Evaluate Gate
  const uaIndex = data.summary?.reports?.[0]?.uaIndex
    ?? data.summary?.uaIndex
    ?? data.reports?.[0]?.uaIndex
    ?? 0;

  let errorCount = 0;
  let warningCount = 0;

  // Handle different nesting of issueSummaryV2
  // Sync response: data.issueSummaryV2 might be directly there or in data.summary
  const issueSummary = data.summary?.issueSummaryV2 || data.issueSummaryV2;

  if (issueSummary && Array.isArray(issueSummary)) {
    issueSummary.forEach(issue => {
      if (issue.severityId === 0) errorCount += issue.count;
      if (issue.severityId === 1) warningCount += issue.count;
      if (issue.severityId === -1) {
        console.error("Critical: Check terminated for some rules.");
        errorCount += issue.count;
      }
    });
  } else if (data.reports && Array.isArray(data.reports)) {
    // Fallback: use top-level report counts
    data.reports.forEach(r => {
      if (r.report && r.report.value) {
        errorCount += (r.report.value.errorCount || 0);
        warningCount += (r.report.value.warningCount || 0);
        errorCount += (r.report.value.terminationCount || 0);
      }
    });
  }

  console.log('\n--- Accessibility Report ---');
  console.log(`PDF/UA Index: ${uaIndex}/100`);
  console.log(`Errors:       ${errorCount}`);
  console.log(`Warnings:     ${warningCount}`);

  let failed = false;

  if (options.minUaIndex !== undefined && uaIndex < options.minUaIndex) {
    console.error(`FAIL: PDF/UA Index ${uaIndex} < minimum ${options.minUaIndex}`);
    failed = true;
  }
  if (options.maxErrors !== undefined && errorCount > options.maxErrors) {
    console.error(`FAIL: Errors ${errorCount} > maximum ${options.maxErrors}`);
    failed = true;
  }
  if (options.maxWarnings !== undefined && warningCount > options.maxWarnings) {
    console.error(`FAIL: Warnings ${warningCount} > maximum ${options.maxWarnings}`);
    failed = true;
  }

  if (failed) {
    console.log('Gate Failed.');
    process.exit(2);
  } else {
    console.log('Gate Passed.');
    process.exit(0);
  }
}


main();
