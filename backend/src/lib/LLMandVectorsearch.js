require("dotenv").config();
const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-pro" });

async function llmPickBestCandidate(originalQuery, candidates) {
  if (!candidates || candidates.length === 0) {
    return null;
  }

  const candidateList = candidates
    .map(
      (c, i) =>
        `${i + 1}) code:${c.id} | score:${c.score?.toFixed(3)} | text:${c.text}`
    )
    .join("\n");

  const prompt = `You are a clinical adjudicator. Given a user query and a list of candidate medical conditions, select the SINGLE best match. Return ONLY the candidate number or code.

User Query: "${originalQuery}"

Candidates:
${candidateList}

Return ONLY the best candidate number or code.`;

  try {
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const reply = response.text().trim();

    const n = parseInt(reply);
    if (!isNaN(n) && n >= 1 && n <= candidates.length) {
      return candidates[n - 1];
    }

    const cleaned = reply.toLowerCase().replace(/[^a-z0-9]/g, "");
    const codeMatch = candidates.find(
      (c) => c.id.toLowerCase().replace(/[^a-z0-9]/g, "") === cleaned
    );
    if (codeMatch) return codeMatch;

    return candidates.sort((a, b) => (b.score || 0) - (a.score || 0))[0];
    
  } catch (error) {
    console.error("Gemini API Error:", error.message);
    return candidates.sort((a, b) => (b.score || 0) - (a.score || 0))[0];
  }
}

module.exports = { llmPickBestCandidate };