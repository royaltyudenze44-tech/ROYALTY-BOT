
const path = require("path");

function randomItem(items) {
    return items[Math.floor(Math.random() * items.length)];
}

function randomPercentage() {
    return Math.floor(Math.random() * 101);
}

function makeMeter(percentage) {
    const filled = Math.round(percentage / 10);
    return `[${"■".repeat(filled)}${"□".repeat(10 - filled)}]`;
}

function createAnalysis(type, targetId) {
    const percentage = randomPercentage();
    const username = String(targetId).split("@")[0];
    const isGay = type === "gay";

    const title = isGay
        ? "🌈 𝗚𝗔𝗬 𝗔𝗡𝗔𝗟𝗬𝗦𝗜𝗦 🌈"
        : "🩷 𝗟𝗘𝗦𝗕𝗜𝗔𝗡 𝗔𝗡𝗔𝗟𝗬𝗦𝗜𝗦 🩷";

    const label = isGay
        ? "𝗚𝗮𝘆𝗻𝗲𝘀𝘀"
        : "𝗟𝗲𝘀𝗯𝗶𝗮𝗻 𝗩𝗶𝗯𝗲";

    return {
        text:
            `╔═ ❰ ${title} ❱ ═╗\n` +
            `║\n` +
            `║ 🏳️‍🌈 𝗔𝗻𝗮𝗹𝘆𝘇𝗶𝗻𝗴 @${username}\n` +
            `║ ❤️ ${label}: ${percentage}%\n` +
            `║ ${makeMeter(percentage)} 💖\n` +
            `║\n` +
            `╚═════════════╝`,
        mentions: [targetId]
    };
}

function createScore(title, label, percentage, extra = "") {
    return (
        `${title}\n\n` +
        `${label}: ${percentage}%\n` +
        `${makeMeter(percentage)}\n` +
        (extra ? `\n${extra}` : "")
    );
}

const animeCharacters = [
    {
        name: "Rimuru Tempest",
        anime: "That Time I Got Reincarnated as a Slime",
        ability: "Predator and Great Sage"
    },
    {
        name: "Monkey D. Luffy",
        anime: "One Piece",
        ability: "Gear Fifth"
    },
    {
        name: "Roronoa Zoro",
        anime: "One Piece",
        ability: "Three-Sword Style"
    },
    {
        name: "Satoru Gojo",
        anime: "Jujutsu Kaisen",
        ability: "Limitless and Six Eyes"
    },
    {
        name: "Naruto Uzumaki",
        anime: "Naruto",
        ability: "Sage Mode"
    },
    {
        name: "Ichigo Kurosaki",
        anime: "Bleach",
        ability: "Bankai"
    },
    {
        name: "Levi Ackerman",
        anime: "Attack on Titan",
        ability: "Exceptional combat skills"
    },
    {
        name: "Anya Forger",
        anime: "Spy x Family",
        ability: "Telepathy"
    },
    {
        name: "Tanjiro Kamado",
        anime: "Demon Slayer",
        ability: "Water and Sun Breathing"
    },
    {
        name: "Killua Zoldyck",
        anime: "Hunter x Hunter",
        ability: "Godspeed"
    },

];

const povs = [
    "POV: You said 'I'm almost there' but you haven't left home.",
    "POV: The lecturer says the test is simple, then writes a whole textbook on the board.",
    "POV: Your phone reaches 1% and suddenly every second matters.",
    "POV: You finally understand the assignment five minutes before submission.",
    "POV: Someone says 'I have a quick question' and starts a two-hour conversation."
];

const darkJokes = [
    "My calendar and I have trust issues. It keeps reminding me of deadlines.",
    "The Wi-Fi disappeared. The whole house started discovering each other again.",
    "My alarm clock is the only thing brave enough to challenge me every morning.",
    "I asked my computer for a break. It gave me a loading screen."
];

const truths = [
    "What is one goal you really want to achieve?",
    "What is a skill you wish you could master instantly?",
    "What is the funniest thing that happened to you recently?",
    "If you could visit any country, where would you go?",
    "What is one thing you are proud of?"
];

const dares = [
    "Describe your day using only five emojis.",
    "Send a kind compliment to someone in the group.",
    "Type your next message using only capital letters.",
    "Share a song you have been listening to lately.",
    "Let the group choose your status emoji for the next ten minutes."
];

const commands = [
    {
        name: "gay",
        description: "Run a random gay analysis on a mentioned user.",
        async execute({ message, reply }) {
            const target = message.targetUserId || message.replyTargetId || message.senderMentionId || message.senderId;

            if (!target) {
                await reply("Mention someone to use this command.");
                return;
            }

            await reply(createAnalysis("gay", target));
        }
    },
    {
        name: "lesbian",
        description: "Run a random lesbian analysis on a mentioned user.",
        async execute({ message, reply }) {
            const target = message.targetUserId || message.replyTargetId || message.senderMentionId || message.senderId;

            if (!target) {
                await reply("Mention someone to use this command.");
                return;
            }

            await reply(createAnalysis("lesbian", target));
        }
    },
    {
        name: "simp",
        description: "Check a random simp score.",
        async execute({ message, reply }) {
            const target = message.targetUserId || message.replyTargetId || message.senderMentionId || message.senderId;

            if (!target) {
                await reply("Mention someone to check their score.");
                return;
            }

            const score = randomPercentage();

            await reply({
                text:
                    `💘 𝗦𝗜𝗠𝗣 𝗠𝗘𝗧𝗘𝗥\n\n` +
                    `Analyzing @${String(target).split("@")[0]}\n` +
                    `Simp level: ${score}%\n` +
                    `${makeMeter(score)}`,
                mentions: [target]
            });
        }
    },
    {
        name: "skill",
        description: "Generate a random skill rating.",
        async execute({ message, reply }) {
            const score = randomPercentage();
            await reply(createScore("⚡ 𝗦𝗞𝗜𝗟𝗟 𝗠𝗘𝗧𝗘𝗥", "Skill level", score));
        }
    },
    {
        name: "duality",
        description: "Generate a random duality score.",
        async execute({ reply }) {
            const score = randomPercentage();
            await reply(createScore("☯️ 𝗗𝗨𝗔𝗟𝗜𝗧𝗬 𝗠𝗘𝗧𝗘𝗥", "Duality", score));
        }
    },
    {
        name: "gen",
        description: "Generate a random anime character profile.",
        async execute({ reply }) {
            const character = randomItem(animeCharacters);

            await reply(
                `🌌 𝗔𝗡𝗜𝗠𝗘 𝗖𝗛𝗔𝗥𝗔𝗖𝗧𝗘𝗥 𝗚𝗘𝗡𝗘𝗥𝗔𝗧𝗢𝗥\n\n` +
                `👤 Name: ${character.name}\n` +
                `🎬 Anime: ${character.anime}\n` +
                `⚡ Ability: ${character.ability}`
            );
        }
    },
    {
        name: "pov",
        description: "Get a random point of view.",
        async execute({ reply }) {
            await reply(`🎭 𝗣𝗢𝗩\n\n${randomItem(povs)}`);
        }
    },
    {
        name: "social",
        description: "Check a random social energy score.",
        async execute({ reply }) {
            const score = randomPercentage();
            await reply(createScore("🗣️ 𝗦𝗢𝗖𝗜𝗔𝗟 𝗠𝗘𝗧𝗘𝗥", "Social energy", score));
        }
    },
    {
        name: "relation",
        description: "Generate a random relationship status.",
        async execute({ reply }) {
            const statuses = [
                "Single and enjoying the peace.",
                "Relationship status: classified.",
                "Currently accepting good vibes.",
                "Waiting for the next plot twist.",
                "Focused on personal growth."
            ];

            await reply(`💞 𝗥𝗘𝗟𝗔𝗧𝗜𝗢𝗡 𝗦𝗧𝗔𝗧𝗨𝗦\n\n${randomItem(statuses)}`);
        }
    },
    {
        name: "pp",
        description: "Check your random power level.",
        async execute({ reply }) {
            const score = randomPercentage();
            await reply(createScore("💥 𝗣𝗢𝗪𝗘𝗥 𝗟𝗘𝗩𝗘𝗟 𝗠𝗘𝗧𝗘𝗥", "Power level", score));
        }
    },
    {
        name: "darkjoke",
        description: "Get a dark but harmless joke.",
        async execute({ reply }) {
            await reply(`🌑 𝗗𝗔𝗥𝗞 𝗝𝗢𝗞𝗘\n\n${randomItem(darkJokes)}`);
        }
    },
    {
        name: "td",
        description: "Randomly choose Truth or Dare.",
        async execute({ reply }) {
            const isTruth = Math.random() < 0.5;
            const prompt = isTruth ? randomItem(truths) : randomItem(dares);

            await reply(
                `${isTruth ? "🟦 𝗧𝗥𝗨𝗧𝗛" : "🟥 𝗗𝗔𝗥𝗘"}\n\n${prompt}`
            );
        }
    },
    {
    name: "uno",
    description: "Send the UNO animated GIF.",
    async execute({ reply }) {
        await reply({
            gif: path.join(__dirname, "../../media/stickers/uno.gif")
        });
    }
},
    {
        name: "shootmeme",
        description: "Get a random shooting-themed meme.",
        async execute({ reply }) {
            await reply(randomItem([
                "🎯 ME: I never miss.\nALSO ME: Misses the easiest question in the exam.",
                "🎯 When the deadline approaches: suddenly everyone becomes a professional speedrunner.",
                "🎯 My motivation said 'fire!' then disappeared."
            ]));
        }
    },
    {
        name: "coolmeme",
        description: "Get a cool meme.",
        async execute({ reply }) {
            await reply(randomItem([
                "😎 WALK IN SILENCE. LET YOUR RESULTS MAKE THE NOISE.",
                "🗿 No panic. Just strategy.",
                "🔥 Confidence: 100%. Battery: 2%."
            ]));
        }
    },
    {
        name: "sadmeme",
        description: "Get a sad meme.",
        async execute({ reply }) {
            await reply(randomItem([
                "🥲 ME: I'll save money this week.\nALSO ME: Delivery notification.",
                "🌧️ When you finally understand the topic and the lecturer changes it.",
                "💔 My weekend ended before it even started."
            ]));
        }
    },
    {
        name: "triggered",
        description: "Get a triggered reaction meme.",
        async execute({ reply }) {
            await reply(randomItem([
                "🤬 WHEN SOMEONE SAYS 'IT'S EASY' AFTER YOU STRUGGLED FOR THREE HOURS.",
                "😤 Me after someone touches my food without asking.",
                "🔥 WHEN THE NETWORK STOPS RIGHT BEFORE YOU SEND THE FILE."
            ]));
        }
    },
    {
        name: "couplepp",
        description: "Compare two users' power levels.",
        async execute({ message, reply }) {
            const target = message.targetUserId || message.replyTargetId || message.senderMentionId || message.senderId;

            if (!target) {
                await reply("Mention someone to compare power levels.");
                return;
            }

            const firstScore = randomPercentage();
            const secondScore = randomPercentage();

            await reply({
                text:
                    `⚡ 𝗗𝗨𝗢 𝗣𝗢𝗪𝗘𝗥 𝗠𝗘𝗧𝗘𝗥 ⚡\n\n` +
                    `@${String(target).split("@")[0]}: ${firstScore}%\n` +
                    `${makeMeter(firstScore)}\n\n` +
                    `Combined power: ${Math.min(100, Math.round((firstScore + secondScore) / 2))}%\n` +
                    `${makeMeter(Math.round((firstScore + secondScore) / 2))}`,
                mentions: [target]
            });
        }
    }
];

function registerFunCommands(registry) {
    for (const command of commands) {
        registry.register(command);
    }
}

module.exports = registerFunCommands;
