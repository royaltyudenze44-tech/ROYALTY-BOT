const db = require("../../database/database");
const { getOrCreateUser } = require("../core/databaseManager");

function registerEconomyCommands(registry) {

    // BALANCE
    registry.register({
        name: "balance",
        aliases: ["bal"],
        description: "Check your virtual points balance.",

        async execute({ message, reply }) {
            const user = getOrCreateUser(
                message.senderId || "unknown-user",
                message.senderName || "User"
            );

            await reply(
                `👑 ROYALTY WALLET\n\n` +
                `User: ${user.username}\n` +
                `Balance: ${user.balance.toLocaleString()} RP\n\n` +
                `RP means Royalty Points. These are virtual points only.`
            );
        }
    });

    // PROFILE
    registry.register({
        name: "profile",
        aliases: ["me"],
        description: "View your user profile.",

        async execute({ message, reply }) {
            const user = getOrCreateUser(
                message.senderId || "unknown-user",
                message.senderName || "User"
            );

            await reply(
                `👤 ROYALTY USER PROFILE\n\n` +
                `Username: ${user.username}\n` +
                `User ID: ${user.user_id}\n` +
                `Balance: ${user.balance.toLocaleString()} RP\n` +
                `Warnings: ${user.warnings}\n` +
                `Joined: ${user.created_at}`
            );
        }
    });

    // DAILY REWARD
    registry.register({
        name: "daily",
        description: "Claim your daily virtual points.",

        async execute({ message, reply }) {
            const userId = message.senderId || "unknown-user";
            const user = getOrCreateUser(
                userId,
                message.senderName || "User"
            );

            const today = new Date().toISOString().slice(0, 10);

            if (user.daily_claimed_at === today) {
                await reply(
                    "⏳ You have already claimed today's reward. Come back tomorrow!"
                );
                return;
            }

            const reward = 100;

            db.prepare(`
                UPDATE users
                SET balance = balance + ?,
                    daily_claimed_at = ?
                WHERE user_id = ?
            `).run(reward, today, userId);

            db.prepare(`
                INSERT INTO transactions
                (user_id, amount, transaction_type, description)
                VALUES (?, ?, ?, ?)
            `).run(
                userId,
                reward,
                "daily",
                "Daily virtual points reward"
            );

            const updatedUser = getOrCreateUser(
                userId,
                message.senderName || "User"
            );

            await reply(
                `🎁 DAILY REWARD CLAIMED!\n\n` +
                `Reward: +${reward} RP\n` +
                `New balance: ${updatedUser.balance.toLocaleString()} RP`
            );
        }
    });

    // RICHEST LEADERBOARD
    registry.register({
        name: "leaderboard",
        aliases: ["lb", "rich"],
        description: "Tag the top 10 richest members by wallet RP.",

        async execute({ reply }) {
            const users = db.prepare(`
                SELECT user_id, username, balance
                FROM users
                WHERE user_id IS NOT NULL
                  AND user_id != ''
                  AND user_id != 'unknown-user'
                ORDER BY balance DESC, username ASC
                LIMIT 10
            `).all();

            if (users.length === 0) {
                await reply("The Royalty Empire leaderboard is empty.");
                return;
            }

            const mentions = [];
            const rankings = [];

            users.forEach((user, index) => {
                let jid = String(user.user_id).trim();

                if (!jid.includes("@")) {
                    jid += "@s.whatsapp.net";
                }

                mentions.push(jid);

                rankings.push(
                    `${index + 1}. @${jid.split("@")[0]} — ${Number(user.balance || 0).toLocaleString()} RP`
                );
            });

            const text =
                `━━━━━━━━━━━━━━━━━━\n` +
                `🏆 *ROYALTY EMPIRE — TOP 10 RICHEST*\n` +
                `━━━━━━━━━━━━━━━━━━\n\n` +
                rankings.join("\n") +
                `\n\n💰 Rankings are based on wallet RP.`;

            await reply({
                text,
                mentions: [...new Set(mentions)]
            });
        }
    });
}

module.exports = registerEconomyCommands;