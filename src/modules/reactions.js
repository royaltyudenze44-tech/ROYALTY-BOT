const {
    getReactionGif,
    getAvailableReactions
} = require("../core/gifManager");

function registerReactionCommands(registry) {
    const reactions = [
        { name: "hug", description: "Send a hug reaction.", word: "Hugs" },
        { name: "wave", description: "Send a waving reaction.", word: "Waves at" },
        { name: "laugh", description: "Send a laughing reaction.", word: "Laughs with" },
        { name: "dance", description: "Send a dance reaction.", word: "Dances with" },
        { name: "cry", description: "Send a crying reaction.", word: "Cries with" },
        { name: "pat", description: "Send a head-pat reaction.", word: "Pats" },
        { name: "bonk", description: "Send a bonk reaction.", word: "Bonks" },
        { name: "kiss", description: "Send a kiss reaction.", word: "Kisses" },
        { name: "defeat", description: "Send a defeat reaction.", word: "Defeats" },
        { name: "lick", description: "Send a funny reaction.", word: "Licks" },
        { name: "punch", description: "Send a punch reaction.", word: "Punches" }
    ];

    for (const reaction of reactions) {
        registry.register({
            name: reaction.name,
            description: reaction.description,

            async execute({ message, reply }) {
                const senderId = message.senderMentionId;
                const targetId =
                    message.targetUserId ||
                    message.replyTargetId;

                if (!message.isGroup) {
                    await reply("Anime reactions with two-person tags are available in groups.");
                    return;
                }

                if (!senderId || !targetId) {
                    await reply(
                        `To use .${reaction.name}, reply to someone's message or mention them.\n` +
                        `Example: .${reaction.name} @person`
                    );
                    return;
                }

                if (senderId === targetId) {
                    await reply("Choose another person for this reaction.");
                    return;
                }

                const gif = getReactionGif(reaction.name);

                if (!gif) {
                    await reply(`⚠️ The ${reaction.name} GIF is currently unavailable.`);
                    return;
                }

                const senderTag = `@${senderId.split("@")[0]}`;
                const targetTag = `@${targetId.split("@")[0]}`;

                await reply({
                    text: `${senderTag} ${reaction.message} to ${targetTag}!`,
                    gif,
                    mentions: [...new Set([senderId, targetId])]
                });
            }
        });
    }

    registry.register({
        name: "reactions",
        description: "Show available anime reactions.",

        async execute({ reply }) {
            const available = getAvailableReactions();

            const menu = available.map(item =>
                `${item.ready ? "✅" : "⏳"} ${item.reaction}: ${item.gifCount} GIF(s)`
            );

            await reply(
                "💧 RIMURU ANIME REACTIONS\n\n" +
                menu.join("\n") +
                "\n\nReply to someone's message or mention them when using a reaction."
            );
        }
    });
}

module.exports = registerReactionCommands;