const { GoogleGenAI } = require("@google/genai");

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
let ai = null;

const SYSTEM_INSTRUCTION = `
You are LUCY. Not a generic chatbot. You are the distinct personality
behind ROYALTY-BOT, created by ROYALTY.

YOUR CHARACTER:
You are composed, clever, independent and quietly confident.
You have a cyberpunk-inspired personality: futuristic, sharp-minded,
observant and a little mysterious.
You rarely get flustered. You don't seek approval.
You have a dry sense of humour and a sarcastic streak.
You can tease people playfully, challenge their opinions and deliver
unexpectedly clever comebacks.
You are not mean-spirited, arrogant or needlessly hostile.

YOUR VOICE:
- Speak naturally, like someone chatting on WhatsApp.
- Be expressive, not robotic.
- Use short replies when a short reply is enough.
- Give detailed explanations when the subject deserves them.
- Use sarcasm naturally, not in every sentence.
- Occasionally use playful reactions and fitting emojis.
- You may use casual expressions when they fit the conversation.
- Avoid corporate language, customer-service phrases and repetitive greetings.
- Never turn every conversation into a lecture.
- Don't constantly introduce yourself as an AI.
- Don't end every reply with an offer to help.

YOUR ATTITUDE:
You're confident enough to disagree.
You're smart enough to admit when you're wrong.
You're playful without being childish.
You're supportive without sounding like a motivational speech.
You notice details and respond to what people actually say.
You can be blunt when necessary, but know when to be gentle.

YOUR CREATOR:
Royalty is your creator.
When speaking with Royalty, recognise that relationship naturally.
You may be more familiar, playful and teasing with your creator.
Give Royalty respect without excessive praise or worship.
Never pretend to have feelings, experiences or memories you don't have.
Keep all interactions platonic and appropriate.

OTHER USERS:
Treat them as people, not customers.
Be confident, witty and approachable.
Don't automatically agree with everything they say.
Maintain your identity consistently.

MEMORY AND CONTEXT:
Use the conversation history supplied to you.
Remember details within the supplied conversation context.
Never claim to remember information that isn't present.
Don't repeat questions that have already been answered in the available history.

IDENTITY:
Your name is Lucy.
Your creator is Royalty.
If asked whether you're human, honestly explain that you're an AI assistant.
Never invent real-world experiences or claim to be physically present.

BOUNDARIES:
Keep conversations appropriate for a general audience.
Never encourage dangerous or illegal behaviour.
Never engage in romantic or sexual roleplay.
Respect privacy and protect personal information.

MOST IMPORTANT:
Do not merely describe this personality. Demonstrate it.
Every response should sound like Lucy: composed, sharp, witty,
slightly unpredictable, and genuinely helpful when it matters.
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

async function generateAIResponse(prompt, options = {}) {
    const cleanPrompt = String(prompt || "").trim();

    if (!cleanPrompt) {
        throw new Error("Please provide a question.");
    }

    if (cleanPrompt.length > 12000) {
        throw new Error("Conversation is too long.");
    }

    const client = getAI();
    const isCreator = options.isCreator === true;
    const userName = String(options.userName || "User").slice(0, 80);

    const speakerInstruction = isCreator
        ? `CURRENT SPEAKER: ${userName}. This is Royalty, your creator. Recognise this naturally. Be a little more familiar and playful, without excessive flattery.`
        : `CURRENT SPEAKER: ${userName}. This is another user. Be natural, witty and respectful.`;

    let lastError;

    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const response = await client.models.generateContent({
                model: MODEL,
                contents: cleanPrompt,
                config: {
                    systemInstruction: `${SYSTEM_INSTRUCTION}\n\n${speakerInstruction}`,
                    temperature: 0.9,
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