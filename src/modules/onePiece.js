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
        conqueror INTEGER NOT NULL DEFAULT 0,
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

db.exec(`
    CREATE TABLE IF NOT EXISTS op_battles (
        user_id TEXT PRIMARY KEY,
        enemy_name TEXT NOT NULL,
        enemy_hp INTEGER NOT NULL,
        enemy_max_hp INTEGER NOT NULL,
        player_hp INTEGER NOT NULL,
        player_max_hp INTEGER NOT NULL,
        player_mp INTEGER NOT NULL,
        player_max_mp INTEGER NOT NULL,
        mission_id TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS op_haki_state (
        user_id TEXT PRIMARY KEY,
        active_type TEXT,
        active_turns INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS op_bounty_cooldowns (
        user_id TEXT PRIMARY KEY,
        last_award INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS op_pvp (
        duel_id TEXT PRIMARY KEY,
        challenger_id TEXT NOT NULL,
        opponent_id TEXT NOT NULL,
        challenger_name TEXT NOT NULL,
        opponent_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        turn_user_id TEXT,
        winner_id TEXT,
        challenger_hp INTEGER NOT NULL,
        challenger_max_hp INTEGER NOT NULL,
        challenger_mp INTEGER NOT NULL,
        challenger_max_mp INTEGER NOT NULL,
        opponent_hp INTEGER NOT NULL,
        opponent_max_hp INTEGER NOT NULL,
        opponent_mp INTEGER NOT NULL,
        opponent_max_mp INTEGER NOT NULL,
        challenger_guard INTEGER NOT NULL DEFAULT 0,
        opponent_guard INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_op_pvp_challenger
    ON op_pvp(challenger_id, status);

    CREATE INDEX IF NOT EXISTS idx_op_pvp_opponent
    ON op_pvp(opponent_id, status);
`);

const battleColumns = db.prepare("PRAGMA table_info(op_battles)").all();
if (!battleColumns.some(column => column.name === "enemy_intent")) {
    db.exec("ALTER TABLE op_battles ADD COLUMN enemy_intent TEXT");
}

const playerColumns = db.prepare("PRAGMA table_info(op_players)").all();

if (!playerColumns.some(column => column.name === "conqueror")) {
    db.exec("ALTER TABLE op_players ADD COLUMN conqueror INTEGER NOT NULL DEFAULT 0");
}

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

function normalizePiratePhone(value) {
    let digits = String(value || "")
        .split("@")[0]
        .split(":")[0]
        .replace(/\D/g, "");

    if (digits.startsWith("234")) {
        digits = "0" + digits.slice(3);
    } else if (digits.length === 10 && digits.startsWith("8")) {
        digits = "0" + digits;
    }

    return digits;
}

function isPirateKing(message) {
    // The adapter sets this only after verifying the sender as the bot owner.
    if (message && message.isBotOwner === true) {
        return true;
    }

    const candidates = [
        message && message.senderPhoneNumber,
        message && message.senderId
    ];

    return candidates.some(value =>
        normalizePiratePhone(value) === "08128170886"
    );
}

function getPlayer(message) {
    const id = String(message.senderId || "");

    if (!id) {
        throw new Error("Could not identify your WhatsApp account.");
    }

    const pirateKing = isPirateKing(message);

    console.log("[ONE PIECE PIRATE KING CHECK]", {
        pirateKing,
        ownerFlag: message.isBotOwner === true,
        senderPhonePresent: Boolean(message.senderPhoneNumber),
        senderLidPresent: Boolean(message.senderLid),
        senderIdDomain: String(message.senderId || "").split("@").pop() || null
    });
    const name = pirateKing
        ? "ROYALTY"
        : String(message.senderName || "Pirate").slice(0, 40);

    db.prepare(
        "INSERT OR IGNORE INTO op_players (user_id, username) VALUES (?, ?)"
    ).run(id, name);

    if (pirateKing) {
        db.prepare(
            "UPDATE op_players SET username = 'ROYALTY', level = 119, xp = 0, bounty = 5564800000, armament = 10, observation = 10, conqueror = 10 WHERE user_id = ?"
        ).run(id);

        db.prepare(`
            UPDATE op_battles
            SET
                player_hp = MIN(5000, player_hp + MAX(0, 5000 - player_max_hp)),
                player_max_hp = 5000,
                player_mp = MIN(2500, player_mp + MAX(0, 2500 - player_max_mp)),
                player_max_mp = 2500
            WHERE user_id = ?
        `).run(id);
    } else {
        db.prepare(
            "UPDATE op_players SET username = ? WHERE user_id = ?"
        ).run(name, id);
    }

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

    // Draw text as vector rectangles. This does not depend on system fonts.
    function bitmapText(value, centerX, topY, pixelSize, color, maxWidth) {
        const glyphs = {
            A:["01110","10001","10001","11111","10001","10001","10001"],
            B:["11110","10001","10001","11110","10001","10001","11110"],
            C:["01111","10000","10000","10000","10000","10000","01111"],
            D:["11110","10001","10001","10001","10001","10001","11110"],
            E:["11111","10000","10000","11110","10000","10000","11111"],
            F:["11111","10000","10000","11110","10000","10000","10000"],
            G:["01111","10000","10000","10111","10001","10001","01111"],
            H:["10001","10001","10001","11111","10001","10001","10001"],
            I:["11111","00100","00100","00100","00100","00100","11111"],
            J:["00111","00010","00010","00010","10010","10010","01100"],
            K:["10001","10010","10100","11000","10100","10010","10001"],
            L:["10000","10000","10000","10000","10000","10000","11111"],
            M:["10001","11011","10101","10101","10001","10001","10001"],
            N:["10001","11001","10101","10011","10001","10001","10001"],
            O:["01110","10001","10001","10001","10001","10001","01110"],
            P:["11110","10001","10001","11110","10000","10000","10000"],
            Q:["01110","10001","10001","10001","10101","10010","01101"],
            R:["11110","10001","10001","11110","10100","10010","10001"],
            S:["01111","10000","10000","01110","00001","00001","11110"],
            T:["11111","00100","00100","00100","00100","00100","00100"],
            U:["10001","10001","10001","10001","10001","10001","01110"],
            V:["10001","10001","10001","10001","10001","01010","00100"],
            W:["10001","10001","10001","10101","10101","10101","01010"],
            X:["10001","10001","01010","00100","01010","10001","10001"],
            Y:["10001","10001","01010","00100","00100","00100","00100"],
            Z:["11111","00001","00010","00100","01000","10000","11111"],
            0:["01110","10001","10011","10101","11001","10001","01110"],
            1:["00100","01100","00100","00100","00100","00100","01110"],
            2:["01110","10001","00001","00010","00100","01000","11111"],
            3:["11110","00001","00001","01110","00001","00001","11110"],
            4:["00010","00110","01010","10010","11111","00010","00010"],
            5:["11111","10000","10000","11110","00001","00001","11110"],
            6:["01110","10000","10000","11110","10001","10001","01110"],
            7:["11111","00001","00010","00100","01000","01000","01000"],
            8:["01110","10001","10001","01110","10001","10001","01110"],
            9:["01110","10001","10001","01111","00001","00001","01110"],
            "-":["00000","00000","00000","11111","00000","00000","00000"],
            ".":["00000","00000","00000","00000","00000","00110","00110"],
            ",":["00000","00000","00000","00000","00110","00110","00100"],
            "'":["00100","00100","00000","00000","00000","00000","00000"],
            ":":["00000","00110","00110","00000","00110","00110","00000"]
        };

        const normalized = String(value || "")
            .normalize("NFKD")
            .replace(/[\u0300-\u036f]/g, "")
            .toUpperCase()
            .replace(/[^A-Z0-9 ,.':-]/g, " ")
            .replace(/\s+/g, " ")
            .trim();

        if (!normalized) return "";

        const chars = Array.from(normalized);
        let unit = pixelSize;
        const naturalWidth = chars.length * 6 * unit - unit;

        if (maxWidth && naturalWidth > maxWidth) {
            unit = maxWidth / (chars.length * 6 - 1);
        }

        const width = chars.length * 6 * unit - unit;
        const left = centerX - width / 2;
        const rectangles = [];

        chars.forEach((char, index) => {
            const pattern = glyphs[char];
            if (!pattern) return;

            pattern.forEach((line, row) => {
                for (let col = 0; col < 5; col++) {
                    if (line[col] === "1") {
                        rectangles.push(
                            `<rect x="${(left + (index * 6 + col) * unit).toFixed(2)}" ` +
                            `y="${(topY + row * unit).toFixed(2)}" ` +
                            `width="${unit.toFixed(2)}" height="${unit.toFixed(2)}" ` +
                            `fill="${color}"/>`
                        );
                    }
                }
            });
        });

        return `<g shape-rendering="crispEdges">${rectangles.join("")}</g>`;
    }

    let photoBuffer = null;

    if (typeof message.getProfilePicture === "function") {
        try {
            photoBuffer = await message.getProfilePicture();
        } catch (error) {
            console.warn("[ONE PIECE] Profile picture unavailable:", error.message);
        }
    }

    const displayName = String(player.username || "PIRATE")
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9 .'-]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .toUpperCase() || "PIRATE";

    const bounty = Number(player.bounty || 0).toLocaleString("en-US");

    const background = Buffer.from(`
        <svg width="900" height="1200" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id="paper" x1="0" y1="0" x2="0.9" y2="1">
                    <stop offset="0%" stop-color="#f3dfb5"/>
                    <stop offset="55%" stop-color="#e7c995"/>
                    <stop offset="100%" stop-color="#d2ad76"/>
                </linearGradient>
                <radialGradient id="wear">
                    <stop offset="0%" stop-color="#80532d" stop-opacity=".17"/>
                    <stop offset="100%" stop-color="#80532d" stop-opacity="0"/>
                </radialGradient>
            </defs>

            <rect width="900" height="1200" fill="url(#paper)"/>
            <ellipse cx="100" cy="180" rx="140" ry="180" fill="url(#wear)"/>
            <ellipse cx="800" cy="600" rx="130" ry="220" fill="url(#wear)"/>
            <ellipse cx="450" cy="1100" rx="300" ry="100" fill="url(#wear)"/>

            <rect x="20" y="20" width="860" height="1160"
                  fill="none" stroke="#382316" stroke-width="12"/>
            <rect x="39" y="39" width="822" height="1122"
                  fill="none" stroke="#876039" stroke-width="3"/>

            ${bitmapText("WANTED", 450, 65, 14, "#24170f", 790)}
            <path d="M105 180 H795" stroke="#392518" stroke-width="4"/>
            ${bitmapText("DEAD OR ALIVE", 450, 200, 6, "#392518", 700)}

            <rect x="160" y="280" width="580" height="520"
                  fill="#382316" stroke="#24170f" stroke-width="10"/>
            <rect x="173" y="293" width="554" height="494"
                  fill="none" stroke="#d4b27b" stroke-width="3"/>

            <rect x="100" y="800" width="700" height="80"
                  fill="#c7a16b" stroke="#49301d" stroke-width="5"/>
            <rect x="112" y="811" width="676" height="58"
                  fill="none" stroke="#876039" stroke-width="2"/>
            ${bitmapText(displayName, 450, 815, 8, "#24170f", 640)}

            <path d="M120 900 H780" stroke="#49301d" stroke-width="3"/>
            ${bitmapText("BOUNTY", 450, 920, 6, "#49301d", 600)}
            ${bitmapText("BERRIES", 450, 975, 5, "#49301d", 500)}
            ${bitmapText(bounty, 450, 1030, 10, "#24170f", 740)}
        </svg>
    `);
    let picture = null;

    if (photoBuffer && Buffer.isBuffer(photoBuffer)) {
        try {
            picture = await sharp(photoBuffer)
                .resize(540, 480, { fit: "cover", position: "centre" })
                .png()
                .toBuffer();
        } catch (error) {
            console.warn("[ONE PIECE] Could not process profile picture:", error.message);
        }
    }

    if (!picture) {
        const initials = displayName
            .split(/\s+/)
            .slice(0, 2)
            .map(part => part[0] || "")
            .join("") || "P";

        picture = Buffer.from(`
            <svg width="540" height="480" xmlns="http://www.w3.org/2000/svg">
                <rect width="540" height="480" fill="#60452c"/>
                <circle cx="270" cy="180" r="105" fill="#d7b77d"/>
                <path d="M75 480 Q100 280 270 290 Q440 280 465 480"
                      fill="#d7b77d"/>
                ${bitmapText(initials, 270, 145, 12, "#382719", 400)}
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
function healthBar(current, maximum, width = 12) {
    const ratio = maximum > 0
        ? Math.max(0, Math.min(1, current / maximum))
        : 0;

    const filled = Math.round(ratio * width);

    return "█".repeat(filled) + "░".repeat(width - filled);
}

function getHakiState(userId) {
    db.prepare(
        "INSERT OR IGNORE INTO op_haki_state (user_id) VALUES (?)"
    ).run(userId);

    return db.prepare(
        "SELECT * FROM op_haki_state WHERE user_id = ?"
    ).get(userId);
}

function getEnemyIntent() {
    return Math.random() < 0.35 ? "heavy strike" : "quick strike";
}

function ensureEnemyIntent(battle) {
    if (battle.enemy_intent) return battle;

    const intent = getEnemyIntent();

    db.prepare(
        "UPDATE op_battles SET enemy_intent = ? WHERE user_id = ?"
    ).run(intent, battle.user_id);

    return db.prepare(
        "SELECT * FROM op_battles WHERE user_id = ?"
    ).get(battle.user_id);
}

function battleDisplay(battle) {
    const haki = getHakiState(battle.user_id);

    const hakiText = haki.active_type && haki.active_turns > 0
        ? haki.active_type.toUpperCase() + " — " +
            haki.active_turns + " turns remaining"
        : "Inactive";

    const prediction =
        haki.active_type === "observation" && haki.active_turns > 0
            ? "\n\n👁️ OBSERVATION: Enemy is preparing a " +
                (battle.enemy_intent || "unknown attack") + "."
            : "";

    return (
        "👹 " + battle.enemy_name + "\n" +
        "HP: " + healthBar(battle.enemy_hp, battle.enemy_max_hp) +
            " " + battle.enemy_hp + "/" + battle.enemy_max_hp + "\n\n" +
        "❤️ Your HP: " +
            healthBar(battle.player_hp, battle.player_max_hp) +
            " " + battle.player_hp + "/" + battle.player_max_hp + "\n" +
        "💙 Your MP: " +
            healthBar(battle.player_mp, battle.player_max_mp) +
            " " + battle.player_mp + "/" + battle.player_max_mp + "\n" +
        "🔥 Haki: " + hakiText + prediction
    );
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
            `📊 .${names.pirateprofile} — View your pirate profile\n` +
            `🎒 .${names.pirateinventory} — View your inventory\n` +
            `🍈 .${names.fruit} — Discover a Devil Fruit\n` +
            `🔥 .${names.haki} — Train and activate all three Haki\n` +
            `⚔️ .${names.pvp} @player — Challenge another pirate\n` +
            `⚔️ .${names.pvp} accept/decline — Respond to a challenge\n` +
            `🏆 .${names.pirateboard} — Top pirates\n` +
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
                        (isPirateKing(message) ? "👑 The Pirate King. The throne is yours." : "Keep fighting to increase your bounty!")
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
                    "🔥 Armament Haki: " + player.armament + "/10\n" +
                    "👁️ Observation Haki: " + player.observation + "/10\n" +
                    "👑 Conqueror's Haki: " + player.conqueror + "/10"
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
        "Start a battle or choose your next combat action.",
        async ({ message, rawArgs, reply }) => {
            const player = getPlayer(message);
            const island = getIsland(player);
            const action = String(rawArgs || "").trim().toLowerCase();

            let battle = db.prepare(
                "SELECT * FROM op_battles WHERE user_id = ?"
            ).get(player.user_id);

            if (!battle) {
                const active = db.prepare(
                    "SELECT * FROM op_missions WHERE user_id = ? AND status = 'active' ORDER BY mission_id LIMIT 1"
                ).get(player.user_id);

                const mission = active &&
                    MISSIONS[active.mission_id] &&
                    MISSIONS[active.mission_id].island === player.island
                    ? MISSIONS[active.mission_id]
                    : null;

                const enemyName = mission
                    ? mission.enemy
                    : island.enemies[
                        Math.floor(Math.random() * island.enemies.length)
                    ];

                const enemyMaxHp = 100 + player.level * 18;
                const playerMaxHp = isPirateKing(message)
                    ? 5000
                    : 160 + player.level * 15;
                const maxMp = isPirateKing(message)
                    ? 2500
                    : 100 + player.level * 5;

                db.prepare(
                    "INSERT INTO op_battles (user_id, enemy_name, enemy_hp, enemy_max_hp, player_hp, player_max_hp, player_mp, player_max_mp, mission_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
                ).run(
                    player.user_id,
                    enemyName,
                    enemyMaxHp,
                    enemyMaxHp,
                    playerMaxHp,
                    playerMaxHp,
                    maxMp,
                    maxMp,
                    mission ? active.mission_id : null
                );

                battle = db.prepare(
                    "SELECT * FROM op_battles WHERE user_id = ?"
                ).get(player.user_id);

                
            }

            battle = ensureEnemyIntent(battle);

            if (!action || action === "start") {
                return reply(
                    "⚔️ *Encounter!*\n\n" +
                    battleDisplay(battle) +
                    "\n\n> Use *.fight attack | defend | special | flee*."
                );
            }

            const aliases = {
                a: "attack",
                d: "defend",
                s: "special",
                f: "flee"
            };

            const move = aliases[action] || action;

            if (!["attack", "defend", "special", "flee"].includes(move)) {
                return reply(
                    "❌ Choose attack, defend, special or flee."
                );
            }

            if (move === "flee") {
                if (Math.random() < 0.65) {
                    db.prepare(
                        "DELETE FROM op_battles WHERE user_id = ?"
                    ).run(player.user_id);

                    return reply(
                        "💨 You escaped from " + battle.enemy_name +
                        ".\nNo victory rewards earned."
                    );
                }

                const haki = getHakiState(player.user_id);
                const observationActive =
                    haki.active_type === "observation" &&
                    haki.active_turns > 0;

                const observation = Number(player.observation || 0);
                const intent = battle.enemy_intent || getEnemyIntent();

                const enemyDamage =
                    (intent === "heavy strike" ? 18 : 10) +
                    Math.floor(Math.random() * 11) +
                    Math.floor(player.level / 5);

                let received = enemyDamage;
                let fleeResult =
                    "❌ Escape failed! " + battle.enemy_name +
                    " catches you before you can get away.\n";

                if (
                    observationActive &&
                    Math.random() < Math.min(
                        0.85,
                        (intent === "heavy strike" ? 0.45 : 0.20) +
                        observation * 0.04
                    )
                ) {
                    received = 0;
                    fleeResult +=
                        "👁️ Observation Haki predicted the attack! You dodged it.\n";
                } else {
                    fleeResult +=
                        "👹 Enemy counterattacks!\n" +
                        "❤️ Damage received: " + received + "\n";
                }

                const remainingHp = Math.max(
                    0,
                    Number(battle.player_hp) - received
                );

                if (haki.active_turns > 0) {
                    db.prepare(
                        "UPDATE op_haki_state SET active_turns = MAX(0, active_turns - 1), active_type = CASE WHEN active_turns <= 1 THEN NULL ELSE active_type END WHERE user_id = ?"
                    ).run(player.user_id);
                }

                if (remainingHp <= 0) {
                    db.prepare(
                        "DELETE FROM op_battles WHERE user_id = ?"
                    ).run(player.user_id);

                    return reply(
                        fleeResult +
                        "\n💀 DEFEATED! You couldn't escape.\n" +
                        "No victory rewards earned."
                    );
                }

                db.prepare(
                    "UPDATE op_battles SET player_hp = ?, enemy_intent = ? WHERE user_id = ?"
                ).run(
                    remainingHp,
                    getEnemyIntent(),
                    player.user_id
                );

                battle = db.prepare(
                    "SELECT * FROM op_battles WHERE user_id = ?"
                ).get(player.user_id);

                return reply(
                    fleeResult + "\n" +
                    battleDisplay(battle) +
                    "\n\n.fight attack\n.fight defend\n" +
                    ".fight special\n.fight flee"
                );
            }

            let enemyHp = battle.enemy_hp;
            let playerHp = battle.player_hp;
            let playerMp = battle.player_mp;
            let result = "";

            const defending = move === "defend";
            const haki = getHakiState(player.user_id);

            const activeHaki = haki.active_turns > 0
                ? haki.active_type
                : null;

            const armament = Number(player.armament || 0);
            const observation = Number(player.observation || 0);
            const conqueror = Number(player.conqueror || 0);

            if (move === "attack") {
                let damage =
                    20 + player.level * 3 +
                    Math.floor(Math.random() * 13);

                if (activeHaki === "armament") {
                    damage += armament * 4;
                    result += "🔥 Armament Haki strengthens your attack!\n";
                } else if (activeHaki === "conqueror") {
                    damage += conqueror * 7;
                    result += "👑 CONQUEROR'S HAKI — OVERWHELMING WILL!\n";
                }

                enemyHp = Math.max(0, enemyHp - damage);
                result += "⚔️ You dealt " + damage + " damage!\n";
            }

            if (defending) {
                result =
                    "🛡️ You take a defensive stance!\n" +
                    "Incoming damage will be reduced.\n";
            }

            if (move === "special") {
                if (!activeHaki) {
                    return reply(
                        "⚠️ You need active Haki for a special attack.\n" +
                        "Activate it with .haki or .haki observation."
                    );
                }

                if (playerMp < 30) {
                    return reply("💧 You need 30 MP for a special attack.");
                }

                let damage =
                    42 + player.level * 5 +
                    Math.floor(Math.random() * 16);

                if (activeHaki === "armament") {
                    damage += armament * 12;
                    result += "🔥 ARMAMENT HAKI — POWER AMPLIFIED!\n";
                } else if (activeHaki === "observation") {
                    damage += observation * 5;
                    result += "👁️ OBSERVATION HAKI — PREDICTIVE STRIKE!\n";
                } else if (activeHaki === "conqueror") {
                    damage += conqueror * 15;
                    result += "👑 CONQUEROR'S HAKI — SUPREME SPECIAL ATTACK!\n";
                }

                enemyHp = Math.max(0, enemyHp - damage);
                playerMp -= 30;

                result += "🌪️ Special attack dealt " + damage + " damage!\n";
            }

            if (enemyHp > 0) {
                const enemyIntent = battle.enemy_intent || getEnemyIntent();

                const enemyDamage =
                    (enemyIntent === "heavy strike" ? 18 : 10) +
                    Math.floor(Math.random() * 11) +
                    Math.floor(player.level / 5);

                let received = enemyDamage;

                if (defending) {
                    received = Math.max(1, Math.floor(enemyDamage * 0.4));
                    result += "🛡️ Your guard reduces the incoming attack!\n";
                } else if (activeHaki === "observation") {
                    const intentDodgeBonus =
                        enemyIntent === "heavy strike" ? 0.30 : 0.05;

                    const dodgeChance = Math.min(
                        0.85,
                        (enemyIntent === "heavy strike" ? 0.45 : 0.20) +
                        observation * 0.04 +
                        intentDodgeBonus * 0.0
                    );

                    if (Math.random() < dodgeChance) {
                        received = 0;

                        const counterDamage =
                            6 + observation * 3 +
                            Math.floor(Math.random() * 8);

                        enemyHp = Math.max(0, enemyHp - counterDamage);

                        result +=
                            "👁️ OBSERVATION HAKI!\n" +
                            "You predicted and dodged the attack!\n" +
                            "⚡ Counterattack dealt " +
                            counterDamage + " damage!\n";
                    }
                }

                playerHp = Math.max(0, playerHp - received);

                if (received > 0) {
                    result +=
                        "👹 " + battle.enemy_name + " counterattacks!\n" +
                        "❤️ Damage received: " + received + "\n";
                }
            }

            if (haki.active_turns > 0) {
                db.prepare(
                    "UPDATE op_haki_state SET active_turns = MAX(0, active_turns - 1), active_type = CASE WHEN active_turns <= 1 THEN NULL ELSE active_type END WHERE user_id = ?"
                ).run(player.user_id);
            }

            /* Victory is checked after Observation Haki counterattacks. */

            if (enemyHp <= 0) {
                const fresh = getPlayer(message);
                const levels = addProgress(fresh, island.xp, island.reward);

                const now = Date.now();

                const cooldown = db.prepare(
                    "SELECT last_award FROM op_bounty_cooldowns WHERE user_id = ?"
                ).get(player.user_id);

                const bountyEligible = !cooldown ||
                    now - Number(cooldown.last_award) >= 10 * 60 * 1000;

                const bountyAward = bountyEligible
                    ? 10 + Math.floor(Math.random() * 16)
                    : 0;

                db.prepare(
                    "UPDATE op_players SET kills = kills + 1 WHERE user_id = ?"
                ).run(player.user_id);

                if (bountyEligible) {
                    db.prepare(
                        "INSERT INTO op_bounty_cooldowns (user_id, last_award) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET last_award = excluded.last_award"
                    ).run(player.user_id, now);

                    if (!isPirateKing(message)) {
                        db.prepare(
                            "UPDATE op_players SET bounty = bounty + ? WHERE user_id = ?"
                        ).run(bountyAward, player.user_id);
                    }
                }

                let missionText = "";

                if (battle.mission_id) {
                    const mission = MISSIONS[battle.mission_id];

                    const current = db.prepare(
                        "SELECT * FROM op_missions WHERE user_id = ? AND mission_id = ?"
                    ).get(player.user_id, battle.mission_id);

                    if (mission && current && current.status === "active") {
                        const next = current.progress + 1;

                        if (next >= mission.target) {
                            db.prepare(
                                "UPDATE op_missions SET progress = ?, status = 'completed' WHERE user_id = ? AND mission_id = ?"
                            ).run(next, player.user_id, battle.mission_id);

                            addProgress(
                                getPlayer(message),
                                mission.xp,
                                mission.reward
                            );

                            missionText =
                                "\n\n🏆 MISSION COMPLETE!\n" +
                                mission.name +
                                "\n💰 +" + mission.reward + " Berries" +
                                "\n✨ +" + mission.xp + " XP";
                        } else {
                            db.prepare(
                                "UPDATE op_missions SET progress = ? WHERE user_id = ? AND mission_id = ?"
                            ).run(next, player.user_id, battle.mission_id);

                            missionText =
                                "\n📜 Mission progress: " +
                                next + "/" + mission.target;
                        }
                    }
                }

                db.prepare(
                    "DELETE FROM op_battles WHERE user_id = ?"
                ).run(player.user_id);

                const bountyText = isPirateKing(message)
                    ? "\n☠️ Pirate King bounty: 5,564,800,000 Berries"
                    : bountyAward
                        ? "\n☠️ +" + bountyAward + " Bounty"
                        : "\n☠️ Bounty reward on cooldown.";

                return reply(
                    result +
                    "\n\n🏆 ENEMY DEFEATED!\n" +
                    "✨ +" + island.xp + " XP\n" +
                    "💰 +" + island.reward + " Berries" +
                    bountyText +
                    (levels
                        ? "\n🎉 LEVEL UP! New level: " +
                            (fresh.level + levels)
                        : "") +
                    missionText
                );
            }

            if (playerHp <= 0) {
                db.prepare(
                    "DELETE FROM op_battles WHERE user_id = ?"
                ).run(player.user_id);

                return reply(
                    result +
                    "\n\n💀 DEFEATED!\n" +
                    battle.enemy_name +
                    " won this battle. No victory rewards earned."
                );
            }

            db.prepare(
                "UPDATE op_battles SET enemy_hp = ?, player_hp = ?, player_mp = ?, enemy_intent = ? WHERE user_id = ?"
            ).run(
                enemyHp,
                playerHp,
                playerMp,
                getEnemyIntent(),
                player.user_id
            );

            battle = db.prepare(
                "SELECT * FROM op_battles WHERE user_id = ?"
            ).get(player.user_id);

            return reply(
                result + "\n\n" +
                battleDisplay(battle) +
                "\n\n.fight attack\n.fight defend\n" +
                ".fight special\n.fight flee"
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
        "Activate, deactivate or train Haki.",
        async ({ message, rawArgs, reply }) => {
            const player = getPlayer(message);

            const args = String(rawArgs || "")
                .trim()
                .toLowerCase()
                .split(/\s+/)
                .filter(Boolean);

            const mode = args[0] || "armament";
            const type = args[1] || "armament";

            if (mode === "off") {
                db.prepare(
                    "UPDATE op_haki_state SET active_type = NULL, active_turns = 0 WHERE user_id = ?"
                ).run(player.user_id);

                return reply("🔥 Haki deactivated.");
            }

            if (player.level < 20) {
                return reply(
                    "🔒 HAKI IS NOT YET AWAKENED\n\n" +
                    "Haki unlocks at Level 20.\n" +
                    "Your current level: " + player.level
                );
            }

            if (mode === "train") {
                if (!["armament", "observation", "conqueror"].includes(type)) {
                    return reply(
                        "Use .haki train armament, " +
                        ".haki train observation or .haki train conqueror."
                    );
                }

                if (player.berries < 1500) {
                    return reply("Training requires 1,500 Berries.");
                }

                if (Number(player[type] || 0) >= 10) {
                    return reply(
                        type.toUpperCase() +
                        " Haki has reached the mastery cap of 10."
                    );
                }

                const trainingSql = {
                    armament:
                        "UPDATE op_players SET berries = berries - 1500, armament = armament + 1 WHERE user_id = ?",
                    observation:
                        "UPDATE op_players SET berries = berries - 1500, observation = observation + 1 WHERE user_id = ?",
                    conqueror:
                        "UPDATE op_players SET berries = berries - 1500, conqueror = conqueror + 1 WHERE user_id = ?"
                };

                db.prepare(trainingSql[type]).run(player.user_id);

                const updated = getPlayer(message);

                return reply(
                    "🔥 HAKI MASTERY INCREASED!\n\n" +
                    type.toUpperCase() + ": " + updated[type] + "/10\n" +
                    "💰 1,500 Berries spent."
                );
            }

            if (!["armament", "observation", "conqueror"].includes(mode)) {
                return reply(
                    "🔥 HAKI COMMANDS\n\n" +
                    ".haki — Activate Armament\n" +
                    ".haki observation — Activate Observation\n" +
                    ".haki conqueror — Activate Conqueror's Haki\n" +
                    ".haki off — Deactivate Haki\n" +
                    ".haki train armament — Train Armament\n" +
                    ".haki train observation — Train Observation\n" +
                    ".haki train conqueror — Train Conqueror's Haki"
                );
            }

            const mastery = Number(player[mode] || 0);

            if (mastery <= 0) {
                return reply(
                    "You haven't trained " + mode.toUpperCase() +
                    " Haki yet.\nTrain it with .haki train " + mode + "."
                );
            }

            db.prepare(
                "INSERT INTO op_haki_state (user_id, active_type, active_turns) VALUES (?, ?, 3) ON CONFLICT(user_id) DO UPDATE SET active_type = excluded.active_type, active_turns = excluded.active_turns"
            ).run(player.user_id, mode);

            const effects = {
                armament: "Your attacks deal additional damage.",
                observation: "You can predict, dodge and counter enemy attacks.",
                conqueror: "Your attacks carry overwhelming Conqueror's Haki power."
            };

            const effect = effects[mode];

            return reply(
                "🔥 " + mode.toUpperCase() + " HAKI ACTIVATED!\n\n" +
                "Mastery: " + mastery + "/10\n" +
                "Duration: 3 combat turns\n\n" +
                effect +
                "\n\nUse .fight to begin or continue your battle."
            );
        }
    );

    register(
        "pvp",
        "Challenge another player to a One Piece RPG duel.",
        async ({ message, rawArgs, reply }) => {
            try {
                if (!message.isGroup) {
                    return reply("⚠️ PvP challenges are available in groups only.");
                }

                const player = getPlayer(message);
                const userId = String(message.senderId || "");
                const args = String(rawArgs || "")
                    .trim()
                    .toLowerCase()
                    .split(/\s+/)
                    .filter(Boolean);

                const action = args[0] || "";
                const opponentId = String(
                    message.targetUserId || message.replyTargetId || ""
                );

                const findPending = db.prepare(`
                    SELECT * FROM op_pvp
                    WHERE opponent_id = ? AND status = 'pending'
                    ORDER BY rowid DESC LIMIT 1
                `);

                const findActive = db.prepare(`
                    SELECT * FROM op_pvp
                    WHERE (challenger_id = ? OR opponent_id = ?)
                    AND status = 'active'
                    ORDER BY rowid DESC LIMIT 1
                `);

                if (action === "accept" || action === "decline") {
                    const pending = findPending.get(userId);

                    if (!pending) {
                        return reply("⚠️ You have no pending PvP challenge.");
                    }

                    if (action === "decline") {
                        db.prepare(
                            "UPDATE op_pvp SET status = 'declined' WHERE duel_id = ?"
                        ).run(pending.duel_id);

                        return reply(
                            "🏴‍☠️ PvP challenge declined.\n" +
                            pending.challenger_name + " has been notified."
                        );
                    }

                    if (isPirateKing(message)) {
                        db.prepare(`
                            UPDATE op_pvp
                            SET status = 'active',
                                turn_user_id = challenger_id,
                                opponent_hp = 5000,
                                opponent_max_hp = 5000,
                                opponent_mp = 2500,
                                opponent_max_mp = 2500
                            WHERE duel_id = ? AND opponent_id = ?
                        `).run(pending.duel_id, userId);
                    } else {
                        db.prepare(
                            "UPDATE op_pvp SET status = 'active', turn_user_id = challenger_id WHERE duel_id = ?"
                        ).run(pending.duel_id);
                    }

                    return reply(
                        "⚔️ DUEL ACCEPTED!\n\n" +
                        pending.challenger_name + " VS " +
                        pending.opponent_name + "\n\n" +
                        "The challenger takes the first turn.\n" +
                        "Use .pvp attack, .pvp defend or .pvp special.\n" +
                        "Use .pvp status to view the duel."
                    );
                }

                if (action === "status") {
                    const duel = findActive.get(userId, userId);

                    if (!duel) {
                        const recent = db.prepare(`
                            SELECT * FROM op_pvp
                            WHERE challenger_id = ? OR opponent_id = ?
                            ORDER BY rowid DESC LIMIT 1
                        `).get(userId, userId);

                        return reply(
                            recent && recent.status === "complete"
                                ? "🏆 Last duel winner: " +
                                    (recent.winner_id === recent.challenger_id
                                        ? recent.challenger_name
                                        : recent.opponent_name)
                                : "You do not have an active PvP duel."
                        );
                    }

                    return reply(
                        "⚔️ PVP DUEL STATUS\n\n" +
                        "🏴‍☠️ " + duel.challenger_name + "\n" +
                        "❤️ HP: " + duel.challenger_hp + "/" +
                            duel.challenger_max_hp + "\n" +
                        "💙 MP: " + duel.challenger_mp + "/" +
                            duel.challenger_max_mp + "\n\n" +
                        "🏴‍☠️ " + duel.opponent_name + "\n" +
                        "❤️ HP: " + duel.opponent_hp + "/" +
                            duel.opponent_max_hp + "\n" +
                        "💙 MP: " + duel.opponent_mp + "/" +
                            duel.opponent_max_mp + "\n\n" +
                        "🎯 Turn: " +
                        (duel.turn_user_id === duel.challenger_id
                            ? duel.challenger_name
                            : duel.opponent_name)
                    );
                }

                if (["attack", "defend", "special"].includes(action)) {
                    const duel = findActive.get(userId, userId);

                    if (!duel) {
                        return reply("⚠️ You do not have an active PvP duel.");
                    }

                    if (duel.turn_user_id !== userId) {
                        return reply("⏳ It is not your turn yet.");
                    }

                    const isChallenger = duel.challenger_id === userId;
                    const opponentUserId = isChallenger
                        ? duel.opponent_id
                        : duel.challenger_id;

                    const ownHp = Number(
                        isChallenger ? duel.challenger_hp : duel.opponent_hp
                    );
                    const opponentHp = Number(
                        isChallenger ? duel.opponent_hp : duel.challenger_hp
                    );
                    let ownMp = Number(
                        isChallenger ? duel.challenger_mp : duel.opponent_mp
                    );

                    const ownGuard = Number(
                        isChallenger ? duel.challenger_guard : duel.opponent_guard
                    );
                    const opponentGuard = Number(
                        isChallenger ? duel.opponent_guard : duel.challenger_guard
                    );

                    if (action === "defend") {
                        if (isChallenger) {
                            db.prepare(`
                                UPDATE op_pvp
                                SET challenger_guard = 1,
                                    turn_user_id = opponent_id
                                WHERE duel_id = ?
                            `).run(duel.duel_id);
                        } else {
                            db.prepare(`
                                UPDATE op_pvp
                                SET opponent_guard = 1,
                                    turn_user_id = challenger_id
                                WHERE duel_id = ?
                            `).run(duel.duel_id);
                        }

                        return reply(
                            "🛡️ " + (isChallenger
                                ? duel.challenger_name
                                : duel.opponent_name) +
                            " takes a defensive stance.\n" +
                            "The next incoming attack will be reduced."
                        );
                    }

                    let damage = action === "special"
                        ? 42 + Number(player.level) * 5 +
                            Math.floor(Math.random() * 16)
                        : 20 + Number(player.level) * 3 +
                            Math.floor(Math.random() * 13);

                    if (action === "special" && ownMp < 30) {
                        return reply("💧 You need at least 30 MP for a special attack.");
                    }

                    const ownHaki = getHakiState(userId);
                    const defenderHaki = getHakiState(opponentUserId);
                    const activeHaki = ownHaki.active_turns > 0
                        ? ownHaki.active_type
                        : null;

                    if (action === "special") {
                        ownMp -= 30;
                    }

                    if (activeHaki === "armament") {
                        damage += Number(player.armament || 0) *
                            (action === "special" ? 12 : 4);
                    } else if (activeHaki === "observation") {
                        damage += Number(player.observation || 0) *
                            (action === "special" ? 5 : 2);
                    } else if (activeHaki === "conqueror") {
                        damage += Number(player.conqueror || 0) *
                            (action === "special" ? 15 : 7);
                    }

                    let received = damage;
                    let combatText = action === "special"
                        ? "🌪️ Special attack launched!\n"
                        : "⚔️ Attack launched!\n";

                    if (opponentGuard > 0) {
                        received = Math.max(1, Math.floor(received * 0.4));
                        combatText += "🛡️ The opponent's guard reduced the damage!\n";
                    } else if (
                        defenderHaki.active_type === "observation" &&
                        defenderHaki.active_turns > 0
                    ) {
                        const defender = db.prepare(
                            "SELECT observation FROM op_players WHERE user_id = ?"
                        ).get(opponentUserId);

                        const dodgeChance = Math.min(
                            0.75,
                            0.15 + Number(defender?.observation || 0) * 0.05
                        );

                        if (Math.random() < dodgeChance) {
                            received = 0;
                            combatText += "👁️ Observation Haki predicted and dodged the attack!\n";
                        }
                    }

                    const remainingHp = Math.max(0, opponentHp - received);
                    const winner = remainingHp <= 0 ? userId : null;
                    const nextTurn = winner
                        ? null
                        : opponentUserId;

                    if (isChallenger) {
                        db.prepare(`
                            UPDATE op_pvp
                            SET challenger_mp = ?,
                                opponent_hp = ?,
                                opponent_guard = 0,
                                turn_user_id = ?,
                                status = ?,
                                winner_id = ?
                            WHERE duel_id = ?
                        `).run(
                            ownMp,
                            remainingHp,
                            nextTurn,
                            winner ? "complete" : "active",
                            winner,
                            duel.duel_id
                        );
                    } else {
                        db.prepare(`
                            UPDATE op_pvp
                            SET opponent_mp = ?,
                                challenger_hp = ?,
                                challenger_guard = 0,
                                turn_user_id = ?,
                                status = ?,
                                winner_id = ?
                            WHERE duel_id = ?
                        `).run(
                            ownMp,
                            remainingHp,
                            nextTurn,
                            winner ? "complete" : "active",
                            winner,
                            duel.duel_id
                        );
                    }

                    if (ownHaki.active_turns > 0) {
                        db.prepare(`
                            UPDATE op_haki_state
                            SET active_turns = MAX(0, active_turns - 1),
                                active_type = CASE
                                    WHEN active_turns <= 1 THEN NULL
                                    ELSE active_type
                                END
                            WHERE user_id = ?
                        `).run(userId);
                    }

                    if (winner) {
                        return reply(
                            combatText +
                            "\n💥 Damage dealt: " + received +
                            "\n\n🏆 DUEL COMPLETE!\n" +
                            (isChallenger
                                ? duel.challenger_name
                                : duel.opponent_name) +
                            " wins the PvP duel!"
                        );
                    }

                    return reply(
                        combatText +
                        "💥 Damage dealt: " + received + "\n" +
                        "❤️ Opponent HP remaining: " + remainingHp + "\n\n" +
                        "⏳ It is now your opponent's turn."
                    );
                }

                if (action && !opponentId) {
                    return reply(
                        "⚔️ PVP COMMANDS\n\n" +
                        ".pvp @player — Challenge a player\n" +
                        ".pvp accept — Accept a challenge\n" +
                        ".pvp decline — Decline a challenge\n" +
                        ".pvp attack — Normal attack\n" +
                        ".pvp defend — Guard against an attack\n" +
                        ".pvp special — Special attack (30 MP)\n" +
                        ".pvp status — View duel status"
                    );
                }

                if (!opponentId) {
                    return reply(
                        "⚔️ CHALLENGE A PIRATE\n\n" +
                        "Mention a player or reply to their message:\n" +
                        ".pvp @player"
                    );
                }

                if (opponentId === userId) {
                    return reply("😂 You cannot challenge yourself.");
                }

                const existing = db.prepare(`
                    SELECT duel_id FROM op_pvp
                    WHERE (challenger_id = ? OR opponent_id = ?
                        OR challenger_id = ? OR opponent_id = ?)
                    AND status IN ('pending', 'active')
                    LIMIT 1
                `).get(userId, userId, opponentId, opponentId);

                if (existing) {
                    return reply(
                        "⚠️ One of these players already has a pending or active duel."
                    );
                }

                const opponent = db.prepare(
                    "SELECT * FROM op_players WHERE user_id = ?"
                ).get(opponentId);

                const opponentName = String(
                    opponent?.username || "Pirate"
                ).slice(0, 40);

                db.prepare(`
                    INSERT OR IGNORE INTO op_players (user_id, username)
                    VALUES (?, ?)
                `).run(opponentId, opponentName);

                const challengerMaxHp = isPirateKing(message)
                    ? 5000
                    : 160 + Number(player.level) * 15;

                const challengerMaxMp = isPirateKing(message)
                    ? 2500
                    : 100 + Number(player.level) * 5;

                const opponentIsPirateKing = Boolean(
                    opponent &&
                    String(opponent.username || "").toUpperCase() === "ROYALTY" &&
                    Number(opponent.level) === 119 &&
                    Number(opponent.bounty) >= 5564800000 &&
                    Number(opponent.armament) >= 10 &&
                    Number(opponent.observation) >= 10 &&
                    Number(opponent.conqueror) >= 10
                );

                const opponentMaxHp = opponentIsPirateKing
                    ? 5000
                    : 160 + Number(opponent?.level || 1) * 15;

                const opponentMaxMp = opponentIsPirateKing
                    ? 2500
                    : 100 + Number(opponent?.level || 1) * 5;

                const duelId = Date.now() + "-" +
                    Math.random().toString(36).slice(2, 9);

                db.prepare(`
                    INSERT INTO op_pvp (
                        duel_id,
                        challenger_id,
                        opponent_id,
                        challenger_name,
                        opponent_name,
                        status,
                        challenger_hp,
                        challenger_max_hp,
                        challenger_mp,
                        challenger_max_mp,
                        opponent_hp,
                        opponent_max_hp,
                        opponent_mp,
                        opponent_max_mp
                    )
                    VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?)
                `).run(
                    duelId,
                    userId,
                    opponentId,
                    player.username,
                    opponentName,
                    challengerMaxHp,
                    challengerMaxHp,
                    challengerMaxMp,
                    challengerMaxMp,
                    opponentMaxHp,
                    opponentMaxHp,
                    opponentMaxMp,
                    opponentMaxMp
                );

                return reply({
                    text:
                        "⚔️ PVP CHALLENGE!\n\n" +
                        "🏴‍☠️ " + player.username +
                        " has challenged @" + opponentId.split("@")[0] + "!\n\n" +
                        "The opponent must respond with:\n" +
                        ".pvp accept\n" +
                        ".pvp decline",
                    mentions: [opponentId]
                });
            } catch (error) {
                console.error("[ONE PIECE PVP ERROR]", error);
                return reply("⚠️ The PvP action could not be completed.");
            }
        },
        "piratepvp"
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