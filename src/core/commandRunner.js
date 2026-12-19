
const db = require("../../database/database");
const { getOrCreateUser } = require("../core/databaseManager");

const HOUR = 60 * 60 * 1000;
const SHIFT_DURATION = 24 * HOUR;
const FIRST_HOUR = HOUR;

const DAILY_REWARD = 100;

// ========================================
// HELPERS
// ========================================

function formatTime(milliseconds) {
    const totalSeconds = Math.max(
        0,
        Math.ceil(milliseconds / 1000)
    );

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return `${hours}h ${minutes}m ${seconds}s`;
}

function getLeaderboard() {
    return db.prepare(`
        SELECT username, balance
        FROM users
        WHERE is_registered = 1
        ORDER BY balance DESC, username ASC
        LIMIT 10
    `).all();
}

function withTransaction(callback) {
    db.exec("BEGIN IMMEDIATE");

    try {
        const result = callback();
        db.exec("COMMIT");
        return result;
    } catch (error) {
        try {
            db.exec("ROLLBACK");
        } catch (rollbackError) {
            console.error("Transaction rollback error:", rollbackError);
        }

        throw error;
    }
}

// ========================================
// ECONOMY COMMAND REGISTRATION
// ========================================

function registerEconomyCommands(registry) {

    function getUserId(message) {
        return String(message.senderId || "").trim();
    }

    function getUser(message) {
        const userId = getUserId(message);

        if (!userId) {
            return null;
        }

        return getOrCreateUser(
            userId,
            message.senderName || "User"
        );
    }

    function getAmount(args) {
        const amountText = String(args?.[0] || "");

        if (!/^\d+$/.test(amountText)) {
            return null;
        }

        const amount = Number(amountText);

        if (!Number.isSafeInteger(amount) || amount <= 0) {
            return null;
        }

        return amount;
    }

    function walletMessage(user) {
        const wallet = Number(user.balance || 0);
        const bank = Number(user.bank_balance || 0);

        return (
            "━━━━━━━━━━━━━━━━━━\n" +
            "👑 *ROYALTY WALLET*\n" +
            "━━━━━━━━━━━━━━━━━━\n\n" +
            `👤 User: ${user.username}\n\n` +
            `💵 Wallet: ${wallet.toLocaleString()} RP\n` +
            `🏦 Bank: ${bank.toLocaleString()} RP\n` +
            `💰 Total: ${(wallet + bank).toLocaleString()} RP\n\n` +
            "✨ RP means Royalty Points.\n" +
            "_These are virtual points, not real money._"
        );
    }

    // ========================================
    // REGISTRATION
    // ========================================

    registry.register({
        name: "reg",
        aliases: ["register"],
        description: "Begin Royalty Community registration.",

        async execute({ message, reply }) {
            const userId = getUserId(message);

            if (!userId) {
                await reply("⚠️ Unable to identify your WhatsApp account.");
                return;
            }

            const user = getUser(message);

            if (!user) {
                await reply("Unable to load your account.");
                return;
            }

            if (user.is_registered) {
                await reply(
                    "✅ You are already registered in Royalty Community!\n\n" +
                    "Your economy account is active. Enjoy!"
                );
                return;
            }

            if (user.registration_status === "pending") {
                await reply(
                    "⏳ *YOUR REGISTRATION IS ALREADY PENDING!*\n\n" +
                    "👑 Welcome to Royalty Community!\n\n" +
                    "To confirm your registration, type:\n" +
                    "✅ *.accept* — Join the community economy\n" +
                    "❌ *.reject* — Decline registration"
                );
                return;
            }

            db.prepare(`
                UPDATE users
                SET registration_status = 'pending',
                    is_registered = 0
                WHERE user_id = ?
                  AND is_registered = 0
            `).run(userId);

            await reply(
                "━━━━━━━━━━━━━━━━━━\n" +
                "👑 *WELCOME TO ROYALTY COMMUNITY!*\n" +
                "━━━━━━━━━━━━━━━━━━\n\n" +
                "You're about to join our community economy!\n\n" +
                "🎮 Access virtual rewards.\n" +
                "💰 Build your wallet and bank.\n" +
                "⚒️ Work and earn Royalty Points.\n" +
                "🏆 Compete on the leaderboard.\n\n" +
                "Please confirm your choice:\n\n" +
                "✅ Type *.accept* to register.\n" +
                "❌ Type *.reject* to decline."
            );
        }
    });

    // ========================================
    // ACCEPT REGISTRATION
    // ========================================

    registry.register({
        name: "accept",
        description: "Accept your pending registration.",

        async execute({ message, reply }) {
            const userId = getUserId(message);

            if (!userId) {
                await reply("Unable to identify your account.");
                return;
            }

            getUser(message);

            const result = db.prepare(`
                UPDATE users
                SET is_registered = 1,
                    registration_status = 'accepted'
                WHERE user_id = ?
                  AND registration_status = 'pending'
                  AND is_registered = 0
            `).run(userId);

            if (Number(result.changes) !== 1) {
                const user = getUser(message);

                if (user && user.is_registered) {
                    await reply(
                        "✅ You are already a registered member of Royalty Community!"
                    );
                } else {
                    await reply(
                        "⚠️ You don't have a pending registration.\n\n" +
                        "Use *.reg* to begin registration."
                    );
                }

                return;
            }

            await reply(
                "━━━━━━━━━━━━━━━━━━\n" +
                "🎉 *REGISTRATION SUCCESSFUL!*\n" +
                "━━━━━━━━━━━━━━━━━━\n\n" +
                "👑 Welcome to Royalty Community!\n\n" +
                "💰 Your economy account is now active.\n" +
                "🎁 Claim your daily rewards.\n" +
                "⚒️ Start working and earning.\n" +
                "🏦 Access your wallet and bank.\n\n" +
                "📜 Type *.menu* to explore the commands.\n\n" +
                "_Enjoy your stay!_ ✨"
            );
        }
    });

    // ========================================
    // REJECT REGISTRATION
    // ========================================

    registry.register({
        name: "reject",
        description: "Decline Royalty Community registration.",

        async execute({ message, reply }) {
            const userId = getUserId(message);

            if (!userId) {
                await reply("Unable to identify your account.");
                return;
            }

            const result = db.prepare(`
                UPDATE users
                SET is_registered = 0,
                    registration_status = 'rejected'
                WHERE user_id = ?
                  AND registration_status = 'pending'
                  AND is_registered = 0
            `).run(userId);

            if (Number(result.changes) !== 1) {
                await reply(
                    "⚠️ You don't have a pending registration to reject.\n\n" +
                    "Use *.reg* to begin again."
                );
                return;
            }

            await reply(
                "━━━━━━━━━━━━━━━━━━\n" +
                "❌ *REGISTRATION REJECTED*\n" +
                "━━━━━━━━━━━━━━━━━━\n\n" +
                "Your registration request has been declined.\n\n" +
                "You can use *.reg* to begin again."
            );
        }
    });

    // ========================================
    // BALANCE
    // ========================================

    registry.register({
        name: "balance",
        aliases: ["bal"],
        description: "Check your virtual points balance.",
        economyOnly: true,

        async execute({ message, reply }) {
            const user = getUser(message);

            if (!user) {
                await reply("Unable to identify your account.");
                return;
            }

            await reply(walletMessage(user));
        }
    });

    // ========================================
    // PROFILE
    // ========================================

    registry.register({
        name: "profile",
        aliases: ["me"],
        description: "View your user profile.",
        economyOnly: true,

        async execute({ message, reply }) {
            const user = getUser(message);

            if (!user) {
                await reply("Unable to load your profile.");
                return;
            }

            await reply(
                "━━━━━━━━━━━━━━━━━━\n" +
                "👤 *ROYALTY USER PROFILE*\n" +
                "━━━━━━━━━━━━━━━━━━\n\n" +
                `👑 Username: ${user.username}\n` +
                `🆔 User ID: ${user.user_id}\n` +
                `💵 Wallet: ${Number(user.balance || 0).toLocaleString()} RP\n` +
                `🏦 Bank: ${Number(user.bank_balance || 0).toLocaleString()} RP\n` +
                `⚠️ Warnings: ${user.warnings || 0}\n` +
                `📅 Joined: ${user.created_at}\n` +
                `📋 Registration: ${user.registration_status}`
            );
        }
    });

    // ========================================
    // DEPOSIT
    // ========================================

    registry.register({
        name: "dep",
        aliases: ["deposit"],
        description: "Deposit wallet points into your bank.",
        economyOnly: true,

        async execute({ message, args, reply }) {
            const userId = getUserId(message);
            const amount = getAmount(args);

            if (!userId) {
                await reply("Unable to identify your account.");
                return;
            }

            if (!amount) {
                await reply(
                    "🏦 *BANK DEPOSIT*\n\n" +
                    "Enter a valid amount.\n\n" +
                    "Example: *.dep 500*"
                );
                return;
            }

            try {
                const result = withTransaction(() => {
                    return db.prepare(`
                        UPDATE users
                        SET balance = balance - ?,
                            bank_balance = bank_balance + ?
                        WHERE user_id = ?
                          AND balance >= ?
                    `).run(amount, amount, userId, amount);
                });

                if (Number(result.changes) !== 1) {
                    const user = getUser(message);

                    await reply(
                        user && user.balance < amount
                            ? "❌ You don't have enough points in your wallet."
                            : "❌ Your deposit could not be completed."
                    );
                    return;
                }

                db.prepare(`
                    INSERT INTO transactions
                    (user_id, amount, transaction_type, description)
                    VALUES (?, ?, ?, ?)
                `).run(
                    userId,
                    amount,
                    "deposit",
                    "Wallet to bank transfer"
                );

                const user = getUser(message);

                await reply(
                    "━━━━━━━━━━━━━━━━━━\n" +
                    "🏦 *DEPOSIT SUCCESSFUL!*\n" +
                    "━━━━━━━━━━━━━━━━━━\n\n" +
                    `💰 Deposited: ${amount.toLocaleString()} RP\n` +
                    `💵 Wallet: ${user.balance.toLocaleString()} RP\n` +
                    `🏦 Bank: ${user.bank_balance.toLocaleString()} RP\n\n` +
                    "🔒 Your points have been transferred safely."
                );
            } catch (error) {
                console.error("Deposit error:", error);
                await reply("❌ An error occurred while processing your deposit.");
            }
        }
    });

    // ========================================
    // WITHDRAW
    // ========================================

    registry.register({
        name: "withdraw",
        description: "Withdraw bank points into your wallet.",
        economyOnly: true,

        async execute({ message, args, reply }) {
            const userId = getUserId(message);
            const amount = getAmount(args);

            if (!userId) {
                await reply("Unable to identify your account.");
                return;
            }

            if (!amount) {
                await reply(
                    "🏦 *BANK WITHDRAWAL*\n\n" +
                    "Enter a valid amount.\n\n" +
                    "Example: *.withdraw 500*"
                );
                return;
            }

            try {
                const result = withTransaction(() => {
                    return db.prepare(`
                        UPDATE users
                        SET bank_balance = bank_balance - ?,
                            balance = balance + ?
                        WHERE user_id = ?
                          AND bank_balance >= ?
                    `).run(amount, amount, userId, amount);
                });

                if (Number(result.changes) !== 1) {
                    const user = getUser(message);

                    await reply(
                        user && user.bank_balance < amount
                            ? "❌ You don't have enough points in your bank."
                            : "❌ Your withdrawal could not be completed."
                    );
                    return;
                }

                db.prepare(`
                    INSERT INTO transactions
                    (user_id, amount, transaction_type, description)
                    VALUES (?, ?, ?, ?)
                `).run(
                    userId,
                    amount,
                    "withdraw",
                    "Bank to wallet transfer"
                );

                const user = getUser(message);

                await reply(
                    "━━━━━━━━━━━━━━━━━━\n" +
                    "💸 *WITHDRAWAL SUCCESSFUL!*\n" +
                    "━━━━━━━━━━━━━━━━━━\n\n" +
                    `💰 Withdrawn: ${amount.toLocaleString()} RP\n` +
                    `💵 Wallet: ${user.balance.toLocaleString()} RP\n` +
                    `🏦 Bank: ${user.bank_balance.toLocaleString()} RP\n\n` +
                    "✨ Your points have been transferred successfully."
                );
            } catch (error) {
                console.error("Withdrawal error:", error);
                await reply("❌ An error occurred while processing your withdrawal.");
            }
        }
    });

    // ========================================
    // DAILY REWARD
    // ========================================

    registry.register({
        name: "daily",
        description: "Claim your daily virtual points.",
        economyOnly: true,

        async execute({ message, reply }) {
            const userId = getUserId(message);

            if (!userId) {
                await reply("Unable to identify your account.");
                return;
            }

            const today = new Date().toISOString().slice(0, 10);

            try {
                const result = withTransaction(() => {
                    const update = db.prepare(`
                        UPDATE users
                        SET balance = balance + ?,
                            daily_claimed_at = ?
                        WHERE user_id = ?
                          AND (
                              daily_claimed_at IS NULL
                              OR daily_claimed_at <> ?
                          )
                    `).run(DAILY_REWARD, today, userId, today);

                    if (Number(update.changes) !== 1) {
                        return false;
                    }

                    db.prepare(`
                        INSERT INTO transactions
                        (user_id, amount, transaction_type, description)
                        VALUES (?, ?, ?, ?)
                    `).run(
                        userId,
                        DAILY_REWARD,
                        "daily",
                        "Daily virtual points reward"
                    );

                    return true;
                });

                if (!result) {
                    await reply(
                        "⏳ You have already claimed today's reward.\n\n" +
                        "Come back tomorrow for more RP."
                    );
                    return;
                }

                const user = getUser(message);

                await reply(
                    "━━━━━━━━━━━━━━━━━━\n" +
                    "🎁 *DAILY REWARD CLAIMED!*\n" +
                    "━━━━━━━━━━━━━━━━━━\n\n" +
                    `💰 Reward: +${DAILY_REWARD} RP\n` +
                    `💵 New wallet balance: ${user.balance.toLocaleString()} RP\n\n` +
                    "✨ Come back tomorrow for another reward!"
                );
            } catch (error) {
                console.error("Daily reward error:", error);
                await reply("❌ Unable to process your daily reward.");
            }
        }
    });

    // ========================================
    // WORK SHIFT
    // ========================================

    registry.register({
        name: "work",
        description: "Start and manage your 24-hour worksite shift.",
        economyOnly: true,

        async execute({ message, args, reply }) {
            const userId = getUserId(message);

            if (!userId) {
                await reply("Unable to identify your account.");
                return;
            }

            getUser(message);

            const subcommand = String(args?.[0] || "").toLowerCase();
            const now = Date.now();

            let shift = db.prepare(`
                SELECT *
                FROM work_shifts
                WHERE user_id = ?
            `).get(userId);

            // START A NEW SHIFT

            if (subcommand === "start") {
                if (
                    shift &&
                    shift.status === "active" &&
                    now < shift.ends_at
                ) {
                    await reply(
                        "⚒️ *YOU ALREADY HAVE AN ACTIVE SHIFT!*\n\n" +
                        `⏳ Time remaining: ${formatTime(shift.ends_at - now)}\n\n` +
                        "Use *.work* to check your worksite."
                    );
                    return;
                }

                const startedAt = now;
                const endsAt = now + SHIFT_DURATION;

                db.prepare(`
                    INSERT INTO work_shifts (
                        user_id,
                        started_at,
                        ends_at,
                        miners,
                        fishermen,
                        efficiency,
                        last_resolved_at,
                        status
                    )
                    VALUES (?, ?, ?, 3, 3, 100, ?, 'active')
                    ON CONFLICT(user_id)
                    DO UPDATE SET
                        started_at = excluded.started_at,
                        ends_at = excluded.ends_at,
                        miners = 3,
                        fishermen = 3,
                        efficiency = 100,
                        last_resolved_at = excluded.last_resolved_at,
                        status = 'active'
                `).run(userId, startedAt, endsAt, startedAt);

                await reply(
                    "━━━━━━━━━━━━━━━━━━\n" +
                    "⚒️ *WORKSITE SHIFT STARTED!*\n" +
                    "━━━━━━━━━━━━━━━━━━\n\n" +
                    "Your 24-hour worksite shift has officially begun!\n\n" +
                    "*Current Roster:*\n" +
                    "`Miners: 3/3`\n" +
                    "`Fishermen: 3/3`\n" +
                    "*Efficiency:* 100% (Fully Rested)\n\n" +
                    "🛡️ The crew will work undisturbed for the first hour.\n\n" +
                    "Check back later using *.work* to resolve events and collect loot!"
                );

                return;
            }

            // CHECK SHIFT

            if (!shift || shift.status !== "active") {
                await reply(
                    "⚠️ *YOUR WORK SHIFT HAS ENDED!*\n\n" +
                    "Your 24-hour worksite shift is complete.\n" +
                    "Your crew has finished its work.\n\n" +
                    "Use *.work start* to begin a new shift."
                );
                return;
            }

            if (now >= shift.ends_at) {
                db.prepare(`
                    UPDATE work_shifts
                    SET status = 'ended'
                    WHERE user_id = ?
                      AND status = 'active'
                `).run(userId);

                await reply(
                    "⚠️ *YOUR WORK SHIFT HAS ENDED!*\n\n" +
                    "Your 24-hour worksite shift is complete.\n\n" +
                    "Use *.work start* to begin a new shift."
                );
                return;
            }

            // FIRST HOUR PROTECTION

            const firstHourEnds = shift.started_at + FIRST_HOUR;

            if (now < firstHourEnds) {
                await reply(
                    "━━━━━━━━━━━━━━━━━━\n" +
                    "⚒️ *WORKSITE STATUS*\n" +
                    "━━━━━━━━━━━━━━━━━━\n\n" +
                    "Your crew is working undisturbed.\n\n" +
                    "*Current Roster:*\n" +
                    `\`Miners: ${shift.miners}/3\`\n` +
                    `\`Fishermen: ${shift.fishermen}/3\`\n` +
                    `*Efficiency:* ${shift.efficiency}%\n\n` +
                    "🛡️ First-hour protection is active.\n" +
                    `⏳ Next check in: ${formatTime(firstHourEnds - now)}`
                );
                return;
            }

            // HOURLY WORKSITE LOOT

            const nextEventAt = shift.last_resolved_at + HOUR;

            if (now < nextEventAt) {
                await reply(
                    "━━━━━━━━━━━━━━━━━━\n" +
                    "⚒️ *WORKSITE STATUS*\n" +
                    "━━━━━━━━━━━━━━━━━━\n\n" +
                    "Your crew is still working.\n\n" +
                    `⛏️ Miners: ${shift.miners}/3\n` +
                    `🎣 Fishermen: ${shift.fishermen}/3\n` +
                    `⚡ Efficiency: ${shift.efficiency}%\n\n` +
                    `⏳ Next worksite event in: ${formatTime(nextEventAt - now)}`
                );
                return;
            }

            const events = [
                {
                    name: "Rich mineral deposit discovered!",
                    reward: 120
                },
                {
                    name: "The miners uncovered a hidden ore vein!",
                    reward: 100
                },
                {
                    name: "The fishermen returned with a valuable catch!",
                    reward: 90
                },
                {
                    name: "A successful mining expedition!",
                    reward: 80
                },
                {
                    name: "The crew found a small treasure!",
                    reward: 60
                }
            ];

            const event = events[
                Math.floor(Math.random() * events.length)
            ];

            try {
                const resolved = withTransaction(() => {
                    const currentShift = db.prepare(`
                        SELECT *
                        FROM work_shifts
                        WHERE user_id = ?
                    `).get(userId);

                    if (
                        !currentShift ||
                        currentShift.status !== "active" ||
                        now >= currentShift.ends_at ||
                        now < currentShift.last_resolved_at + HOUR
                    ) {
                        return false;
                    }

                    const update = db.prepare(`
                        UPDATE users
                        SET balance = balance + ?
                        WHERE user_id = ?
                    `).run(event.reward, userId);

                    if (Number(update.changes) !== 1) {
                        throw new Error("Could not update work reward.");
                    }

                    db.prepare(`
                        INSERT INTO transactions (
                            user_id,
                            amount,
                            transaction_type,
                            description
                        )
                        VALUES (?, ?, ?, ?)
                    `).run(
                        userId,
                        event.reward,
                        "work",
                        event.name
                    );

                    db.prepare(`
                        UPDATE work_shifts
                        SET last_resolved_at = ?
                        WHERE user_id = ?
                    `).run(now, userId);

                    return true;
                });

                if (!resolved) {
                    await reply(
                        "⏳ Your worksite has already been checked. Please try again later."
                    );
                    return;
                }

                const user = getUser(message);

                await reply(
                    "━━━━━━━━━━━━━━━━━━\n" +
                    "🎉 *WORKSITE EVENT!*\n" +
                    "━━━━━━━━━━━━━━━━━━\n\n" +
                    `${event.name}\n\n` +
                    "⛏️ Miners: 3/3\n" +
                    "🎣 Fishermen: 3/3\n" +
                    "⚡ Efficiency: 100%\n\n" +
                    `💰 Reward: +${event.reward} RP\n` +
                    `👑 New balance: ${user.balance.toLocaleString()} RP\n\n` +
                    "_Your crew is back to work. Check again in one hour!_"
                );
            } catch (error) {
                console.error("Work command error:", error);
                await reply("❌ An error occurred while processing your worksite.");
            }
        }
    });

    // ========================================
    // LEADERBOARD DISPLAY
    // ========================================

    async function showRichLeaderboard(reply) {
        const users = getLeaderboard();

        if (users.length === 0) {
            await reply("🏆 The leaderboard is empty.");
            return;
        }

        const rankings = users.map((user, index) =>
            `${index + 1}. ${user.username} — ${Number(user.balance).toLocaleString()} RP`
        );

        await reply(
            "━━━━━━━━━━━━━━━━━━\n" +
            "🏆 *ROYALTY EMPIRE — TOP 10 RICHEST*\n" +
            "━━━━━━━━━━━━━━━━━━\n\n" +
            `${rankings.join("\n")}\n\n` +
            "💰 Rankings are based on wallet RP."
        );
    }

    // ========================================
    // LEADERBOARD
    // ========================================

    registry.register({
        name: "leaderboard",
        aliases: ["lb"],
        description: "Show the top 10 users by virtual points.",
        economyOnly: true,

        async execute({ reply }) {
            await showRichLeaderboard(reply);
        }
    });

    // ========================================
    // RICH
    // ========================================

    registry.register({
        name: "rich",
        description: "Show the top 10 richest Royalty Empire members.",
        economyOnly: true,

        async execute({ reply }) {
            await showRichLeaderboard(reply);
        }
    });
}

module.exports = registerEconomyCommands;
