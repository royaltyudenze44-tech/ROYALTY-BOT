const db = require("../../database/database");
const { generateAIResponse } = require("../services/geminiService");

const HISTORY_LIMIT = 24;
const MESSAGE_LIMIT = 4000;

db.exec(`
    CREATE TABLE IF NOT EXISTS chatbot_settings (
        chat_id TEXT PRIMARY KEY,
        enabled INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS chatbot_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        chat_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_chatbot_history_lookup
    ON chatbot_history(chat_id, user_id, id);
`);

const getSetting = db.prepare(
    "SELECT enabled FROM chatbot_settings WHERE chat_id = ?"
);

const saveSetting = db.prepare(`
    INSERT INTO chatbot_settings (chat_id, enabled, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(chat_id) DO UPDATE SET
        enabled = excluded.enabled,
        updated_at = CURRENT_TIMESTAMP
`);

const getHistory = db.prepare(`
    SELECT role, content FROM chatbot_history
    WHERE chat_id = ? AND user_id = ?
    ORDER BY id DESC LIMIT ?
`);

const saveHistory = db.prepare(`
    INSERT INTO chatbot_history (chat_id, user_id, role, content)
    VALUES (?, ?, ?, ?)
`);

const trimHistory = db.prepare(`
    DELETE FROM chatbot_history
    WHERE chat_id = ? AND user_id = ?
    AND id NOT IN (
        SELECT id FROM chatbot_history
        WHERE chat_id = ? AND user_id = ?
        ORDER BY id DESC LIMIT ?
    )
`);

function cleanNumber(value) {
    return String(value || "").replace(/\D/g, "");
}

function isOwner(message) {
    if (message?.isBotOwner === true) return true;

    const owner = cleanNumber(process.env.OWNER_NUMBER);
    const sender = cleanNumber(
        message.senderPhoneNumber || message.senderId
    );
    return Boolean(owner && sender && owner === sender);
}

function isEnabled(chatId) {
    const row = getSetting.get(chatId);
    return Boolean(row && row.enabled === 1);
}

function registerChatbotCommands(registry) {
    registry.register({
        name: "chatbot",
        description: "Enable, disable or check Lucy chatbot status.",

        async execute({ args, message, reply, isOwner }) {
            const action = String(args[0] || "status").toLowerCase();
            const chatId = message.isGroup
                ? message.groupId
                : message.senderId;

            if (!chatId) {
                await reply("Could not identify this chat.");
                return;
            }

            if (!message.isGroup && !isOwner) {
                await reply("Private chatbot controls are reserved for the bot owner.");
                return;
            }

            if (message.isGroup && !isOwner && !message.senderIsAdmin) {
                await reply("Only group administrators or the bot owner can change chatbot settings.");
                return;
            }

            if (action === "on" || action === "off") {
                saveSetting.run(chatId, action === "on" ? 1 : 0);
                await reply(`Lucy chatbot is now ${action.toUpperCase()} in this chat.`);
                return;
            }

            if (action === "status") {
                await reply(`Lucy chatbot: ${isEnabled(chatId) ? "ON" : "OFF"}`);
                return;
            }

            await reply("Usage: .chatbot on | off | status");
        }
    });
}

async function handleChatbotMessage(message, reply) {
    if (!message || !message.text || !message.senderId) return false;

    const chatId = message.isGroup ? message.groupId : message.senderId;
    if (!chatId || !isEnabled(chatId)) return false;
    if (!message.isGroup && !isOwner(message)) return false;

    if (message.isGroup &&
        !message.isBotMentioned &&
        !message.isReplyToBot) {
        return false;
    }

    const userText = String(message.text).trim();
    if (!userText) return false;

    if (userText.length > MESSAGE_LIMIT) {
        await reply("That message is too long. Please shorten it.");
        return true;
    }

    try {
        const history = getHistory.all(
            chatId,
            message.senderId,
            HISTORY_LIMIT
        ).reverse();

        const transcript = history.map(item =>
            `${item.role === "user" ? "User" : "Lucy"}: ${item.content}`
        ).join("\n");

        const prompt = [
            transcript,
            `User (${message.senderName || "User"}): ${userText}`,
            "Lucy:"
        ].filter(Boolean).join("\n\n");

        const answer = await generateAIResponse(prompt, {
            isCreator: isOwner(message),
            userName: message.senderName || "User"
        });

        saveHistory.run(chatId, message.senderId, "user", userText);
        saveHistory.run(chatId, message.senderId, "assistant", answer);

        trimHistory.run(
            chatId, message.senderId,
            chatId, message.senderId,
            HISTORY_LIMIT
        );

        await reply(answer);
        return true;
    } catch (error) {
        console.error("Lucy chatbot error:", error.message);

        await reply(
            error.message.includes("GEMINI_API_KEY")
                ? "Lucy AI is not configured yet. Other bot features remain available."
                : "Lucy is having trouble responding right now. Please try again later."
        );

        return true;
    }
}

module.exports = {
    registerChatbotCommands,
    handleChatbotMessage
};