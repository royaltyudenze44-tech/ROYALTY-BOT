
const path = require("path");

const {
    getOrCreateGroup,
    getStats
} = require("../core/databaseManager");

const MENU_IMAGE = path.join(
    __dirname,
    "../../media/lucy-help.jpg"
);

const MOD_IMAGE = path.join(
    __dirname,
    "../../media/rimuru-mod.png"
);

const OWNER_IMAGE = path.join(
    __dirname,
    "../../media/rimuru-owner.png"
);

const MENU_SECTIONS = [
    {
        title: "GENERAL",
        commands: [
            "ping", "help", "rules", "stats",
            "about", "owner", "mod", "mods", "chatbot"
        ]
    },
    {
        title: "ECONOMY",
        commands: [
            "balance", "profile", "daily", "leaderboard"
        ]
    },
    {
        title: "FUN & INTERACTIONS",
        commands: [
            "hug", "wave", "laugh", "dance", "cry",
            "pat", "bonk", "kiss", "defeat", "lick",
            "punch", "joke", "truth", "dare", "wyr",
            "ship", "compliment", "fact", "meme",
            "gay", "lesbian", "simp", "skill",
            "duality", "gen", "pov", "social",
            "relation", "pp", "darkjoke", "td",
            "uno", "shootmeme", "coolmeme",
            "sadmeme", "triggered", "couplepp"
        ]
    },
    {
        title: "CARD CENTER",
        commands: ["card"]
    },
    {
        title: "GAME CENTER",
        commands: [
            "games", "ttt", "wordchain", "quiz",
            "rps", "guess", "join", "answer",
            "ganswer", "gstop"
        ]
    },
    {
        title: "ONE PIECE RPG",
        commands: [
            "pirate", "map", "islands", "travel", "npc",
            "mission", "accept", "fight", "pirateprofile",
            "pirateinventory", "fruit", "haki", "pvp",
            "pirateboard", "bounty"
        ]
    },
    {
        title: "MEDIA CENTER",
        commands: [
            "play", "confirm", "cancel", "pint", "ttk", "yt"
        ]
    },
    {
        title: "GROUP ADMIN",
        commands: [
            "kick", "delete", "antilink", "antism",
            "antigroupstatus", "warn", "resetwarn",
            "groupstats", "welcome", "setwelcome",
            "leave", "setleave", "purge", "blacklist",
            "promote", "demote", "mute", "unmute",
            "hidetag", "tagall", "activity", "active",
            "inactive", "open", "close", "news"
        ]
    }
]

function getPrivateSettings() {
    const moderatorNumbers = [
        ...String(process.env.MODERATOR_NUMBERS || "").split(","),
        ...String(process.env.MODERATOR_NUMBER || "").split(",")
    ]
        .map(number => String(number).replace(/\D/g, ""))
        .filter(Boolean);

    return {
        ownerNumber: String(process.env.OWNER_NUMBER || "")
            .replace(/\D/g, ""),
        moderatorNumbers: [...new Set(moderatorNumbers)]
    };
}

// ========================================
// BUILD WHATSAPP MENU CAPTION
// ========================================


const LUCY_MENU_HEADER = [
    "\u{1F451} Creator: Royalty",
    "\u{1F916} Name: Lucy",
    "\u2501".repeat(22)
].join("\n");

const MENU_GROUPS = [
    {
        title: "GENERAL",
        icon: "\u2728",
        commands: [
            "ping", "help", "menu2", "owner", "mod",
            "mods", "rules", "stats", "about", "chatbot"
        ]
    },
    {
        title: "REACTIONS",
        icon: "\u{1F3AD}",
        commands: [
            "reactions", "bonk", "cry", "dance", "defeat",
            "hug", "kiss", "laugh", "lick", "pat", "punch", "wave"
        ]
    },
    {
        title: "ECONOMY",
        icon: "\u{1F4B0}",
        commands: [
            "balance", "profile", "daily", "leaderboard"
        ]
    },
    {
        title: "FUN & INTERACTIONS",
        icon: "\u{1F389}",
        commands: [
            "joke", "truth", "dare", "wyr", "compliment",
            "fact", "meme", "ship", "gay", "lesbian", "simp",
            "skill", "duality", "gen", "pov", "social",
            "relation", "pp", "darkjoke", "td", "uno",
            "shootmeme", "coolmeme", "sadmeme", "triggered",
            "couplepp"
        ]
    },
    {
        title: "CARD CENTER",
        icon: "\u{1F0CF}",
        commands: ["card", "claim", "collection", "cardinfo"]
    },
    {
        title: "GAME CENTER",
        icon: "\u{1F3AE}",
        commands: [
            "games", "ttt", "move", "wordchain", "join",
            "word", "quiz", "answer", "rps", "guess",
            "ganswer", "gstop"
        ]
    },
    {
        title: "ONE PIECE RPG",
        icon: "\u{1F3F4}",
        commands: [
            "pirate", "map", "islands", "travel", "npc",
            "mission", "accept", "fight", "pirateprofile",
            "pirateinventory", "fruit", "haki", "pvp",
            "pirateboard", "bounty"
        ]
    },
    {
        title: "MEDIA CENTER",
        icon: "\u{1F3B5}",
        commands: ["pint", "yt", "play", "confirm", "cancel"]
    },
    {
        title: "GROUP ADMIN",
        icon: "\u{1F6E1}",
        commands: [
            "warn", "resetwarn", "mute", "unmute", "close",
            "open", "antilink", "welcome", "setwelcome",
            "leave", "setleave", "cardevent", "groupstats", "setrules"
        ]
    },
    {
        title: "TOOLS",
        icon: "\u{1F6E0}",
        commands: ["calc", "qr", "time", "password"]
    },
    {
        title: "ACTIVITY",
        icon: "\u{1F4CA}",
        commands: ["tm", "lm"]
    }
];

function buildMenuText() {
    return `╭━━✦ LUCY ✦━━╮
├ ☼ Prefix: .
├ ☼ Name: Lucy
├ ☼ Creator: Royalty
╰━━━━━━━━━━━━━━━━━━━╯

✨ GENERAL
├ ✦ .ping
├ ✦ .alive
├ ✦ .help / .menu
├ ✦ .menu2
├ ✦ .owner
├ ✦ .mod
├ ✦ .mods
├ ✦ .rules
├ ✦ .stats
├ ✦ .about
├ ✦ .chatbot on/off/status
├ ✦ .joke
├ ✦ .fact
├ ✦ .quote
├ ✦ .8ball QUESTION
├ ✦ .time
├ ✦ .afk REASON
━━━━━━━━━━━━━━━━━━━━
🎭 REACTIONS
├ ✦ .reactions
├ ✦ .bonk
├ ✦ .cry
├ ✦ .dance
├ ✦ .defeat
├ ✦ .hug
├ ✦ .kiss
├ ✦ .laugh
├ ✦ .lick
├ ✦ .pat
├ ✦ .punch
├ ✦ .wave
━━━━━━━━━━━━━━━━━━━━
🎮 ECONOMY
├ ✦ .reg
├ ✦ .accept
├ ✦ .reject
├ ✦ .balance
├ ✦ .profile
├ ✦ .daily
├ ✦ .rich
├ ✦ .work
├ ✦ .dep AMOUNT
├ ✦ .withdraw AMOUNT
├ ✦ .leaderboard / .lb
━━━━━━━━━━━━━━━━━━━━
👤 FUN & INTERACTIONS
├ ✦ .simp
├ ✦ .gay
├ ✦ .lesbian
├ ✦ .ship
├ ✦ .compliment
├ ✦ .skill
├ ✦ .duality
├ ✦ .gen
├ ✦ .pov
├ ✦ .social
├ ✦ .relation
├ ✦ .pp
├ ✦ .wouldyourather / .wyr
├ ✦ .darkjoke
├ ✦ .truth
├ ✦ .dare
├ ✦ .td
├ ✦ .uno
├ ✦ .meme
├ ✦ .shootmeme
├ ✦ .coolmeme
├ ✦ .sadmeme
├ ✦ .triggered
├ ✦ .couplepp
━━━━━━━━━━━━━━━━━━━━
🃏 CARD CENTER
├ ✦ .card
├ ✦ .claim
├ ✦ .collection
├ ✦ .cardinfo
├ ✦ .cardevent
━━━━━━━━━━━━━━━━━━━━
🎮 GAME CENTER
├ ✦ .games
├ ✦ .ttt
├ ✦ .move
├ ✦ .wordchain
├ ✦ .join
├ ✦ .word
├ ✦ .quiz
├ ✦ .answer
├ ✦ .rps
├ ✦ .guess
├ ✦ .ganswer
├ ✦ .gstop
━━━━━━━━━━━━━━━━━━━━
🏴‍☠️ ONE PIECE RPG
├ ✦ .pirate
├ ✦ .map
├ ✦ .islands
├ ✦ .travel starter/jungle/marine
├ ✦ .npc
├ ✦ .mission
├ ✦ .accept mission-id
├ ✦ .fight attack/defend/special/flee
├ ✦ .pirateprofile
├ ✦ .pirateinventory
├ ✦ .fruit
├ ✦ .haki
├ ✦ .haki observation
├ ✦ .haki conqueror
├ ✦ .haki off
├ ✦ .haki train armament/observation/conqueror
├ ✦ .pvp @player
├ ✦ .pvp accept/decline
├ ✦ .pvp attack/defend/special/status
├ ✦ .pirateboard
├ ✦ .bounty
━━━━━━━━━━━━━━━━━━━━
🎵 MEDIA CENTER
├ ✦ .pint
├ ✦ .yt
├ ✦ .ttk
├ ✦ .play
├ ✦ .confirm
├ ✦ .cancel
━━━━━━━━━━━━━━━━━━━━
🛡️ GROUP ADMIN
├ ✦ .kick
├ ✦ .delete
├ ✦ .warn
├ ✦ .resetwarn
├ ✦ .mute
├ ✦ .unmute
├ ✦ .promote
├ ✦ .demote
├ ✦ .close
├ ✦ .open
├ ✦ .antilink
├ ✦ .antism
├ ✦ .antigroupstatus
├ ✦ .welcome
├ ✦ .setwelcome
├ ✦ .leave
├ ✦ .setleave
├ ✦ .purge
├ ✦ .blacklist
├ ✦ .hidetag
├ ✦ .tagall
├ ✦ .cardevent
├ ✦ .groupstats
├ ✦ .setrules
├ ✦ .news
├ ✦ .activity
├ ✦ .active
├ ✦ .inactive
━━━━━━━━━━━━━━━━━━━━
🛠️ TOOLS
├ ✦ .calc
├ ✦ .qr
├ ✦ .password
├ ✦ .tm
├ ✦ .lm
━━━━━━━━━━━━━━━━━━━━
👑 CREATED BY ROYALTY
🤖 POWERED BY LUCY`;
}
const LUCY_HELP_PAGE_TWO =
    "Use .help to view the complete Lucy command menu.";
// ========================================
// REGISTER GENERAL COMMANDS
// ========================================

function registerGeneralCommands(registry) {

    registry.register({
        name: "bots",
        aliases: ["botlist"],
        description: "Display the Royalty Bot Network.",

        async execute({ reply, isOwner }) {
            if (!isOwner) {
                return reply("This command is restricted to the bot owner.");
            }

            await reply(
                "╭━━━「 ROYALTY BOT NETWORK 」━━━╮\n\n" +
                "LUCY 🟢\n" +
                "MAKIMA 🟢\n" +
                "RIMURU 🔴\n\n" +
                "━━━━━━━━━━━━━━━━━━━━"
            );
        }
    });


    // ========================================
    // PING
    // ========================================

    registry.register({
        name: "ping",
        aliases: ["test"],
        description: "Check Lucy's response latency.",

        async execute({ message, reply }) {
            const receivedAt = Number(message?.receivedAt);
            const latency = Number.isFinite(receivedAt) && receivedAt > 0
                ? Math.max(0, Date.now() - receivedAt)
                : 0;

            await reply(`pong ❄\n> ${latency}ms`);
        }
    });

    // ========================================
    // HELP / MENU
    // ========================================

    registry.register({
        name: "help",
        aliases: ["menu"],
        description: "Display the complete command menu.",

        async execute({ reply, commands, prefix }) {
            const menuCaption = buildMenuText();

        await reply({
            image: MENU_IMAGE,
            caption: menuCaption
        });
        }
    });

    // ========================================
        // TELEGRAM-STYLE SECOND MENU PAGE
    if (!registry.get("menu2")) {
        registry.register({
            name: "menu2",
            description: "Display Lucy's second menu page.",

            async execute({ reply }) {
                await reply({
                    image: MENU_IMAGE,
                    caption: LUCY_HELP_PAGE_TWO
                });
            }
        });
    }
// OWNER
    // ========================================

    registry.register({
        name: "owner",
        description: "Display the official bot owner contact.",

        async execute({ reply }) {
            const { ownerNumber } = getPrivateSettings();

            if (!ownerNumber) {
                await reply(
                    "⚠️ Owner contact has not been configured yet."
                );
                return;
            }

            const ownerLink = `https://wa.me/${ownerNumber}`;

            await reply({
                text:
                    "╭━━★彡 👑 BOT OWNER 彡★━━╮\n" +
                    "┃ NAME: ROYALTY\n" +
                    "┃ ROLE: FOUNDER & OWNER\n" +
                    "┃\n" +
                    "┃ Need to contact the creator?\n" +
                    "┃ MESSAGE ROYALTY:\n" +
                    `${ownerLink}\n` +
                    "╰━━━━━━━━━━━━━━━━━━━━╯\n\n" +
                    "💧 LUCY",
                image: OWNER_IMAGE
            });
        }
    });

    // ========================================
    // MODERATOR
    // ========================================

    registry.register({
        name: "mod",
        description: "Display the official moderator contact.",

        async execute({ reply }) {
            const { moderatorNumbers } = getPrivateSettings();

            if (!moderatorNumbers.length) {
                await reply(
                    "⚠️ No moderator has been configured yet."
                );
                return;
            }

            const formattedNumbers = moderatorNumbers
                .map((number, index) => `${index + 1}. +${number}`)
                .join("\n");

            await reply({
                text:
                    "⚠️ MODERATOR CONTACT ⚠️\n\n" +
                    "BEFORE CONTACTING THE MODERATOR:\n" +
                    "• Have a valid reason.\n" +
                    "• Do not send spam or repeated messages.\n" +
                    "• Explain your issue clearly.\n" +
                    "• Respect the moderator.\n\n" +
                    "VALID REASONS:\n" +
                    "• Reporting group problems.\n" +
                    "• Reporting bot malfunctions.\n" +
                    "• Requesting help with bot commands.\n" +
                    "• Reporting abuse or harassment.\n" +
                    "• Requesting help adding RIMURU to a group.\n\n" +
                    "━━━━━━━━━━━━━━━━━━━━\n" +
                    "MODERATOR NUMBERS:\n" +
                    `${formattedNumbers}\n` +
                    "━━━━━━━━━━━━━━━━━━━━\n" +
                    "💧 LUCY",
                image: MOD_IMAGE
            });
        }
    });

    // ========================================
    // MODERATOR LIST
    // ========================================

    registry.register({
        name: "mods",
        description: "Display the registered moderator.",

        async execute({ reply }) {
            const { moderatorNumbers } = getPrivateSettings();

            await reply(
                "🛡️ RIMURU MODERATOR LIST\n" +
                "━━━━━━━━━━━━━━━━━━━━\n" +
                (moderatorNumbers.length
                    ? moderatorNumbers
                        .map((number, index) => `${index + 1}. Moderator: +${number}`)
                        .join("\n")
                    : "No moderator configured.") +
                "\n━━━━━━━━━━━━━━━━━━━━\n" +
                "👑 Owner: ROYALTY"
            );
        }
    });

    // ========================================
    // GROUP RULES
    // ========================================

    registry.register({
        name: "rules",
        description: "Display the group's saved rules.",
        groupOnly: true,

        async execute({ message, reply }) {
            const group = getOrCreateGroup(
                message.groupId || "unknown-group",
                message.groupName || "Unknown Group"
            );

            await reply(
                `📜 ${group.group_name} RULES\n\n` +
                `${group.rules || "No group rules have been set yet."}\n\n` +
                "━━━━━━━━━━━━━━━━━━━━"
            );
        }
    });

    // ========================================
    // BOT STATISTICS
    // ========================================

    registry.register({
        name: "stats",
        description: "Display Lucy's engine statistics.",

        async execute({ reply }) {
            const stats = getStats();

            const details = Object.entries(stats)
                .map(([key, value]) => `${key}: ${value}`)
                .join("\n");

            await reply(
                "📊 RIMURU ENGINE STATISTICS\n" +
                "━━━━━━━━━━━━━━━━━━━━\n" +
                (details || "No statistics available.") +
                "\n━━━━━━━━━━━━━━━━━━━━"
            );
        }
    });

    // ========================================
    // ABOUT
    // ========================================

    registry.register({
        name: "about",
        description: "Display information about Lucy.",

        async execute({ reply }) {
            await reply(
                "💧 LUCY\n" +
                "リムル・テンペスト\n\n" +
                "A command-powered anime group assistant.\n\n" +
                "👑 Creator: ROYALTY\n" +
                "⚙️ Version: 1.0.0\n" +
                "🔹 Prefix: .\n\n" +
                "An unofficial fan-made anime bot."
            );
        }
    });

    // ========================================
    // FUN COMMANDS
    // ========================================

    const funCommands = [
        {
            name: "joke",
            description: "Get a random joke.",
            responses: [
                "Why did the computer go to the doctor? It had a virus! 😂",
                "Why was the math book sad? It had too many problems! 📚",
                "Why did the programmer quit? They didn't get arrays! 😭"
            ]
        },
        {
            name: "truth",
            description: "Get a random truth question.",
            responses: [
                "What is one thing you've never told your friends?",
                "What is your most embarrassing moment?",
                "What is one goal you really want to achieve?"
            ]
        },
        {
            name: "dare",
            description: "Get a friendly dare.",
            responses: [
                "Send a kind compliment to someone in this group.",
                "Describe yourself using only three emojis.",
                "Share your favourite song with the group."
            ]
        },
        {
            name: "wyr",
            aliases: ["wouldyourather"],
            description: "Play Would You Rather.",
            responses: [
                "Would you rather travel anywhere in the world or meet your favourite anime character?",
                "Would you rather have unlimited books or unlimited games?",
                "Would you rather be able to fly or become invisible?"
            ]
        },
        {
            name: "compliment",
            description: "Receive a random compliment.",
            responses: [
                "You bring positive energy wherever you go. ✨",
                "Your ideas and personality make you unique. 💙",
                "Keep being yourself. You have something valuable to offer. 🌟"
            ]
        },
        {
            name: "fact",
            description: "Get an interesting fact.",
            responses: [
                "Octopuses have three hearts. 🐙",
                "A day on Venus is longer than its year. 🪐",
                "Honey can remain edible for an extremely long time when properly stored. 🍯"
            ]
        },
        {
            name: "meme",
            description: "Get a random text meme.",
            responses: [
                "ME: I'll sleep early tonight.\nALSO ME AT 2 AM: One more video. 😭",
                "EXAM: Are you ready?\nME: Define ready. 💀",
                "WHEN THE WIFI STOPS:\nMy entire life flashes before my eyes. 😂"
            ]
        },
        {
            name: "ship",
            description: "Playfully match two people.",
            responses: []
        }
    ];

    for (const item of funCommands) {
        registry.register({
            name: item.name,
            aliases: item.aliases || [],
            description: item.description,

            async execute({ args, message, reply }) {
                if (item.name === "ship") {
                    const senderJid = message.senderMentionId || message.senderId;
                    const targetJid = message.targetUserId || message.replyTargetId;

                    const validMention = jid =>
                        typeof jid === "string" &&
                        /@(s\.whatsapp\.net|lid)$/.test(jid);

                    if (!validMention(senderJid) || !validMention(targetJid)) {
                        await reply(
                            "💞 *SHIP TEST* 💞\n\n" +
                            "Use `.ship @person` or reply to someone's message with `.ship`.\n" +
                            "Both people will be tagged!"
                        );
                        return;
                    }

                    if (senderJid === targetJid) {
                        await reply("😂 You can't ship someone with themselves!");
                        return;
                    }

                    const score = Math.floor(Math.random() * 101);
                    const filled = Math.round(score / 10);
                    const bar = "█".repeat(filled) + "░".repeat(10 - filled);

                    let vibe;
                    if (score >= 90) vibe = "Soulmate energy 💍";
                    else if (score >= 70) vibe = "Cute couple vibes 💕";
                    else if (score >= 50) vibe = "Sweet chemistry ✨";
                    else if (score >= 30) vibe = "Unexpected duo vibes 💗";
                    else vibe = "Chaotic duo vibes 😂";

                    const senderTag = `@${senderJid.split("@")[0]}`;
                    const targetTag = `@${targetJid.split("@")[0]}`;

                    const shipText =
                        "╔════════════════════\n" +
                        "║⌬ 💞 *SHIP TEST* 💞\n" +
                        `║ 💖 *Couple:* ${senderTag} + ${targetTag}\n` +
                        `║ ❤️ *Compatibility:* ${score}%\n` +
                        `║ ${bar} ✧\n` +
                        `║ ${vibe}\n` +
                        "╚════════════════════";

                    await reply({
                        text: shipText,
                        mentions: [senderJid, targetJid]
                    });

                    return;
                }

                const choice = item.responses[
                    Math.floor(Math.random() * item.responses.length)
                ];

                await reply(`🎉 ${choice}`);
            }
        });
    }
}

module.exports = registerGeneralCommands;
