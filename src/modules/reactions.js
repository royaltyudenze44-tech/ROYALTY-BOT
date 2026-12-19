const {
    getReactionGif,
    getAvailableReactions
} = require("../core/gifManager");

function registerReactionCommands(registry) {
    const reactions = [
        { name: "hug", description: "Send an anime hug reaction.", message: "gives a warm hug 🤗" },
        { name: "wave", description: "Send an anime waving reaction.", message: "waves hello 👋" },
        { name: "laugh", description: "Send an anime laughing reaction.", message: "laughs 😂" },
        { name: "dance", description: "Send an anime dancing reaction.", message: "starts dancing 💃" },
        { name: "cry", description: "Send an anime crying reaction.", message: "starts crying 😢" },
        { name: "pat", description: "Send an anime head-pat reaction.", message: "gives a gentle head pat 🥹" },
        { name: "bonk", description: "Send a playful anime bonk reaction.", message: "delivers a playful bonk 🔨" },
        { name: "kiss", description: "Send a friendly anime cheek-kiss reaction.", message: "gives a friendly cheek kiss 💋" },
        { name: "defeat", description: "Send a playful anime defeat reaction.", message: "wins the anime showdown ⚔️" },
        { name: "lick", description: "Send a funny anime tasting reaction.", message: "makes a silly anime reaction 😋" },
        { name: "punch", description: "Send a playful anime punch reaction.", message: "throws a playful anime punch 👊" }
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