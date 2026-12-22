const path = require("path");
const fs = require("fs");
const os = require("os");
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

    if (!id) {
        throw new Error("Could not identify your WhatsApp account.");
    }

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

function escapeXml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

async function createWantedPoster(player, message) {
    const sharp = require("sharp");

    let photoBuffer = null;

    if (typeof message.getProfilePicture === "function") {
        try {
            photoBuffer = await message.getProfilePicture();
        } catch (error) {
            console.warn("[ONE PIECE] Profile picture unavailable:", error.message);
        }
    }

    const name = escapeXml(player.username.toUpperCase());
    const bounty = Number(player.bounty || 0).toLocaleString("en-US");

    const background = Buffer.from(`
        <svg width="900" height="1200" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#f4dfaa"/>
                    <stop offset="100%" stop-color="#d7b77d"/>
                </linearGradient>
            </defs>

            <rect width="900" height="1200" fill="url(#paper)"/>
            <rect x="22" y="22" width="856" height="1156"
                  fill="none" stroke="#4c321d" stroke-width="12"/>
            <rect x="40" y="40" width="820" height="1120"
                  fill="none" stroke="#8b6840" stroke-width="3"/>

            <text x="450" y="185" text-anchor="middle"
                  font-family="Georgia,serif" font-size="112"
                  font-weight="bold" letter-spacing="7"
                  fill="#241b14">WANTED</text>

            <text x="450" y="245" text-anchor="middle"
                  font-family="Georgia,serif" font-size="31"
                  letter-spacing="8" fill="#342419">DEAD OR ALIVE</text>

            <rect x="170" y="290" width="560" height="500"
                  fill="#49351f" stroke="#241b14" stroke-width="10"/>

            <text x="450" y="865" text-anchor="middle"
                  font-family="Georgia,serif" font-size="43"
                  font-weight="bold" fill="#241b14">${name}</text>

            <text x="450" y="940" text-anchor="middle"
                  font-family="Georgia,serif" font-size="37"
                  font-weight="bold" letter-spacing="5"
                  fill="#4b2a19">BOUNTY</text>

            <text x="450" y="1030" text-anchor="middle"
                  font-family="Georgia,serif" font-size="76"
                  font-weight="bold" fill="#241b14">${bounty}</text>

            <text x="450" y="1100" text-anchor="middle"
                  font-family="Georgia,serif" font-size="25"
                  letter-spacing="4" fill="#49351f">BERRIES</text>
        </svg>
    `);

    let picture;

    if (photoBuffer && Buffer.isBuffer(photoBuffer)) {
        try {
            picture = await sharp(photoBuffer)
                .resize(540, 480, { fit: "cover", position: "centre" })
                .png()
                .toBuffer();
        } catch {
            picture = null;
        }
    }

    if (!picture) {
        const initials = escapeXml(
            player.username.trim().split(/\s+/).slice(0, 2)
                .map(part => part[0] || "")
                .join("")
                .toUpperCase() || "P"
        );

        picture = Buffer.from(`
            <svg width="540" height="480" xmlns="http://www.w3.org/2000/svg">
                <rect width="540" height="480" fill="#60452c"/>
                <circle cx="270" cy="180" r="105" fill="#d7b77d"/>
                <path d="M75 480 Q100 280 270 290 Q440 280 465 480"
                      fill="#d7b77d"/>
                <text x="270" y="225" text-anchor="middle"
                      font-family="Georgia,serif" font-size="90"
                      font-weight="bold" fill="#382719">${initials}</text>
            </svg>
        `);
    }

    const frame = Buffer.from(`
        <svg width="900" height="1200" xmlns="http://www.w3.org/2000/svg">
            <rect x="170" y="290" width="560" height="500"
                  fill="none" stroke="#241b14" stroke-width="10"/>
        </svg>
    `);

    const outputDir = path.join(os.tmpdir(), "royalty-one-piece-posters");

    fs.mkdirSync(outputDir, { recursive: true });

    const safeId = String(player.user_id)
        .replace(/[^a-z0-9_-]/gi, "_")
        .slice(-48);

    const outputPath = path.join(
        outputDir,
        `wanted-${safeId}-${Date.now()}.png`
    );

    await sharp(background)
        .composite([
            { input: picture, left: 180, top: 300 },
            { input: frame, left: 0, top: 0 }
        ])
        .png()
        .toFile(outputPath);

    return outputPath;
}

function registerOnePieceCommands(registry) {
    const names = {};

    function register(key, description, execute, fallbackName) {
        const primary = key;

        try {
            registry.register({
                name: primary,
                description,
                execute
            });

            names[key] = primary;
        } catch (error) {
            if (!/already exists|duplicate/i.test(String(error.message))) {
                throw error;
            }

            const fallback = fallbackName || `pirate${key}`;

            registry.register({
                name: fallback,
                description,
                execute
            });

            names[key] = fallback;

            console.warn(
                `[ONE PIECE] .${primary} already exists; RPG command registered as .${fallback}`
            );
        }
    }

    function commandHelp() {
        return (
            "🏴‍☠️ ROYALTY-BOT — ONE PIECE RPG\n\n" +
            "Your pirate adventure begins here.\n\n" +
            `🗺️ .${names.map} — View the world map\n` +
            `🏝️ .${names.islands} — Discover islands\n` +
            `🚢 .${names.travel} starter/jungle/marine — Travel\n` +
            `👤 .${names.npc} — Meet local NPCs\n` +
            `📜 .${names.mission} — View available missions\n` +
            `✅ .${names.accept} mission-id — Accept a mission\n` +
            `⚔️ .${names.fight} — Fight an enemy\n` +
            `📊 .${names.profile} — View your pirate profile\n` +
            `🎒 .${names.inventory} — View your inventory\n` +
            `🍈 .${names.fruit} — Discover a Devil Fruit\n` +
            `🔥 .${names.haki} — Train your Haki\n` +
            `🏆 .${names.leaderboard} — Top pirates\n` +
            `💰 .${names.bounty} — Generate your Wanted poster\n\n` +
            "💰 Starting Berries: 500\n" +
            "⚓ Starting level: 1"
        );
    }

    register(
        "pirate",
        "Start the One Piece RPG adventure.",
        async ({ message, reply }) => {
            try {
                getPlayer(message);
                return reply(commandHelp());
            } catch (error) {
                console.error("ONE PIECE RPG ERROR:", error);
                return reply("⚠️ Could not open the pirate adventure.");
            }
        },
        "onepiece"
    );

    register(
        "map",
        "View the East Blue world map.",
        async ({ reply }) => {
            return reply({
                text:
                    "🗺️ EAST BLUE — WORLD MAP\n\n" +
                    "🟢 Starter Village — Level 1\n" +
                    "🌴 Mystic Jungle — Level 3\n" +
                    "⚓ Marine Outpost — Level 5\n\n" +
                    `Use .${names.travel} island-name to explore.`,
                image: MAP
            });
        },
        "piratemap"
    );

    register(
        "bounty",
        "Generate your personal One Piece Wanted poster.",
        async ({ message, reply }) => {
            try {
                const player = getPlayer(message);
                const poster = await createWantedPoster(player, message);

                return reply({
                    image: poster,
                    caption:
                        "🏴‍☠️ YOUR WANTED POSTER\n\n" +
                        "👤 " + player.username + "\n" +
                        "☠️ Bounty: " +
                        Number(player.bounty).toLocaleString("en-US") +
                        " Berries\n\n" +
                        "Keep fighting to increase your bounty!"
                });
            } catch (error) {
                console.error("ONE PIECE BOUNTY ERROR:", error);
                return reply(
                    "⚠️ I couldn't generate your Wanted poster. " +
                    "Please check that the image-processing dependency is installed."
                );
            }
        },
        "piratebounty"
    );

    register(
        "pirateprofile",
        "View your One Piece RPG profile.",
        async ({ message, reply }) => {
            try {
                const player = getPlayer(message);
                const island = getIsland(player);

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
            } catch (error) {
                console.error("ONE PIECE RPG ERROR:", error);
                return reply("⚠️ Could not load your pirate profile.");
            }
        },
        "pirateprofile"
    );

    register(
        "islands",
        "Discover the available East Blue islands.",
        async ({ message, reply }) => {
            const player = getPlayer(message);

            return reply(
                "🌊 EAST BLUE ISLANDS\n\n" +
                Object.entries(ISLANDS).map(([id, item]) =>
                    (player.level >= item.level ? "🟢" : "🔒") +
                    " " + item.name + " — Level " + item.level +
                    "\n   Travel: ." + names.travel + " " + id
                ).join("\n\n")
            );
        }
    );

    register(
        "travel",
        "Travel to another island.",
        async ({ message, rawArgs, reply }) => {
            const player = getPlayer(message);
            const target = String(rawArgs || "").trim().toLowerCase();
            const destination = ISLANDS[target];

            if (!destination) {
                return reply(
                    `❌ Unknown island. Use .${names.islands}.`
                );
            }

            if (player.level < destination.level) {
                return reply(
                    "🔒 Island locked!\n" +
                    "Required level: " + destination.level +
                    "\nYour level: " + player.level
                );
            }

            db.prepare(
                "UPDATE op_players SET island = ? WHERE user_id = ?"
            ).run(target, player.user_id);

            return reply(
                "🚢 VOYAGE COMPLETE!\n\n" +
                "🏝️ You arrived at " + destination.name + "!\n" +
                `Explore with .${names.npc} and .${names.mission}.`
            );
        }
    );

    register(
        "npc",
        "Meet the NPCs on your current island.",
        async ({ message, reply }) => {
            const player = getPlayer(message);

            const available = Object.entries(MISSIONS)
                .filter(([, mission]) => mission.island === player.island);

            return reply(
                "👤 ISLAND NPCs — " + getIsland(player).name.toUpperCase() +
                "\n\n" +
                (available.length
                    ? available.map(([, mission]) =>
                        "🧑 " + mission.npc +
                        "\n📜 Mission: " + mission.name
                    ).join("\n\n")
                    : "No mission NPCs are available here yet.") +
                `\n\nUse .${names.mission} to inspect their missions.`
            );
        }
    );

    register(
        "mission",
        "View missions available on your island.",
        async ({ message, reply }) => {
            const player = getPlayer(message);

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
                        "🎯 Defeat " + mission.target + " " +
                        mission.enemy + "s\n" +
                        "📊 Progress: " +
                        (current ? current.progress : 0) + "/" +
                        mission.target + "\n" +
                        "💰 Reward: " + mission.reward + " Berries\n" +
                        "✨ XP: " + mission.xp + "\n" +
                        "Accept: ." + names.accept + " " + id
                    );
                }).join("\n\n")
            );
        }
    );

    register(
        "accept",
        "Accept a mission using its mission ID.",
        async ({ message, rawArgs, reply }) => {
            const player = getPlayer(message);
            const target = String(rawArgs || "").trim().toLowerCase();
            const mission = MISSIONS[target];

            if (!mission || mission.island !== player.island) {
                return reply("❌ That mission is not available on this island.");
            }

            const existing = db.prepare(`
                SELECT * FROM op_missions
                WHERE user_id = ? AND mission_id = ?
            `).get(player.user_id, target);

            if (existing) {
                return reply(
                    existing.status === "completed"
                        ? "You have already completed this mission."
                        : "You already have this mission active."
                );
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
                `Use .${names.fight} to begin!`
            );
        }
    );

    register(
        "fight",
        "Fight an enemy and earn RPG rewards.",
        async ({ message, reply }) => {
            const player = getPlayer(message);
            const island = getIsland(player);

            const active = db.prepare(`
                SELECT * FROM op_missions
                WHERE user_id = ? AND status = 'active'
                ORDER BY mission_id LIMIT 1
            `).get(player.user_id);

            const mission = active ? MISSIONS[active.mission_id] : null;

            const enemy = mission && mission.island === player.island
                ? mission.enemy
                : island.enemies[
                    Math.floor(Math.random() * island.enemies.length)
                ];

            const levels = addProgress(player, island.xp, island.reward);

            db.prepare(`
                UPDATE op_players
                SET kills = kills + 1, bounty = bounty + 25
                WHERE user_id = ?
            `).run(player.user_id);

            let missionText = "";

            if (mission && mission.island === player.island) {
                const next = active.progress + 1;

                if (next >= mission.target) {
                    db.prepare(`
                        UPDATE op_missions
                        SET progress = ?, status = 'completed'
                        WHERE user_id = ? AND mission_id = ?
                    `).run(next, player.user_id, active.mission_id);

                    addProgress(getPlayer(message), mission.xp, mission.reward);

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
                "✨ +" + island.xp + " XP\n" +
                "💰 +" + island.reward + " Berries\n" +
                "☠️ +25 Bounty\n" +
                (levels
                    ? "\n🎉 LEVEL UP! New level: " + (player.level + levels)
                    : "") +
                missionText
            );
        }
    );

    register(
        "pirateinventory",
        "View your pirate inventory.",
        async ({ message, reply }) => {
            const player = getPlayer(message);

            const items = db.prepare(`
                SELECT item, quantity FROM op_inventory
                WHERE user_id = ? AND quantity > 0
            `).all(player.user_id);

            return reply(
                "🎒 PIRATE INVENTORY\n\n" +
                (items.length
                    ? items.map(item =>
                        item.item + " × " + item.quantity
                    ).join("\n")
                    : "Your inventory is empty.") +
                "\n\n🍈 Devil Fruit: " + (player.fruit || "None")
            );
        },
        "pirateinventory"
    );

    register(
        "fruit",
        "Search for a Devil Fruit.",
        async ({ message, reply }) => {
            const player = getPlayer(message);

            if (player.fruit) {
                return reply(
                    "🍈 You already have the " + player.fruit + " Fruit."
                );
            }

            if (player.berries < 1000) {
                return reply(
                    "You need 1,000 Berries to search for a Devil Fruit."
                );
            }

            const fruit = FRUITS[
                Math.floor(Math.random() * FRUITS.length)
            ];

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
    );

    register(
        "haki",
        "Train your Armament or Observation Haki.",
        async ({ message, rawArgs, reply }) => {
            const player = getPlayer(message);

            if (player.level < 5) {
                return reply("🔒 Haki training unlocks at level 5.");
            }

            if (player.berries < 500) {
                return reply("You need 500 Berries for Haki training.");
            }

            const target = String(rawArgs || "").trim().toLowerCase();
            const type = target === "observation"
                ? "observation"
                : "armament";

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
    );

    register(
        "pirateboard",
        "View the top pirates by bounty.",
        async ({ message, reply }) => {
            getPlayer(message);

            const top = db.prepare(`
                SELECT username, level, bounty
                FROM op_players
                ORDER BY bounty DESC, level DESC
                LIMIT 10
            `).all();

            return reply(
                "🏆 EAST BLUE — MOST WANTED\n\n" +
                (top.length
                    ? top.map((player, index) =>
                        (index + 1) + ". " + player.username +
                        " — Level " + player.level +
                        " — " + player.bounty + " Bounty"
                    ).join("\n")
                    : "No pirates yet.")
            );
        },
        "pirateboard"
    );
}

module.exports = registerOnePieceCommands;