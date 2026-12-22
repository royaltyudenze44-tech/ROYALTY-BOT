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
            "'":["00100","00100","00000","00000","00000","00000","00000"],
            ":":["00000","00110","00110","00000","00110","00110","00000"]
        };

        const normalized = String(value || "")
            .normalize("NFKD")
            .replace(/[\u0300-\u036f]/g, "")
            .toUpperCase()
            .replace(/[^A-Z0-9 .':-]/g, " ")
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
                    <stop offset="0%" stop-color="#f5e2b5"/>
                    <stop offset="50%" stop-color="#e4c58d"/>
                    <stop offset="100%" stop-color="#c49a62"/>
                </linearGradient>
                <radialGradient id="wear">
                    <stop offset="0%" stop-color="#704321" stop-opacity=".30"/>
                    <stop offset="100%" stop-color="#704321" stop-opacity="0"/>
                </radialGradient>
            </defs>

            <rect width="900" height="1200" fill="url(#paper)"/>
            <ellipse cx="75" cy="180" rx="130" ry="190" fill="url(#wear)"/>
            <ellipse cx="820" cy="480" rx="120" ry="210" fill="url(#wear)"/>
            <ellipse cx="430" cy="1120" rx="300" ry="100" fill="url(#wear)"/>
            <ellipse cx="130" cy="950" rx="85" ry="120" fill="url(#wear)"/>
            <ellipse cx="780" cy="130" rx="100" ry="100" fill="url(#wear)"/>

            <rect x="18" y="18" width="864" height="1164"
                  fill="none" stroke="#382316" stroke-width="14"/>
            <rect x="38" y="38" width="824" height="1124"
                  fill="none" stroke="#76502e" stroke-width="4"/>
            <rect x="48" y="48" width="804" height="1104"
                  fill="none" stroke="#a27a48" stroke-width="2"/>

            ${bitmapText("WANTED", 450, 105, 17, "#24170f", 790)}
            <path d="M85 185 H815" stroke="#392518" stroke-width="5"/>
            ${bitmapText("DEAD OR ALIVE", 450, 225, 8, "#392518", 700)}
            <path d="M110 270 H790" stroke="#392518" stroke-width="3"/>

            <rect x="160" y="280" width="580" height="520"
                  fill="#382316" stroke="#24170f" stroke-width="12"/>
            <rect x="172" y="292" width="556" height="496"
                  fill="none" stroke="#d4b27b" stroke-width="4"/>

            <path d="M85 825 L815 825 L790 935 L110 935 Z"
                  fill="#bd965d" stroke="#392518" stroke-width="8"/>
            <path d="M105 840 L795 840 L775 920 L125 920 Z"
                  fill="none" stroke="#79542e" stroke-width="3"/>
            ${bitmapText(displayName, 450, 875, 9, "#24170f", 650)}

            <path d="M120 965 H780" stroke="#392518" stroke-width="4"/>
            ${bitmapText("BOUNTY", 450, 1015, 7, "#49301d", 600)}
            ${bitmapText(bounty, 450, 1085, 13, "#24170f", 740)}
            ${bitmapText("BERRIES", 450, 1140, 6, "#49301d", 500)}

            <path d="M75 755 Q35 785 75 820 Q110 785 75 755
                     M825 755 Q865 785 825 820 Q790 785 825 755"
                  fill="none" stroke="#49301d" stroke-width="7"/>
            <path d="M75 950 Q35 985 75 1020 Q110 985 75 950
                     M825 950 Q865 985 825 1020 Q790 985 825 950"
                  fill="none" stroke="#49301d" stroke-width="7"/>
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