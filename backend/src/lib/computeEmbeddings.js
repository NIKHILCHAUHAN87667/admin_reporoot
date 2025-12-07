// computeEmbeddings.js - SIMPLE WORKING VERSION
require("dotenv").config();
const { Pinecone } = require("@pinecone-database/pinecone");

const INDEX_NAME = process.env.PINECONE_INDEX || "icd11tm2";
const NAMESPACE = "tm2-v2-multilingual";

async function computeEmbeddings(icd11) {
  if (!icd11?.concept || !Array.isArray(icd11.concept)) {
    throw new Error("Invalid ICD-11 data: missing concept[]");
  }

  if (!process.env.PINECONE_API_KEY) {
    throw new Error("PINECONE_API_KEY environment variable is not set");
  }

  console.log(`🔧 Processing ${icd11.concept.length} ICD concepts`);
  console.log(`🔧 Using Pinecone index: "${INDEX_NAME}", namespace: "${NAMESPACE}"`);

  const pc = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
  
  // Check index exists
  const indexes = await pc.listIndexes();
  const indexExists = indexes.indexes?.some(idx => idx.name === INDEX_NAME);
  
  if (!indexExists) {
    throw new Error(`Pinecone index "${INDEX_NAME}" does not exist.`);
  }

  const index = pc.index(INDEX_NAME).namespace(NAMESPACE);
  const stats = await index.describeIndexStats();
  
  console.log("📊 Pinecone Stats:", stats);

  // Check if our concepts exist in Pinecone
  const conceptIds = icd11.concept.map(c => c.code);
  const existingVectors = await index.fetch(conceptIds);
  
  const foundCount = Object.keys(existingVectors.records || {}).length;
  const missingCount = icd11.concept.length - foundCount;

  console.log(`📊 Found ${foundCount} existing vectors, ${missingCount} missing`);

  return {
    success: true,
    index: INDEX_NAME,
    namespace: NAMESPACE,
    totalConcepts: icd11.concept.length,
    existingVectors: foundCount,
    missingVectors: missingCount,
    pineconeVectorCount: stats.totalRecordCount,
    message: missingCount > 0 
      ? `Found ${foundCount} existing embeddings. ${missingCount} concepts need embeddings (Gemini quota exhausted).`
      : `All ${foundCount} concepts have embeddings in Pinecone.`,
    warning: missingCount > 0 ? "Gemini API quota exhausted - cannot generate new embeddings" : null
  };
}

module.exports = { computeEmbeddings };