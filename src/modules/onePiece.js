const path = require("path");
const db = require("../../database/database");

const MAP = path.join(
    __dirname,
    "../../media/one-piece/maps/east-blue.png"
);

db.exec(`
    CREATE TABLE IF NOT EXISTS op_players (
        user_id TEXT PRIMARY KEY,
        username TEXT NOT NULL DEFAULT 'Pirate',
        level INTEGER NOT NULL DEFAULT 1,
        xp INTEGER NOT NULL DEFAULT 0,
        berries INTEGER NOT NULL DEFAULT 500,
        island TEXT NOT NULL DEFAULT 'starter',
        kills INTEGER NOT NULL DEFAULT 0,
        bounty INTEGER NOT NULL DEFAULT 0,
        fruit TEXT DEFAULT NULL,
        armament INTEGER NOT NULL DEFAULT 0,
        observation INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS op_missions (
        user_id TEXT NOT NULL,
        mission_id TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active',
        PRIMARY KEY(user_id, mission_id),
        FOREIGN KEY(user_id) REFERENCES op_players(user_id)
    );

    CREATE TABLE IF NOT EXISTS op_inventory (
        user_id TEXT NOT NULL,
        item TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(user_id, item)
    );

    CREATE INDEX IF NOT EXISTS idx_op_players_level
    ON op_players(level DESC, xp DESC);
`);

const ISLANDS = {
    starter: {
        name: "Starter Village",
        level: 1,
        enemies: ["Bandit", "Rookie Pirate"],
        reward: 90,
        xp: 35
    },
    jungle: {
        name: "Mystic Jungle",
        level: 3,
        enemies: ["Jungle Bandit", "Wild Beast"],
        reward: 160,
        xp: 65
    },
    marine: {
        name: "Marine Outpost",
        level: 5,
        enemies: ["Marine Recruit", "Marine Officer"],
        reward: 240,
        xp: 90
    }
};

const MISSIONS = {
    bandit_problem: {
        name: "The Bandit Problem",
        npc: "Captain Raze",
        island: "starter",
        target: 3,
        enemy: "Bandit",
        reward: 500,
        xp: 180
    },
    jungle_patrol: {
        name: "Jungle Patrol",
        npc: "Explorer Namiya",
        island: "jungle",
        target: 4,
        enemy: "Jungle Bandit",
        reward: 900,
        xp: 300
    },
    marine_threat: {
        name: "Marine Trouble",
        npc: "Old Sailor",
        island: "marine",
        target: 5,
        enemy: "Marine Recruit",
        reward: 1400,
        xp: 450
    }
};

const FRUITS = [
    "Flame",
    "Ice",
    "Smoke",
    "Light",
    "Dark",
    "Quake",
    "Magma"
];

function getPlayer(message) {
    const id = String(message.senderId || "");
    if (!id) throw new Error("Could not identify your WhatsApp account.");

    const name = String(message.senderName || "Pirate").slice(0, 40);

    db.prepare(`
        INSERT OR IGNORE INTO op_players (user_id, username)
        VALUES (?, ?)
    `).run(id, name);

    db.prepare(`
        UPDATE op_players SET username = ? WHERE user_id = ?
    `).run(name, id);

    return db.prepare(
        "SELECT * FROM op_players WHERE user_id = ?"
    ).get(id);
}

function addProgress(player, xp, berries) {
    let level = player.level;
    let totalXp = player.xp + xp;
    let levelsGained = 0;

    while (totalXp >= level * 100) {
        totalXp -= level * 100;
        level++;
        levelsGained++;
    }

    db.prepare(`
        UPDATE op_players
        SET level = ?, xp = ?, berries = berries + ?
        WHERE user_id = ?
    `).run(level, totalXp, berries, player.user_id);

    return levelsGained;
}

function getIsland(player) {
    return ISLANDS[player.island] || ISLANDS.starter;
}

function replyMap(reply) {
    return reply({
        text:
            "🗺️ EAST BLUE — WORLD MAP\n\n" +
            "🟢 Starter Village — Level 1\n" +
            "🌴 Mystic Jungle — Level 3\n" +
            "⚓ Marine Outpost — Level 5\n\n" +
            "Use .op travel island-name to explore.",
        image: MAP
    });
}

function registerOnePieceCommands(registry) {
    registry.register({
        name: "op",
        description: "Enter the One Piece pirate adventure.",

        async execute({ message, rawArgs, reply }) {
            try {
                const player = getPlayer(message);
                const parts = String(rawArgs || "").trim().toLowerCase().split(/\s+/);
                const action = parts[0] || "help";
                const target = parts[1] || "";
                const island = getIsland(player);

                if (action === "help" || action === "start") {
                    return reply(
                        "🏴‍☠️ ROYALTY-BOT — ONE PIECE RPG\n\n" +
                        "Welcome, " + player.username + "!\n" +
                        "Your pirate adventure begins now.\n\n" +
                        "🗺️ .op map — View the world map\n" +
                        "🏝️ .op islands — Discover islands\n" +
                        "🚢 .op travel starter/jungle/marine\n" +
                        "👤 .op npc — Meet local NPCs\n" +
                        "📜 .op mission — View available missions\n" +
                        "✅ .op accept mission-id — Accept a mission\n" +
                        "⚔️ .op fight — Fight an enemy\n" +
                        "📊 .op status — View your pirate profile\n" +
                        "🎒 .op inventory — View your inventory\n" +
                        "🍈 .op fruit — Discover a Devil Fruit\n" +
                        "🔥 .op haki — Train your Haki\n" +
                        "🏆 .op leaderboard — Top pirates\n\n" +
                        "💰 Starting Berries: 500\n" +
                        "⚓ Starting level: 1"
                    );
                }

                if (action === "map") return replyMap(reply);

                if (action === "status") {
                    return reply(
                        "🏴‍☠️ PIRATE PROFILE\n\n" +
                        "👤 " + player.username + "\n" +
                        "⭐ Level: " + player.level + "\n" +
                        "✨ XP: " + player.xp + "/" + (player.level * 100) + "\n" +
                        "💰 Berries: " + player.berries.toLocaleString() + "\n" +
                        "🏝️ Island: " + island.name + "\n" +
                        "☠️ Bounty: " + player.bounty.toLocaleString() + "\n" +
                        "⚔️ Defeated enemies: " + player.kills + "\n" +
                        "🍈 Devil Fruit: " + (player.fruit || "None") + "\n" +
                        "🔥 Armament Haki: " + player.armament + "\n" +
                        "👁️ Observation Haki: " + player.observation
                    );
                }

                if (action === "islands") {
                    return reply(
                        "🌊 EAST BLUE ISLANDS\n\n" +
                        Object.entries(ISLANDS).map(([id, item]) =>
                            (player.level >= item.level ? "🟢" : "🔒") +
                            " " + item.name + " — Level " + item.level +
                            "\n   Travel: .op travel " + id
                        ).join("\n\n")
                    );
                }

                if (action === "travel") {
                    const destination = ISLANDS[target];

                    if (!destination) {
                        return reply("❌ Unknown island. Use .op islands.");
                    }

                    if (player.level < destination.level) {
                        return reply(
                            "🔒 Island locked!\nRequired level: " +
                            destination.level + "\nYour level: " + player.level
                        );
                    }

                    db.prepare(
                        "UPDATE op_players SET island = ? WHERE user_id = ?"
                    ).run(target, player.user_id);

                    return reply(
                        "🚢 VOYAGE COMPLETE!\n\n" +
                        "🏝️ You arrived at " + destination.name + "!\n" +
                        "Explore the island with .op npc and .op mission."
                    );
                }

                if (action === "npc") {
                    const available = Object.entries(MISSIONS)
                        .filter(([, mission]) => mission.island === player.island);

                    return reply(
                        "👤 ISLAND NPCs — " + island.name.toUpperCase() +
                        "\n\n" +
                        (available.length
                            ? available.map(([, mission]) =>
                                "🧑 " + mission.npc +
                                "\n📜 Mission: " + mission.name
                            ).join("\n\n")
                            : "No mission NPCs are available here yet.") +
                        "\n\nUse .op mission to inspect their missions."
                    );
                }

                if (action === "mission") {
                    const available = Object.entries(MISSIONS)
                        .filter(([, mission]) => mission.island === player.island);

                    if (!available.length) {
                        return reply("No missions are available on this island yet.");
                    }

                    const active = db.prepare(`
                        SELECT * FROM op_missions
                        WHERE user_id = ? AND status = 'active'
                    `).all(player.user_id);

                    return reply(
                        "📜 MISSION BOARD\n\n" +
                        available.map(([id, mission]) => {
                            const current = active.find(m => m.mission_id === id);
                            return (
                                "👤 " + mission.npc + "\n" +
                                "📌 " + mission.name + "\n" +
                                "🆔 " + id + "\n" +
                                "🎯 Defeat " + mission.target + " " + mission.enemy +
                                "s\n" +
                                "📊 Progress: " +
                                (current ? current.progress : 0) + "/" +
                                mission.target + "\n" +
                                "💰 Reward: " + mission.reward + " Berries\n" +
                                "✨ XP: " + mission.xp + "\n" +
                                "Accept: .op accept " + id
                            );
                        }).join("\n\n")
                    );
                }

                if (action === "accept") {
                    const mission = MISSIONS[target];

                    if (!mission || mission.island !== player.island) {
                        return reply("❌ That mission is not available on this island.");
                    }

                    const existing = db.prepare(`
                        SELECT * FROM op_missions
                        WHERE user_id = ? AND mission_id = ?
                    `).get(player.user_id, target);

                    if (existing && existing.status !== "completed") {
                        return reply("You already have this mission active.");
                    }

                    if (existing && existing.status === "completed") {
                        return reply("You have already completed this mission.");
                    }

                    db.prepare(`
                        INSERT INTO op_missions (user_id, mission_id)
                        VALUES (?, ?)
                    `).run(player.user_id, target);

                    return reply(
                        "✅ MISSION ACCEPTED!\n\n" +
                        mission.name + "\n" +
                        "🎯 Defeat " + mission.target + " " +
                        mission.enemy + "s.\n\n" +
                        "Use .op fight to begin!"
                    );
                }

                if (action === "fight") {
                    const active = db.prepare(`
                        SELECT * FROM op_missions
                        WHERE user_id = ? AND status = 'active'
                        ORDER BY mission_id LIMIT 1
                    `).get(player.user_id);

                    const mission = active ? MISSIONS[active.mission_id] : null;
                    const enemies = island.enemies;
                    const enemy = mission && mission.island === player.island
                        ? mission.enemy
                        : enemies[Math.floor(Math.random() * enemies.length)];

                    const xp = island.xp;
                    const berries = island.reward;
                    const levels = addProgress(player, xp, berries);

                    db.prepare(`
                        UPDATE op_players
                        SET kills = kills + 1, bounty = bounty + ?
                        WHERE user_id = ?
                    `).run(25, player.user_id);

                    let missionText = "";

                    if (mission && mission.island === player.island) {
                        const next = active.progress + 1;

                        if (next >= mission.target) {
                            db.prepare(`
                                UPDATE op_missions
                                SET progress = ?, status = 'completed'
                                WHERE user_id = ? AND mission_id = ?
                            `).run(next, player.user_id, active.mission_id);

                            addProgress(
                                getPlayer(message),
                                mission.xp,
                                mission.reward
                            );

                            missionText =
                                "\n\n🏆 MISSION COMPLETE!\n" +
                                mission.name + "\n" +
                                "💰 +" + mission.reward + " Berries\n" +
                                "✨ +" + mission.xp + " XP";
                        } else {
                            db.prepare(`
                                UPDATE op_missions SET progress = ?
                                WHERE user_id = ? AND mission_id = ?
                            `).run(next, player.user_id, active.mission_id);

                            missionText =
                                "\n📜 Mission progress: " + next +
                                "/" + mission.target;
                        }
                    }

                    return reply(
                        "⚔️ BATTLE WON!\n\n" +
                        "You defeated: " + enemy + "\n" +
                        "✨ +" + xp + " XP\n" +
                        "💰 +" + berries + " Berries\n" +
                        "☠️ +25 Bounty\n" +
                        (levels ? "\n🎉 LEVEL UP! New level: " +
                            (player.level + levels) : "") +
                        missionText
                    );
                }

                if (action === "inventory") {
                    const items = db.prepare(`
                        SELECT item, quantity FROM op_inventory
                        WHERE user_id = ? AND quantity > 0
                    `).all(player.user_id);

                    return reply(
                        "🎒 PIRATE INVENTORY\n\n" +
                        (items.length
                            ? items.map(i => i.item + " × " + i.quantity).join("\n")
                            : "Your inventory is empty.") +
                        "\n\n🍈 Devil Fruit: " + (player.fruit || "None")
                    );
                }

                if (action === "fruit") {
                    if (player.fruit) {
                        return reply("🍈 You already have the " + player.fruit + " Fruit.");
                    }

                    if (player.berries < 1000) {
                        return reply("You need 1,000 Berries to search for a Devil Fruit.");
                    }

                    const fruit = FRUITS[Math.floor(Math.random() * FRUITS.length)];

                    db.prepare(`
                        UPDATE op_players
                        SET berries = berries - 1000, fruit = ?
                        WHERE user_id = ?
                    `).run(fruit, player.user_id);

                    return reply(
                        "🍈 DEVIL FRUIT DISCOVERED!\n\n" +
                        "✨ You obtained the " + fruit + " Fruit!\n" +
                        "💰 Cost: 1,000 Berries\n" +
                        "Your new power awaits!"
                    );
                }

                if (action === "haki") {
                    if (player.level < 5) {
                        return reply("🔒 Haki training unlocks at level 5.");
                    }

                    if (player.berries < 500) {
                        return reply("You need 500 Berries for Haki training.");
                    }

                    const type = target === "observation"
                        ? "observation" : "armament";

                    db.prepare(`
                        UPDATE op_players
                        SET berries = berries - 500,
                            ${type} = ${type} + 1
                        WHERE user_id = ?
                    `).run(player.user_id);

                    return reply(
                        "🔥 HAKI TRAINING COMPLETE!\n\n" +
                        type.toUpperCase() + " Haki increased by 1.\n" +
                        "💰 500 Berries spent."
                    );
                }

                if (action === "leaderboard") {
                    const top = db.prepare(`
                        SELECT username, level, bounty
                        FROM op_players
                        ORDER BY bounty DESC, level DESC
                        LIMIT 10
                    `).all();

                    return reply(
                        "🏆 EAST BLUE — MOST WANTED\n\n" +
                        (top.length
                            ? top.map((p, i) =>
                                (i + 1) + ". " + p.username +
                                " — Level " + p.level +
                                " — " + p.bounty + " Bounty"
                            ).join("\n")
                            : "No pirates yet.")
                    );
                }

                return reply(
                    "Unknown One Piece action.\nUse .op to see the adventure commands."
                );
            } catch (error) {
                console.error("ONE PIECE RPG ERROR:", error);
                return reply("⚠️ The pirate adventure encountered an error. Please try again.");
            }
        }
    });
}

module.exports = registerOnePieceCommands;