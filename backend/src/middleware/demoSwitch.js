// backend/src/middleware/demoSwitch.js
/**
 * Demo switch middleware.
 * If process.env.USE_DEMO === 'true', remap certain routes
 * to demo handlers to let the front-end keep using the same URLs.
 *
 * This does NOT remove or modify the original routes; it simply
 * short-circuits requests to demo controllers when the flag is enabled.
 */

const demoNamaste = require('../controllers/demo/demoNamaste.controller').ingestNamaste;
const demoIcd = require('../controllers/demo/demoIcd.controller').ingestIcd;
const demoConceptmap = require('../controllers/demo/demoConceptmap.controller').generateDemoConceptMap;

module.exports = function demoSwitch(req, res, next) {
  try {
    if (process.env.USE_DEMO !== 'true') return next();

    // Only remap POST endpoints (the ones used for ingest / run)
    if (req.method === 'POST') {
      if (req.path === '/namaste' || req.path === '/namaste/upload' || req.path === '/namaste/ingest') {
        return demoNamaste(req, res, next);
      }

      if (req.path === '/icd' || req.path === '/icd/fetch' || req.path === '/icd/ingest') {
        return demoIcd(req, res, next);
      }

      if (req.path === '/conceptmap' || req.path === '/conceptmap/run') {
        return demoConceptmap(req, res, next);
      }
    }

    // Otherwise let normal routes handle it
    return next();
  } catch (err) {
    return next(err);
  }
};
