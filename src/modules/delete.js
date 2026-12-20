function registerDeleteCommands(registry) {
    registry.register({
        name: "delete",
        aliases: ["d"],
        description: "Delete the message you replied to for everyone.",

        async execute({ message, reply }) {
            if (!message.isGroup) {
                await reply("This command is currently available in groups only.");
                return;
            }

            if (!message.senderIsAdmin) {
                await reply("Only group admins can use this command.");
                return;
            }

            const target = message.replyTargetMessageKey;

            if (
                !target ||
                !target.id ||
                !target.remoteJid ||
                !target.participant
            ) {
                await reply(
                    "Reply directly to the message you want to delete, then use .delete or .d."
                );
                return;
            }

            try {
                await reply({
                    delete: target,
                    unquoted: true
                });

                await reply("🗑️ Message deleted for everyone.");
            } catch (error) {
                console.error("[DELETE COMMAND]", error);

                await reply(
                    "❌ I couldn't delete that message. Make sure I'm a group admin and the message is still eligible for deletion."
                );
            }
        }
    });
}

module.exports = registerDeleteCommands;