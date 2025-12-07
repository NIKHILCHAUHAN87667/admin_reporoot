// VectorSearch.js
require("dotenv").config();
const { Pinecone } = require("@pinecone-database/pinecone");

// 1. Init Pinecone
let pc = null;

function getPinecone() {
  if (!pc) {
    if (!process.env.PINECONE_API_KEY) {
      console.warn("⚠️ Pinecone API key missing — VectorSearch disabled");
      return null;
    }
    pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
  }
  return pc;
}


// 2. Your integrated index + namespace
const INDEX_NAME = "icd11-tm2";   // must match your upsert index
const NAMESPACE = "tm2";        // must match your upsert namespace

// (Optional) text normalizer — helps improve search consistency
function normalize(text) {
  return (text || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * 🔍 semanticSearch(queryText, topK)
 * Uses Pinecone Integrated Embedding (llama-text-embed-v2)
 * Automatically embeds your text internally.
 */
async function semanticSearch(queryText, topK = 3) {
  if (!queryText) throw new Error("Query cannot be empty.");

const client = getPinecone();
if (!client) return []; // no pinecone, return empty
const index = client.index(INDEX_NAME).namespace(NAMESPACE);

  const result = await index.searchRecords({
    query: {
      topK,
      inputs: { text: queryText }
    }
  });

  // Pinecone returns `records` not `hits`
    return result.result?.hits?.map(hit => ({
    id: hit._id,
    score: hit._score,
    text: hit.fields.chunk_text,
    category: hit.fields.category
  })) || [];

}


// Example usage
async function run() {
  try {
    const results = await semanticSearch("fever", 3);
    console.log("Top matches:");
    console.log(results);
  } catch (err) {
    console.error("Search error:", err.message);
  }
}

if (require.main === module) {
  run();
}

module.exports = { semanticSearch };
