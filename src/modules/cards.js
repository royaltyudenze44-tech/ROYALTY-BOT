
const COMING_SOON_MESSAGE =
    "🎴 ROYALTY CARD CENTER\n\n" +
    "🚧 ONE PIECE CARD EVENTS — COMING SOON!\n\n" +
    "The collectible card system is currently under development.\n" +
    "All card features will be available in a future update.\n\n" +
    "👑 Powered by RIMURU TEMPEST";

function registerCardCommands(commands) {

    // View available card.
    commands.register({
        name: "card",
        description: "View the available collectible card",
        groupOnly: true,

        async execute({ reply }) {
            return reply(COMING_SOON_MESSAGE);
        }
    });

    // Claim a card.
    commands.register({
        name: "claim",
        description: "Claim an available collectible card",
        groupOnly: true,

        async execute({ reply }) {
            return reply(COMING_SOON_MESSAGE);
        }
    });

    // View collection.
    commands.register({
        name: "collection",
        description: "View your collectible card collection",

        async execute({ reply }) {
            return reply(COMING_SOON_MESSAGE);
        }
    });

    // Inspect a card.
    commands.register({
        name: "cardinfo",
        description: "View collectible card information",

        async execute({ reply }) {
            return reply(COMING_SOON_MESSAGE);
        }
    });
}

module.exports = registerCardCommands;
