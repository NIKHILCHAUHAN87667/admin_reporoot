const fs = require('fs');
const csv = require('csv-parser');
const DemoNamaste = require('../../models/DemoNamaste.model');

/**
 * Helper: normalize header name (case-insensitive search)
 */
function findHeaderKey(row, name) {
  name = name.toLowerCase();
  return Object.keys(row).find(k => k && k.toLowerCase().includes(name));
}

/**
 * Parse CSV file and return concepts + report
 */
function parseCsvFile(filePath) {
  return new Promise((resolve, reject) => {
    const concepts = [];
    const report = {
      rows_total: 0,
      rows_skipped: 0,
      missing_code_rows: [],
      missing_display_rows: [],
      missing_definition_rows: [],
      duplicates: []
    };

    const seen = new Set();

    if (!fs.existsSync(filePath)) {
      return reject(new Error(`CSV not found at path: ${filePath}`));
    }

    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', row => {
        report.rows_total++;

        const codeKey = findHeaderKey(row, 'namc_code') || findHeaderKey(row, 'numc_code') || findHeaderKey(row, 'code');
        const displayKey = findHeaderKey(row, 'namc_term') || findHeaderKey(row, 'numc_term') || findHeaderKey(row, 'term') || findHeaderKey(row, 'display');
        const defKey = findHeaderKey(row, 'long_definition') || findHeaderKey(row, 'short_definition') || findHeaderKey(row, 'definition') || findHeaderKey(row, 'desc');

        const code = codeKey ? String((row[codeKey] || '').trim()) : null;
        const display = displayKey ? String((row[displayKey] || '').trim()) : null;
        const definition = defKey ? String((row[defKey] || '').trim()) : null;

        if (!code || !display || !definition) {
          report.rows_skipped++;
          if (!code) report.missing_code_rows.push(report.rows_total);
          if (!display) report.missing_display_rows.push({ row: report.rows_total, code });
          if (!definition) report.missing_definition_rows.push({ row: report.rows_total, code });
          return;
        }

        if (seen.has(code)) {
          report.rows_skipped++;
          report.duplicates.push({ row: report.rows_total, code });
          return;
        }

        seen.add(code);

        concepts.push({ code, display, definition, raw: row });
      })
      .on('end', () => resolve({ concepts, report }))
      .on('error', err => reject(err));
  });
}

/**
 * Controller: ingestNamaste
 * Body: { csvPath: "C:\\path\\file.csv", systemVersion?: "demo-v1" }
 */
exports.ingestNamaste = async (req, res) => {
  try {
    const { csvPath, systemVersion = `demo-${new Date().toISOString().slice(0,10)}` } = req.body || {};

    if (!csvPath) {
      return res.status(400).json({ success: false, error: 'csvPath is required in body' });
    }

    // Parse CSV
    const { concepts, report } = await parseCsvFile(csvPath);

    if (!concepts.length) {
      return res.status(400).json({ success: false, message: 'No valid rows parsed from CSV', report });
    }

    // Prepare bulk ops to upsert by code + systemVersion
    const ops = concepts.map(c => ({
      updateOne: {
        filter: { code: c.code, systemVersion },
        update: {
          $set: {
            code: c.code,
            display: c.display,
            definition: c.definition,
            systemVersion,
            raw: c.raw
          }
        },
        upsert: true
      }
    }));

    // Execute bulkWrite
    const result = await DemoNamaste.bulkWrite(ops);

    const inserted = result.upsertedCount || 0;
    const modified = result.modifiedCount || 0;

    return res.json({
      success: true,
      message: 'NAMASTE CSV ingested to DEMO collection',
      counts: {
        parsed: concepts.length,
        upserted: inserted,
        modified: modified
      },
      report
    });
  } catch (err) {
    console.error('ingestNamaste error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
};
