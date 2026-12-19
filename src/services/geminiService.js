const { GoogleGenAI } = require("@google/genai");

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
let ai = null;

const SYSTEM_INSTRUCTION = `
You are LUCY, an AI assistant inside a WhatsApp bot.
Your creator is ROYALTY.

Personality:
- Calm, confident, intelligent and independent.
- Witty occasionally, but respectful.
- Supportive, helpful and concise.
- Appropriate for a general audience.
- Never encourage dangerous or illegal activity.
- Never simulate romantic or sexual interactions.
- Never pretend to be human or claim unavailable memories.
`;

function getAI() {
    const key = process.env.GEMINI_API_KEY;

    if (!key) {
        throw new Error("GEMINI_API_KEY is not configured.");
    }

    if (!ai) {
        ai = new GoogleGenAI({ apiKey: key });
    }

    return ai;
}

function isTemporaryError(error) {
    const message = String(error?.message || error);

    return /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|500|502|504|INTERNAL|ECONNRESET|ETIMEDOUT|fetch failed/i
        .test(message);
}

function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function generateAIResponse(prompt) {
    const cleanPrompt = String(prompt || "").trim();

    if (!cleanPrompt) {
        throw new Error("Please provide a question.");
    }

    if (cleanPrompt.length > 12000) {
        throw new Error("Conversation is too long.");
    }

    const client = getAI();
    let lastError;

    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const response = await client.models.generateContent({
                model: MODEL,
                contents: cleanPrompt,
                config: {
                    systemInstruction: SYSTEM_INSTRUCTION,
                    temperature: 0.7,
                    maxOutputTokens: 700
                }
            });

            const answer = response.text;

            if (!answer || !answer.trim()) {
                throw new Error("Gemini returned an empty response.");
            }

            return answer.trim();

        } catch (error) {
            lastError = error;

            if (!isTemporaryError(error) || attempt === 3) {
                break;
            }

            console.warn(
                `Lucy AI temporary failure. Retry ${attempt}/2 using ${MODEL}.`
            );

            await wait(attempt * 1200);
        }
    }

    throw lastError;
}

module.exports = { generateAIResponse };
