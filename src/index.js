
require("dotenv").config();

const CommandRegistry = require("./core/commandRegistry");
const CommandRunner = require("./core/commandHandler");

// The original economy registrar contains:
// balance, profile, daily, work, leaderboard and rich.
const registerEconomyCommands = require("./core/commandRunner");

const registerGeneralCommands = require("./modules/general");
const registerModerationCommands = require("./modules/moderation");
const registerReactionCommands = require("./modules/reactions");
const registerGameCommands = require("./modules/games");
const registerMediaCommands = require("./modules/media");
const registerToolsCommands = require("./modules/tools");
const registerActivityCommands = require("./modules/activities");
const registerCardCommands = require("./modules/cards");
const registerOnePieceCommands = require("./modules/onePiece");
const registerDeleteCommands = require("./modules/delete");

const PREFIX = ".";

const BOT_NAME = "RIMURU TEMPEST";
const CREATOR = "ROYALTY";
const VERSION = "1.0.0";

const registry = new CommandRegistry();

// Register command categories.
registerGeneralCommands(registry);
registerEconomyCommands(registry);
registerModerationCommands(registry);
registerReactionCommands(registry);
registerGameCommands(registry);
registerMediaCommands(registry);
registerToolsCommands(registry);
registerActivityCommands(registry);
registerCardCommands(registry);
registerOnePieceCommands(registry);
registerDeleteCommands(registry);

// Initialize command handler.
const bot = new CommandRunner({
    registry,
    prefix: PREFIX
});

async function startBot() {
    console.log("");
    console.log("========================================");
    console.log(`          ${BOT_NAME}`);
    console.log("========================================");
    console.log("Creator:", CREATOR);
    console.log("Version:", VERSION);
    console.log("Prefix:", PREFIX);
    console.log("Commands:", registry.list().length);
    console.log("Command Handler: READY");
    console.log("Economy Center: READY");
    console.log("========================================");
    console.log("");

    // Internal command test.
    const testMessage = {
        text: ".ping",
        senderId: "test-user",
        senderName: "Royalty",
        senderPhoneNumber: null,
        senderIsAdmin: true,
        isGroup: true,
        groupId: "test-group",
        groupName: "ANIME TEST GROUP"
    };

    await bot.handleMessage(testMessage, async (response) => {
        console.log("RIMURU RESPONSE:");

        if (typeof response === "object" && response !== null) {
            console.log(response.text || response);

            if (response.image || response.imageUrl) {
                console.log(
                    "Image attachment:",
                    response.image || response.imageUrl
                );
            }
        } else {
            console.log(response);
        }
    });
}

startBot().catch(error => {
    console.error("RIMURU STARTUP ERROR:", error);
    process.exitCode = 1;
});
