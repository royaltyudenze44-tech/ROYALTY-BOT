
const { parseCommand } = require("./commandParser");
const { getOrCreateUser } = require("./databaseManager");

class CommandRunner {
    constructor({ registry, prefix = "." }) {
        if (!registry || typeof registry.get !== "function") {
            throw new Error("A valid command registry is required.");
        }

        this.registry = registry;
        this.prefix = prefix;
    }

    getOwnerStatus(message) {
        if (message?.isBotOwner === true) return true;
        const ownerNumber = String(
            process.env.OWNER_NUMBER || ""
        ).replace(/\D/g, "");

        if (!ownerNumber) return false;

        let senderNumber = message.senderPhoneNumber || "";

        if (!senderNumber && message.senderId) {
            const senderId = String(message.senderId);

            if (
                senderId.endsWith("@s.whatsapp.net") ||
                !senderId.includes("@")
            ) {
                senderNumber = senderId.split("@")[0];
            }
        }

        senderNumber = String(senderNumber).replace(/\D/g, "");

        return Boolean(
            senderNumber && senderNumber === ownerNumber
        );
    }

    async handleMessage(message, reply) {
        if (!message || typeof message.text !== "string") {
            return false;
        }

        const parsed = parseCommand(message.text, this.prefix);

        if (!parsed) return false;

        const command = this.registry.get(parsed.command);

        if (!command) {
            await reply(
                `Unknown command: ${parsed.command}\n` +
                `Use ${this.prefix}menu to see available commands.`
            );

            return false;
        }

        const isOwner = this.getOwnerStatus(message);
        const isAdmin = Boolean(message.senderIsAdmin);
        const isGroup = Boolean(message.isGroup);

        // Group-only commands
        if (command.groupOnly && !isGroup) {
            await reply("This command can only be used in groups.");
            return true;
        }

        // Admin commands must be used by an admin in a group
        if (command.adminOnly && (!isGroup || !isAdmin)) {
            await reply(
                "Only group administrators can use this command."
            );

            return true;
        }

        // Owner-only commands
        if (command.ownerOnly && !isOwner) {
            await reply(
                "This command is reserved for the bot owner."
            );

            return true;
        }

        // Economy registration check
        if (command.economyOnly) {
            const user = getOrCreateUser(
                message.senderId || "unknown-user",
                message.senderName || "User"
            );

            if (!user || !user.is_registered) {
                await reply(
                    "🔒 *ROYALTY COMMUNITY REGISTRATION REQUIRED*\n\n" +
                    "You need to register before using the economy system.\n\n" +
                    "👑 Use *.reg* to begin your registration."
                );

                return true;
            }
        }

        await command.execute({
            message,
            args: parsed.args,
            rawArgs: parsed.rawArgs,
            reply,
            isOwner,
            isAdmin,
            commands: this.registry.list(),
            prefix: this.prefix
        });

        return true;
    }
}

module.exports = CommandRunner;
