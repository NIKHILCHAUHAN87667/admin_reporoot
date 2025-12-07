// safe similarity stub — no Pinecone, no auto-execution
require("dotenv").config();

/**
 * computeSimilarity(text1, text2)
 * - This safe stub does NOT initialize Pinecone (avoids missing API key / SDK mismatches)
 * - It DOES NOT run on import
 * - It returns a neutral similarity object so backend can run
 *
 * When you want full Pinecone functionality later:
 * - Remove this file, or replace with a Pinecone-enabled implementation
 * - Ensure PINECONE_API_KEY is set in .env
 */

async function computeSimilarity(text1, text2) {
  if (!text1 || !text2) {
    return { cosine: 0.0, confidence: 0 };
  }

  // Basic fallback: short heuristic based on token overlap
  try {
    const a = text1.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(Boolean);
    const b = text2.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(Boolean);

    if (a.length === 0 || b.length === 0) {
      return { cosine: 0.0, confidence: 0 };
    }

    const setA = new Set(a);
    const setB = new Set(b);
    let common = 0;
    for (const w of setA) if (setB.has(w)) common++;

    // Jaccard-like quick score
    const unionSize = new Set([...a, ...b]).size || 1;
    const jaccard = common / unionSize;

    // convert to a "confidence" percentage (simple scaling)
    const confidence = Math.min(100, Math.max(0, Math.round(jaccard * 100 * 1.2))); // scale a bit

    return {
      cosine: Number(jaccard.toFixed(4)),
      confidence
    };
  } catch (err) {
    return { cosine: 0.0, confidence: 0 };
  }
}

module.exports = computeSimilarity;
