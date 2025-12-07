#!/usr/bin/env node
/**
 * CSVs → FHIR CodeSystem (NAMASTE)
 * DEMO VERSION: also writes CodeSystem into MongoDB (demo cluster).
 *
 * This file can be:
 *  - executed as a CLI: `node csvs_to_fhir_codesystems.js file1.csv file2.csv [--merge --merged-name name]`
 *  - required() as a module: `const { processFiles, buildCodeSystem } = require('./csvs_to_fhir_codesystems')`
 *
 * When required, it will NOT auto-run the CLI logic.
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { MongoClient } = require('mongodb');

//
// ----------------------------- Utility functions -----------------------------
//

function clean(s) {
  if (!s) return null;
  return String(s).trim().replace(/\s+/g, ' ') || null;
}

function buildCodeSystem(concepts, name) {
  const now = new Date().toISOString();

  return {
    resourceType: 'CodeSystem',
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    url: `http://example.org/fhir/CodeSystem/${name}`,
    version: now.split('T')[0],
    name: 'Namaste_codesystem',
    title: 'Namaste codesystem',
    status: 'active',
    content: 'complete',
    date: now,
    concept: concepts.map(c => {
      const entry = { code: c.code };
      if (c.display) entry.display = c.display;
      if (c.definition) entry.definition = c.definition;
      return entry;
    }),
    meta: {
      generatedAt: now,
      totalConcepts: concepts.length,
    },
  };
}

async function saveToMongoDemo(cs) {
  const mongoUri = process.env.MONGO_URI_DEMO;

  if (!mongoUri) {
    console.warn('⚠️ MONGO_URI_DEMO not set. Skipping Mongo DEMO write.');
    return;
  }

  const client = new MongoClient(mongoUri);

  try {
    await client.connect();
    const db = client.db(); // use DB from URI (e.g. demoDB)
    const coll = db.collection('NAMASTE_FHIR_CODESYSTEM_DEMO');

    await coll.replaceOne(
      { id: cs.id },
      cs,
      { upsert: true }
    );

    console.log('✅ Saved NAMASTE FHIR CodeSystem to Mongo (DEMO) -> collection NAMASTE_FHIR_CODESYSTEM_DEMO');
  } catch (err) {
    console.error('❌ Failed to write CodeSystem to Mongo (DEMO):', err.message);
  } finally {
    try { await client.close(); } catch (e) {}
  }
}

function processCsv(filePath) {
  return new Promise((resolve, reject) => {
    const results = [];
    const report = {
      file: filePath,
      rows_total: 0,
      rows_skipped: 0,
      missing_code_rows: [],
      missing_display_rows: [],
      missing_definition_rows: [],
      duplicates: [],
    };

    const seen = new Map();

    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', row => {
        report.rows_total++;

        const key = name => Object.keys(row).find(h => h.toLowerCase() === name.toLowerCase());

        const code = clean(row[key('NAMC_code')]) || clean(row[key('NUMC_CODE')]);
        const display = clean(row[key('NAMC_term')]) || clean(row[key('NUMC_TERM')]);
        const definition = clean(row[key('Long_definition')]) || clean(row[key('Short_definition')]);

        // Skip if any of the three are missing
        if (!code || !display || !definition) {
          report.rows_skipped++;
          if (!code) report.missing_code_rows.push({ row: report.rows_total });
          if (!display) report.missing_display_rows.push({ row: report.rows_total, code });
          if (!definition) report.missing_definition_rows.push({ row: report.rows_total, code });
          return;
        }

        if (seen.has(code)) {
          report.rows_skipped++;
          report.duplicates.push({ row: report.rows_total, code });
          return;
        }

        seen.set(code, report.rows_total);

        results.push({ code, display, definition });
      })
      .on('end', () => resolve({ concepts: results, report }))
      .on('error', reject);
  });
}

//
// ----------------------------- Public API -----------------------------
//

/**
 * Process an array of CSV file paths into a FHIR CodeSystem and report.
 * @param {string[]} files - array of file paths
 * @param {Object} options - optional settings { mergedName: string }
 * @returns {Promise<{ codeSystem: Object, finalReport: Object }>}
 */
async function processFiles(files, options = {}) {
  const mergedName = options.mergedName || 'merged';

  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('No CSV files provided.');
  }

  const allConcepts = [];
  const finalReport = {
    input_files: files,
    files_processed: 0,
    merged_duplicates: [],
    per_file: [],
  };

  const globalSeen = new Set();

  for (const file of files) {
    if (!fs.existsSync(file)) {
      throw new Error(`FILE NOT FOUND: ${file}`);
    }

    console.log('Reading:', file);
    const { concepts, report } = await processCsv(file);

    finalReport.per_file.push(report);

    for (const c of concepts) {
      if (globalSeen.has(c.code)) {
        finalReport.merged_duplicates.push(c.code);
        continue;
      }
      globalSeen.add(c.code);
      allConcepts.push(c);
    }

    finalReport.files_processed++;
  }

  const cs = buildCodeSystem(allConcepts, mergedName);

  // default behavior: write JSON outputs (non-destructive)
  const codesystemPath = `${mergedName}-codesystem.json`;
  const reportPath = `${mergedName}-report.json`;

  fs.writeFileSync(codesystemPath, JSON.stringify(cs, null, 2));
  fs.writeFileSync(reportPath, JSON.stringify(finalReport, null, 2));

  // Save to demo Mongo if configured
  try {
    await saveToMongoDemo(cs);
  } catch (err) {
    // already logged inside saveToMongoDemo
  }

  return {
    codeSystem: cs,
    finalReport,
    codesystemPath,
    reportPath,
  };
}

//
// Export functions for use when required()
//
module.exports = {
  processFiles,
  buildCodeSystem,
  saveToMongoDemo,
  processCsv, // exported for tests or advanced usage
};

//
// ----------------------------- CLI runner -----------------------------
// Only execute the CLI logic when the module is run directly from node.
// This prevents the script from auto-running when required().
//
if (require.main === module) {
  const args = process.argv.slice(2);

  let merge = false;
  let mergedName = 'merged';

  // collect only CSV files, ignore flags + values
  const files = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '--merge') {
      merge = true;
      continue;
    }

    if (arg === '--merged-name') {
      mergedName = args[i + 1] || mergedName;
      i++; // skip name
      continue;
    }

    if (!arg.startsWith('--')) {
      // treat as CSV file only
      files.push(arg);
    }
  }

  if (files.length === 0) {
    console.error('ERROR: No CSV files provided.');
    process.exit(1);
  }

  (async () => {
    try {
      const result = await processFiles(files, { mergedName });

      console.log('\n✔ DONE!');
      console.log(`Generated: ${result.codesystemPath}`);
      console.log(`Generated: ${result.reportPath}`);
      process.exit(0);
    } catch (err) {
      console.error('ERROR:', err.message || err);
      process.exit(1);
    }
  })();
}
