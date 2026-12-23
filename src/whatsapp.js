
require("dotenv").config();

const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestWaWebVersion
} = require("@whiskeysockets/baileys");

const qrcode = require("qrcode-terminal");
const QRCode = require("qrcode");
const path = require("path");
const { getOrCreateGroup } = require("./core/databaseManager");

const CommandRegistry = require("./core/commandRegistry");
const CommandRunner = require("./core/commandHandler");

const registerEconomyCommands = require("./core/commandRunner");
const registerFunCommands = require("./modules/fun");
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

const WhatsAppBaileys = require("./adapters/whatsappBaileys");

const {
    state,
    addLog,
    addError
} = require("./dashboard/state");

const {
    startDashboard,
    setWhatsAppSocket,
    setPairingReady
} = require("./dashboard/server");

const PREFIX = ".";
const BOT_NAME = "RIMURU TEMPEST";
const JAPANESE_NAME = "リムル・テンペスト";
const AUTH_FOLDER = process.env.WHATSAPP_AUTH_DIR || path.join(__dirname, "..", "auth_info_baileys");

let reconnectTimer = null;
let reconnectAttempts = 0;
let reconnectScheduled = false;
let socketGeneration = 0;

let pendingCredsSave = Promise.resolve();
let inboundWatchdog = null;

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

/**
 * Save credential updates sequentially.
 * This prevents overlapping writes to creds.json.
 */
function queueCredentialSave(saveCreds) {
    pendingCredsSave = pendingCredsSave
        .then(() => saveCreds())
        .catch(error => {
            addError(error, "WhatsApp credential saving");

            console.error(
                "WHATSAPP CREDENTIAL SAVE ERROR:",
                error
            );
        });

    return pendingCredsSave;
}

/**
 * Create a WhatsApp socket using freshly loaded
 * authentication data from the auth folder.
 */
async function createWhatsAppSocket(bot) {
    // Invalidate the previous socket before asynchronous setup.
    const generation = ++socketGeneration;
    reconnectScheduled = false;

    if (inboundWatchdog) {
        clearInterval(inboundWatchdog);
        inboundWatchdog = null;
    }

    console.log("\nLoading saved WhatsApp authentication...");

    const {
        state: authState,
        saveCreds
    } = await useMultiFileAuthState(AUTH_FOLDER);

    console.log("Creating WhatsApp connection...");

    const { version, isLatest } = await fetchLatestWaWebVersion();

    if (!Array.isArray(version) || version.length !== 3) {
        throw new Error("Could not obtain a valid WhatsApp Web version.");
    }

    console.log(
        "Using WhatsApp Web version:",
        version.join("."),
        "| Latest:",
        isLatest
    );

    const socket = makeWASocket({
        version,
        auth: authState,
        syncFullHistory: false,
        markOnlineOnConnect: false,
        fireInitQueries: true,
    });

    setWhatsAppSocket(socket, authState.creds);
    setPairingReady(false);

    const adapter = new WhatsAppBaileys(bot, socket);
    adapter.start();

    // ========================================
    // LUCY AUTOMATIC GROUP INTRODUCTION
    // ========================================

    const recentLucyIntroductions = new Map();

    const LUCY_GROUP_INTRO = [
        "╭━━━━━━━━━━━━━━━━━━━━╮",
        "      🖤 L U C Y  H A S  A R R I V E D",
        "╰━━━━━━━━━━━━━━━━━━━━╯",
        "",
        "Yo, humans. 👁️",
        "",
        "The name is LUCY. Your new digital companion, group assistant and occasional source of chaos. Don't worry, I'm friendly... mostly. ⚡",
        "",
        "I've been invited here by my moderators to bring useful commands, entertainment and a little order to this corner of WhatsApp.",
        "",
        "Before we get comfortable, there are a few rules. Read them. I don't enjoy repeating myself.",
        "",
        "━━━━━━━━━━━━━━━━━━━━",
        "          ⚠️ LUCY'S RULES",
        "━━━━━━━━━━━━━━━━━━━━",
        "",
        "01. NO PRIVATE DMs",
        "Do not DM me privately. My commands and interactions belong in the group.",
        "",
        "02. NO SPAM",
        "Don't flood me with repeated commands, messages or unnecessary mentions.",
        "",
        "03. GROUP SIZE REQUIREMENT",
        "My groups must have MORE THAN 60 MEMBERS. Smaller groups don't qualify.",
        "",
        "04. RESPECT THE MODERATORS",
        "My moderators are here for a reason. Respect their instructions.",
        "",
        "05. NO COMMAND ABUSE",
        "Don't misuse my features or attempt to disrupt the group.",
        "",
        "06. FOLLOW GROUP RULES",
        "Respect the members, keep conversations appropriate and avoid unnecessary drama.",
        "",
        "07. USE COMMANDS PROPERLY",
        "Check my help menu before using commands. Don't expect magic if you don't know what to type.",
        "",
        "━━━━━━━━━━━━━━━━━━━━",
        "       👑 SYSTEM INFORMATION",
        "━━━━━━━━━━━━━━━━━━━━",
        "",
        "Creator: ROYALTY",
        "Assistant: LUCY",
        "Status: ONLINE ⚡",
        "",
        "I'm here to assist, not to be everyone's personal punching bag.",
        "",
        "Behave yourselves. We might get along just fine.",
        "",
        "╰━━━━━━━━━━━━━━━━━━━━╯",
        "             LUCY OUT. 🖤"
    ].join("\n");

    socket.ev.on("group-participants.update", async update => {
        if (generation !== socketGeneration) return;
        if (update?.action !== "add") return;

        const groupId = update.id;

        if (
            typeof groupId !== "string" ||
            !groupId.endsWith("@g.us")
        ) {
            return;
        }

        try {
            const addedIdentifiers = [
                ...new Set(
                    (Array.isArray(update.participants) ? update.participants : [])
                        .flatMap(participant => {
                            if (typeof participant === "string") {
                                return [participant];
                            }

                            return [
                                participant?.id,
                                participant?.jid,
                                participant?.phoneNumber,
                                participant?.lid
                            ].filter(value => typeof value === "string" && value);
                        })
                )
            ];

            if (!addedIdentifiers.length) return;

            const botIdentifiers = await adapter.getBotIdentifiers();

            const normalizeJid = value =>
                typeof value === "string"
                    ? value.replace(/:\d+@/, "@")
                    : "";

            const resolvedBotIds = await Promise.all(
                botIdentifiers.map(identifier =>
                    adapter.resolvePhoneJid(identifier)
                )
            );

            const normalizedBotIds = new Set(
                [...botIdentifiers, ...resolvedBotIds]
                    .map(normalizeJid)
                    .filter(Boolean)
            );

            const resolvedAddedIds = await Promise.all(
                addedIdentifiers.map(identifier =>
                    adapter.resolvePhoneJid(identifier)
                )
            );

            const allAddedIds = [
                ...addedIdentifiers,
                ...resolvedAddedIds
            ];

            const lucyWasAdded = allAddedIds.some(identifier =>
                normalizedBotIds.has(normalizeJid(identifier))
            );

            // Welcome ordinary members when they join.
            // Lucy's own introduction is handled separately below.
            if (!lucyWasAdded) {
                const joiningMembers = addedIdentifiers.filter(
                    identifier =>
                        !normalizedBotIds.has(normalizeJid(identifier))
                );

                if (joiningMembers.length) {
                    const metadata = await socket.groupMetadata(groupId);
                    const groupName = metadata?.subject || "this group";
                    const group = getOrCreateGroup(groupId, groupName);

                    if (Number(group?.welcome_enabled) === 1) {
                        const template =
                            group.welcome_message ||
                            "Welcome {user} to {group}! 💧";

                        const welcomeText = joiningMembers.map(identifier => {
                            const mention = `@${identifier.split("@")[0]}`;

                            return template
                                .replace(/\{user\}/gi, mention)
                                .replace(/\{group\}/gi, groupName);
                        }).join("\n\n");

                        await socket.sendMessage(groupId, {
                            text: welcomeText,
                            mentions: joiningMembers
                        });

                        addLog(
                            `Welcome message sent for ${joiningMembers.length} new member(s).`,
                            "success"
                        );
                    }
                }

                return;
            }

            const now = Date.now();

            // Remove expired duplicate-event records.
            for (const [key, timestamp] of recentLucyIntroductions) {
                if (now - timestamp > 60000) {
                    recentLucyIntroductions.delete(key);
                }
            }

            // Prevent duplicate introductions from repeated events.
            const eventKey = groupId;

            if (
                recentLucyIntroductions.has(eventKey) &&
                now - recentLucyIntroductions.get(eventKey) < 60000
            ) {
                return;
            }

            recentLucyIntroductions.set(eventKey, now);

            const metadata = await socket.groupMetadata(groupId);
            const memberCount = metadata?.participants?.length || 0;

            // Strictly MORE than 60 members: 61 or above.
            if (memberCount <= 60) {
                addLog(
                    "Lucy joined a group with 60 or fewer members. Introduction skipped.",
                    "info"
                );
                return;
            }

            // Send Lucy's image first, then the complete introduction.
            await adapter.sendReply(groupId, {
                image: "media/lucy-help.jpg",
                caption: "🖤 LUCY HAS ARRIVED. Welcome to the system. ⚡",
                unquoted: true
            });

            await adapter.sendReply(groupId, {
                text: LUCY_GROUP_INTRO,
                unquoted: true
            });

            addLog(
                `Lucy introduced herself in a group with ${memberCount} members.`,
                "success"
            );

        } catch (error) {
            addError(error, "Lucy automatic group introduction");
            console.error(
                "Lucy group introduction error:",
                error.message
            );
        }
    });
    socket.ev.on("creds.update", () => {
        queueCredentialSave(saveCreds);
    });

    socket.ev.on("connection.update", async update => {
        // Ignore events from an older socket.
        if (generation !== socketGeneration) {
            return;
        }

        const {
            connection,
            lastDisconnect,
            qr
        } = update;

        if (qr) {
            state.status = "connecting";

            try {
                state.qrCode = await QRCode.toDataURL(qr, {
                    width: 280,
                    margin: 2
                });

                addLog("WhatsApp connection QR generated.");
            } catch (error) {
                addError(error, "QR generation");
            }

            setPairingReady(true);

            console.log("\nWhatsApp pairing is ready.");
            console.log("Open the RIMURU dashboard.");

            console.log("\nQR CODE FALLBACK:");
            qrcode.generate(qr, { small: true });

            console.log(
                "\nSettings -> Linked Devices -> Link a Device"
            );
        }

        if (connection === "connecting") {
            state.status = "connecting";

            addLog("RIMURU is connecting to WhatsApp.");
            console.log("RIMURU is connecting...");
        }

        if (connection === "open") {
            reconnectAttempts = 0;
            reconnectScheduled = false;

            // Baileys can remain "open" while its inbound message pipeline
            // silently stalls. Track real upsert activity and recycle a stale
            // socket so Railway's process does not sit online but deaf.
            socket.__royaltyOpenedAt = Date.now();
            socket.__royaltyLastInboundAt = Date.now();
            let watchdogTriggered = false;

            if (inboundWatchdog) {
                clearInterval(inboundWatchdog);
            }

            inboundWatchdog = setInterval(() => {
                if (
                    generation !== socketGeneration ||
                    state.status !== "online" ||
                    watchdogTriggered
                ) {
                    return;
                }

                const lastInboundAt =
                    socket.__royaltyLastInboundAt || socket.__royaltyOpenedAt;

                // Allow quiet periods, but recover if no upsert arrives for
                // 10 minutes while the socket still claims to be online.
                if (Date.now() - lastInboundAt < 10 * 60 * 1000) {
                    return;
                }

                watchdogTriggered = true;
                console.error(
                    "[WA WATCHDOG] No incoming messages.upsert for 10 minutes. Restarting stale socket."
                );
                addLog(
                    "WhatsApp inbound stream appears stalled. Restarting the socket.",
                    "error"
                );

                try {
                    if (socket.ws && socket.ws.readyState === 1) {
                        socket.ws.close();
                    } else if (typeof socket.end === "function") {
                        socket.end(new Error("Inbound message watchdog timeout"));
                    }
                } catch (error) {
                    console.error("[WA WATCHDOG] Socket restart failed:", error.message);
                }
            }, 60 * 1000);

            if (typeof inboundWatchdog.unref === "function") {
                inboundWatchdog.unref();
            }

            if (reconnectTimer) {
                clearTimeout(reconnectTimer);
                reconnectTimer = null;
            }

            setPairingReady(false);

            state.status = "online";
            state.qrCode = null;
            state.connectedAt = new Date().toISOString();

            addLog("RIMURU TEMPEST is online!", "success");

            console.log("");
            console.log("========================================");
            console.log("RIMURU TEMPEST IS ONLINE!");
            console.log("WhatsApp connection established.");
            console.log("========================================");
        }

        if (connection === "close") {
            if (inboundWatchdog) {
                clearInterval(inboundWatchdog);
                inboundWatchdog = null;
            }

            // Lock immediately so duplicate close events cannot
            // schedule multiple replacement sockets.
            if (reconnectScheduled) {
                return;
            }

            reconnectScheduled = true;

            setPairingReady(false);

            state.status = "offline";
            state.qrCode = null;
            state.connectedAt = null;

            const statusCode =
                lastDisconnect?.error?.output?.statusCode;

            console.log("WHATSAPP DISCONNECT DETAILS:", {
                statusCode,
                message: lastDisconnect?.error?.message,
                error: lastDisconnect?.error?.output?.payload
            });

            // Finish all pending credential writes before
            // deciding whether to create another socket.
            await pendingCredsSave;

            // Do not automatically reconnect a logged-out
            // or rejected authentication session.
            if (
                statusCode === DisconnectReason.loggedOut ||
                statusCode === 401
            ) {
                reconnectScheduled = false;

                addLog(
                    "WhatsApp authentication rejected. Manual relinking required.",
                    "error"
                );

                console.log(
                    "WhatsApp session rejected (401). Manual relinking required."
                );

                return;
            }

            const isRestartRequired =
                statusCode === 515 ||
                statusCode === DisconnectReason.restartRequired;

            const delay = isRestartRequired
                ? 1000
                : Math.min(
                    3000 * (reconnectAttempts + 1),
                    15000
                );

            if (isRestartRequired) {
                addLog(
                    "WhatsApp requested a socket restart."
                );

                console.log(
                    "\nWhatsApp requested a restart (515)."
                );
            } else {
                addLog(
                    "WhatsApp connection closed. Reconnecting."
                );

                console.log(
                    "\nPreparing WhatsApp reconnection..."
                );
            }

            reconnectAttempts++;

            reconnectTimer = setTimeout(async () => {
                reconnectTimer = null;

                try {
                    await sleep(500);

                    // createWhatsAppSocket loads the latest
                    // credentials and key files from disk.
                    await createWhatsAppSocket(bot);
                } catch (error) {
                    reconnectScheduled = false;

                    addError(
                        error,
                        "WhatsApp reconnection"
                    );

                    console.error(
                        "WHATSAPP RECONNECTION ERROR:",
                        error
                    );
                }
            }, delay);
        }
    });
}

async function startWhatsApp() {
    state.startedAt = new Date().toISOString();

    console.log("");
    console.log("========================================");
    console.log(`          ${BOT_NAME}`);
    console.log(`          ${JAPANESE_NAME}`);
    console.log("========================================");

    const { registerChatbotCommands } = require("./modules/chatbot");
    const registry = new CommandRegistry();

    registerGeneralCommands(registry);
    registerFunCommands(registry);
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
    registerChatbotCommands(registry);

    const bot = new CommandRunner({
        registry,
        prefix: PREFIX
    });

    state.commandCount = registry.list().length;

    console.log("Creator: ROYALTY");
    console.log("Prefix:", PREFIX);
    console.log("Commands registered:", state.commandCount);

    addLog("RIMURU startup initiated.");
    addLog(`${state.commandCount} commands registered.`);

    startDashboard();

    await createWhatsAppSocket(bot);
}

startWhatsApp().catch(error => {
    state.status = "offline";

    addError(error, "WhatsApp startup");

    console.error(
        "RIMURU WHATSAPP STARTUP ERROR:",
        error
    );

    process.exitCode = 1;
});
