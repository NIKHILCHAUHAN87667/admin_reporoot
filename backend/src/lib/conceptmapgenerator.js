require("dotenv").config();

const { semanticSearch } = require("./VectorSearch");
const { llmPickBestCandidate } = require("./LLMandVectorsearch"); // Fixed function name
const computeSimilarity = require("./similarity");

// Logistic scaling function for fallback
function scaleConfidence(cosineScore) {
  const k = 10;
  const midpoint = 0.40;
  const logistic = 1 / (1 + Math.exp(-k * (cosineScore - midpoint)));
  return Number((logistic * 100).toFixed(2));
}

/**
 * Check if concept mapping already exists and return progress
 */
async function getMappingProgress(db, totalConcepts) {
  const conceptMapColl = db.collection("conceptmaps"); // CHANGED: Your collection name
  const existingMap = await conceptMapColl.findOne({ id: "namaste-to-icd11tm2-auto" });
  
  if (!existingMap || !existingMap.group || !existingMap.group[0] || !existingMap.group[0].element) {
    return { mappedConcepts: 0, progress: 0, existingElements: [] };
  }
  
  const mappedConcepts = existingMap.group[0].element.length;
  const progress = (mappedConcepts / totalConcepts) * 100;
  
  return {
    mappedConcepts,
    progress: Math.round(progress),
    existingElements: existingMap.group[0].element
  };
}

/**
 * Update existing concept map with new mappings
 */
async function updateConceptMap(db, newElements, totalConcepts) {
  const conceptMapColl = db.collection("conceptmaps"); // CHANGED: Your collection name
  
  const conceptMap = {
    resourceType: "ConceptMap",
    id: "namaste-to-icd11tm2-auto",
    status: "active",
    version: new Date().toISOString().split("T")[0],
    name: "NamasteToICD11TM2Auto",
    title: "Auto-Generated NAMASTE → ICD-11 TM2 ConceptMap",
    description: "Generated using Pinecone semantic search + LLM fallback + logistic confidence scoring.",
    sourceUri: "https://purl.org/ayush/namaste",
    targetUri: "http://id.who.int/icd11/tm2",
    group: [
      {
        source: "https://purl.org/ayush/namaste",
        target: "http://id.who.int/icd11/tm2",
        element: newElements
      }
    ],
    meta: {
      lastUpdated: new Date().toISOString(),
      totalConcepts: totalConcepts,
      mappedConcepts: newElements.length,
      progress: Math.round((newElements.length / totalConcepts) * 100)
    }
  };

  await conceptMapColl.updateOne(
    { id: "namaste-to-icd11tm2-auto" },
    { $set: conceptMap },
    { upsert: true }
  );

  return conceptMap;
}

/**
 * Generate concept map with incremental updates and progress tracking
 */
async function generateConceptMap(db) {
  console.log("🚀 Generating ConceptMap (NAMASTE → ICD-11 TM2)…");

  // CHANGED: Your collection names
  const namasteColl = db.collection("namasteraws");  // NAMASTE data
  // ICD data is not needed here - vector search gets it from Pinecone
  
  const codeSystem = await namasteColl.findOne({});
  if (!codeSystem || !Array.isArray(codeSystem.concept)) {
    throw new Error("❌ NAMASTE data missing or malformed in namasteraws collection.");
  }

  const concepts = codeSystem.concept;
  console.log(`📦 Loaded ${concepts.length} NAMASTE concepts`);

  const progress = await getMappingProgress(db, concepts.length);
  console.log(`📊 Current progress: ${progress.mappedConcepts}/${concepts.length} concepts mapped (${progress.progress}%)`);

  const startIndex = progress.mappedConcepts;
  const elements = progress.existingElements;

  console.log(`🔄 Resuming from concept ${startIndex + 1}/${concepts.length}`);

  for (let i = startIndex; i < concepts.length; i++) {
    const c = concepts[i];

    const text = `${c.display || ""}. ${c.definition || ""}`.trim();
    if (!text) {
      elements.push({
        code: c.code,
        display: c.display,
        target: []
      });
      continue;
    }

    console.log(`\n🔎 [${i + 1}/${concepts.length}] Mapping: ${c.code}`);

    try {
      const search = await semanticSearch(text, 5);

      if (!search || search.length === 0) {
        console.log("⚠️ No TM2 matches found");
        elements.push({
          code: c.code,
          display: c.display,
          target: []
        });
        
        await updateConceptMap(db, elements, concepts.length);
        continue;
      }

      let bestCandidate = search[0];

      const namasteDef = c.definition || "";
      const tm2Def = bestCandidate.text || "";

      let sim;
      try {
        sim = await computeSimilarity(namasteDef, tm2Def);
        console.log(`🧮 Initial semantic match: ${bestCandidate.id}, confidence=${sim.confidence}%`);
      } catch (error) {
        console.log(`❌ Similarity computation failed: ${error.message}`);
        const fallbackConfidence = Math.min(100, Math.max(0, Math.round(bestCandidate.score * 100)));
        sim = {
          cosine: bestCandidate.score,
          confidence: fallbackConfidence
        };
        console.log(`🧮 Using fallback confidence: ${bestCandidate.id}, confidence=${sim.confidence}%`);
      }

      if (sim.confidence < 70) {
        console.log("🤖 LLM adjudication triggered (<70% confidence)");

        // CHANGED: Fixed function name
        const llmPick = await llmPickBestCandidate(text, search);
        if (llmPick) {
          bestCandidate = llmPick;

          const tm2Def2 = llmPick.text || "";
          try {
            sim = await computeSimilarity(namasteDef, tm2Def2);
          } catch (error) {
            const fallbackConfidence = Math.min(100, Math.max(0, Math.round(llmPick.score * 100)));
            sim = {
              cosine: llmPick.score,
              confidence: fallbackConfidence
            };
          }
        }
      }

      console.log(`✨ FINAL MATCH = ${bestCandidate.id} (confidence=${sim.confidence}%, cosine=${(sim.cosine || 0).toFixed(3)})`);

      let targetDisplay = bestCandidate.id;
      if (bestCandidate.text) {
        const conditionMatch = bestCandidate.text.match(/Condition: ([^\.]+)/);
        if (conditionMatch) {
          targetDisplay = conditionMatch[1].trim();
        } else if (bestCandidate.text.includes('.')) {
          targetDisplay = bestCandidate.text.split('.')[0].trim();
        }
      }

      elements.push({
        code: c.code,
        display: c.display,
        target: [
          {
            code: bestCandidate.id,
            display: targetDisplay,
            equivalence: sim.confidence >= 85 ? "equivalent"
                       : sim.confidence >= 60 ? "related"
                       : "wider",
            confidence: sim.confidence,
            comment: `auto-mapped; cosine=${(sim.cosine || bestCandidate.score || 0).toFixed(3)}`
          }
        ]
      });

    } catch (error) {
      console.error(`❌ Error mapping concept ${c.code}:`, error.message);
      elements.push({
        code: c.code,
        display: c.display,
        target: []
      });
    }

    if ((i + 1) % 10 === 0 || i === concepts.length - 1) {
      const currentProgress = Math.round(((i + 1) / concepts.length) * 100);
      console.log(`\n📈 Progress: ${i + 1}/${concepts.length} (${currentProgress}%) - Saving to database...`);
      
      await updateConceptMap(db, elements, concepts.length);
      console.log(`💾 Saved ${i + 1} mappings to conceptmaps collection`);
    }
  }

  const finalConceptMap = await updateConceptMap(db, elements, concepts.length);
  
  console.log("\n🎉 ConceptMap generation completed successfully!");
  console.log(`🗂️  Saved ${elements.length} mappings in: conceptmaps collection`);
  console.log(`📊 Final progress: ${elements.length}/${concepts.length} (${Math.round((elements.length / concepts.length) * 100)}%)`);

  return finalConceptMap;
}

/**
 * Standalone function to check current mapping status
 */
async function checkMappingStatus(db) {
  const conceptMapColl = db.collection("conceptmaps"); // CHANGED: Your collection name
  const namasteColl = db.collection("namasteraws");    // CHANGED: Your collection name
  
  const codeSystem = await namasteColl.findOne({});
  if (!codeSystem || !Array.isArray(codeSystem.concept)) {
    throw new Error("❌ NAMASTE data missing or malformed.");
  }
  
  const totalConcepts = codeSystem.concept.length;
  const progress = await getMappingProgress(db, totalConcepts);
  
  console.log(`\n📊 Mapping Status:`);
  console.log(`   Total concepts: ${totalConcepts}`);
  console.log(`   Mapped concepts: ${progress.mappedConcepts}`);
  console.log(`   Progress: ${progress.progress}%`);
  console.log(`   Remaining: ${totalConcepts - progress.mappedConcepts}`);
  
  return progress;
}

// Export for backend controllers
module.exports = { generateConceptMap, checkMappingStatus };