
const {
    recordGroupMessage,
    areCardEventsEnabled,
    isCardSpawnReady,
    createSpawnedCard,
    getCardById,
    isMutedMember,
    getOrCreateGroup,
    recordAntiLinkWarning,
    clearAntiLinkWarnings
} = require("../core/databaseManager");

const fs = require("fs");
const path = require("path");

const {
    state,
    addLog,
    addError
} = require("../dashboard/state");

const COMMON_CARDS = [
    "Monkey D. Luffy",
    "Roronoa Zoro",
    "Nami",
    "Usopp",
    "Sanji",
    "Tony Tony Chopper",
    "Nico Robin",
    "Franky",
    "Brook",
    "Jinbe"
];

const RARE_CARDS = [
    "Trafalgar D. Water Law",
    "Portgas D. Ace",
    "Sabo",
    "Boa Hancock",
    "Eustass Kid",
    "Dracule Mihawk"
];

const SPECIAL_CARDS = [
    "Gol D. Roger",
    "Edward Newgate",
    "Shanks",
    "Monkey D. Garp",
    "Rocks D. Xebec"
];

const { handleChatbotMessage } = require("../modules/chatbot");

class WhatsAppBaileys {
    constructor(bot, socket) {
        this.bot = bot;
        this.socket = socket;

        this.groupMetadataCache = new Map();
        this.groupMetadataInFlight = new Map();
        this.groupMetadataRetryAfter = new Map();
    }

    // Reuse group metadata to avoid repeated WhatsApp requests.
    async getGroupMetadata(groupId) {
        const now = Date.now();
        const cached = this.groupMetadataCache.get(groupId);

        // Reuse fresh metadata for 30 seconds.
        if (cached && cached.expiresAt > now) {
            return cached.metadata;
        }

        // Avoid repeatedly requesting metadata after rate limits.
        const retryAfter = this.groupMetadataRetryAfter.get(groupId);

        if (retryAfter && retryAfter > now) {
            return cached?.metadata || null;
        }

        // Share an existing request between simultaneous messages.
        if (this.groupMetadataInFlight.has(groupId)) {
            return this.groupMetadataInFlight.get(groupId);
        }

        const request = (async () => {
            try {
                const metadata = await this.socket.groupMetadata(groupId);

                this.groupMetadataCache.set(groupId, {
                    metadata,
                    expiresAt: Date.now() + 30000
                });

                this.groupMetadataRetryAfter.delete(groupId);

                return metadata;

            } catch (error) {
                const message = String(error?.message || error);

                const isRateLimited =
                    /rate-overlimit|rate.?limit|429/i.test(message);

                this.groupMetadataRetryAfter.set(
                    groupId,
                    Date.now() + (isRateLimited ? 30000 : 5000)
                );

                // Keep using the last successful metadata if available.
                const previous = this.groupMetadataCache.get(groupId);

                if (previous?.metadata) {
                    console.warn(
                        "[GROUP CACHE] Using previously fetched metadata:",
                        groupId
                    );

                    return previous.metadata;
                }

                throw error;

            } finally {
                this.groupMetadataInFlight.delete(groupId);
            }
        })();

        this.groupMetadataInFlight.set(groupId, request);

        return request;
    }

    // ========================================
    // MESSAGE CONTENT
    // ========================================

    extractContent(message) {
        let content = message.message;

        if (!content) return null;

        while (
            content.ephemeralMessage ||
            content.viewOnceMessage ||
            content.viewOnceMessageV2 ||
            content.documentWithCaptionMessage
        ) {
            content =
                content.ephemeralMessage?.message ||
                content.viewOnceMessage?.message ||
                content.viewOnceMessageV2?.message ||
                content.documentWithCaptionMessage?.message;
        }

        return content;
    }

    extractText(message) {
        const content = this.extractContent(message);

        if (!content) return "";

        return (
            content.conversation ||
            content.extendedTextMessage?.text ||
            content.imageMessage?.caption ||
            content.videoMessage?.caption ||
            content.documentMessage?.caption ||
            content.buttonsResponseMessage?.selectedButtonId ||
            content.listResponseMessage?.singleSelectReply?.selectedRowId ||
            ""
        );
    }

    // ========================================
    // WHATSAPP IDENTIFIERS
    // ========================================

    getPhoneJid(value) {
        if (!value || typeof value !== "string") return null;

        if (value.endsWith("@s.whatsapp.net")) {
            return value.replace(/:\d+@/, "@");
        }

        return null;
    }

    async resolvePhoneJid(...identifiers) {
        for (const identifier of identifiers) {
            const direct = this.getPhoneJid(identifier);

            if (direct) return direct;
        }

        const lid = identifiers.find(
            value =>
                typeof value === "string" &&
                value.endsWith("@lid")
        );

        if (!lid) return null;

        try {
            const mapping = this.socket.signalRepository?.lidMapping;

            if (mapping?.getPNForLID) {
                const result = await mapping.getPNForLID(lid);
                const phoneJid = this.getPhoneJid(result);

                if (phoneJid) return phoneJid;
            }
        } catch (error) {
            addError(error, "WhatsApp LID resolution");
        }

        return null;
    }

    // ========================================
    // GROUP PARTICIPANTS
    // ========================================

    findParticipant(metadata, identifiers) {
        if (!metadata?.participants || !Array.isArray(identifiers)) {
            return null;
        }

        const normalizeJid = value =>
            typeof value === "string"
                ? value.replace(/:\d+@/, "@")
                : value;

        return metadata.participants.find(participant => {
            const participantIds = [
                participant.id,
                participant.phoneNumber,
                participant.lid
            ].filter(value => typeof value === "string" && value);

            return identifiers.some(identifier => {
                if (typeof identifier !== "string" || !identifier) {
                    return false;
                }

                const normalizedIdentifier = normalizeJid(identifier);

                return participantIds.some(participantId =>
                    normalizeJid(participantId) === normalizedIdentifier
                );
            });
        }) || null;
    }
    isGroupAdminFromMetadata(metadata, identifiers) {
        const participant = this.findParticipant(
            metadata,
            identifiers
        );

        return Boolean(
            participant?.admin === "admin" ||
            participant?.admin === "superadmin"
        );
    }

    // Kept for compatibility with any other code using these methods.
    async getParticipant(groupId, identifiers) {
        try {
            const metadata = await this.getGroupMetadata(groupId);

            return this.findParticipant(metadata, identifiers);

        } catch (error) {
            addError(error, "Group participant lookup");
            return null;
        }
    }

    async isGroupAdmin(groupId, identifiers) {
        const participant = await this.getParticipant(
            groupId,
            identifiers
        );

        return Boolean(
            participant?.admin === "admin" ||
            participant?.admin === "superadmin"
        );
    }

    async getBotIdentifiers() {
        const botUser = this.socket.user || {};

        const identifiers = [
            botUser.id,
            botUser.lid,
            botUser.phoneNumber
        ].filter(Boolean);

        const phoneJid = await this.resolvePhoneJid(...identifiers);

        if (phoneJid) {
            identifiers.push(phoneJid);
        }

        return [...new Set(identifiers)];
    }

    extractMentions(message) {
        const content = this.extractContent(message);

        const contextInfo =
            content?.extendedTextMessage?.contextInfo ||
            content?.imageMessage?.contextInfo ||
            content?.videoMessage?.contextInfo ||
            content?.documentMessage?.contextInfo ||
            {};

        return {
            mentionedJid: contextInfo.mentionedJid || [],
            mentionedJidAlt: contextInfo.mentionedJidAlt || []
        };
    }

    // ========================================
    // SEND REPLIES
    // ========================================

    async sendReply(chatId, response, quotedMessage = null) {
        if (
            response &&
            typeof response === "object" &&
            response.delete
        ) {
            await this.socket.sendMessage(chatId, {
                delete: response.delete
            });
            return;
        }
        const shouldQuote = quotedMessage &&
            !(response && typeof response === "object" &&
                response.unquoted === true);

        const sendOptions = shouldQuote
            ? { quoted: quotedMessage }
            : {};

        if (typeof response === "string") {
            await this.socket.sendMessage(
                chatId,
                { text: response },
                sendOptions
            );
            return;
        }

        if (!response || typeof response !== "object") return;

        const mentions = Array.isArray(response.mentions)
            ? response.mentions
            : [];

        const text = response.text || "";

        // AUDIO URL (reserved for explicitly authorized audio sources)
        if (response.audioUrl) {
            try {
                const audioUrl = new URL(response.audioUrl);

                if (audioUrl.protocol !== "https:") {
                    throw new Error("Audio URL must use HTTPS.");
                }

                await this.socket.sendMessage(
                    chatId,
                    {
                        audio: { url: audioUrl.toString() },
                        mimetype: response.mimetype || "audio/mpeg",
                        ptt: false
                    },
                    sendOptions
                );

                addLog("Audio message sent successfully.", "success");
                return;
            } catch (error) {
                addError(error, "WhatsApp audio sending");
                console.error("Could not send audio:", error.message);
            }
        }

        // GIF + CAPTION + MENTIONS IN ONE MESSAGE
        if (response.gif) {
            const gifPath = path.resolve(response.gif);

            if (fs.existsSync(gifPath)) {
                try {
                    await this.socket.sendMessage(
                        chatId,
                        {
                            video: fs.readFileSync(gifPath),
                            gifPlayback: true,
                            caption: response.caption || text,
                            mentions
                        },
                        sendOptions
                    );

                    addLog("GIF with caption sent successfully.", "success");
                } catch (error) {
                    addError(error, "WhatsApp GIF sending");
                    console.error("Could not send GIF:", error.message);
                }

                return;
            }

            addLog(
                `Requested GIF file was not found: ${gifPath}`,
                "warning"
            );
        }

        // DOWNLOADED VIDEO
        if (response.videoPath) {
            const videoPath = path.resolve(response.videoPath);

            if (!fs.existsSync(videoPath)) {
                throw new Error(`Requested video file was not found: ${videoPath}`);
            }

            const videoStats = fs.statSync(videoPath);

            if (
                !videoStats.isFile() ||
                videoStats.size === 0 ||
                videoStats.size > 45 * 1024 * 1024
            ) {
                throw new Error("Video file is empty or exceeds the sending limit.");
            }

            await this.socket.sendMessage(
                chatId,
                {
                    video: fs.readFileSync(videoPath),
                    mimetype: "video/mp4",
                    caption: response.caption || text || "Downloaded video",
                    mentions
                },
                sendOptions
            );

            addLog("Downloaded video sent successfully.", "success");
            return;
        }
        let imageContent = null;

        // LOCAL IMAGE
        if (response.image) {
            const imagePath = path.resolve(response.image);

            if (fs.existsSync(imagePath)) {
                imageContent = {
                    image: fs.readFileSync(imagePath)
                };
            } else {
                addLog(
                    `Requested image file was not found: ${imagePath}`,
                    "warning"
                );
            }
        }

        // IMAGE URL
        if (!imageContent && response.imageUrl) {
            imageContent = {
                image: { url: response.imageUrl }
            };
        }

        // IMAGE WITH CAPTION
        if (imageContent) {
            const caption = response.caption ||
                (text.length <= 1024
                    ? text
                    : "💧 RIMURU TEMPEST");

            await this.socket.sendMessage(
                chatId,
                {
                    ...imageContent,
                    caption,
                    mentions
                },
                sendOptions
            );

            if (!response.caption && text.length > 1024) {
                await this.socket.sendMessage(
                    chatId,
                    {
                        text,
                        mentions
                    },
                    sendOptions
                );
            }
        } else if (text) {
            // TEXT-ONLY RESPONSE
            await this.socket.sendMessage(
                chatId,
                {
                    text,
                    mentions
                },
                sendOptions
            );
        }

        // GIF RESPONSE
        if (response.gif) {
            const gifPath = path.resolve(response.gif);

            if (fs.existsSync(gifPath)) {
                try {
                    await this.socket.sendMessage(
                        chatId,
                        {
                            video: fs.readFileSync(gifPath),
                            gifPlayback: true
                        },
                        sendOptions
                    );

                    addLog("GIF sent successfully.", "success");
                } catch (error) {
                    addError(error, "WhatsApp GIF sending");

                    console.error(
                        "Could not send GIF:",
                        error.message
                    );
                }
            } else {
                addLog(
                    `Requested GIF file was not found: ${gifPath}`,
                    "warning"
                );
            }
        }
    }

    // ========================================
    // ANTI-LINK PROTECTION
    // ========================================

    containsLink(text) {
        const linkPattern =
            /(?:https?:\/\/|www\.)\S+|(?:[a-z0-9-]+\.)+(?:com|net|org|edu|gov|ng|io|co|me|app|dev|info|biz|xyz|site|online|tech|store|link|gg)(?:\/\S*)?|chat\.whatsapp\.com\/\S+|wa\.me\/\S+|t\.me\/\S+/i;

        return linkPattern.test(String(text || ""));
    }

    isBotOwner(senderPhoneNumber) {
        const normalize = value => {
            let digits = String(value || "").replace(/\D/g, "");

            if (digits.startsWith("234")) {
                digits = "0" + digits.slice(3);
            } else if (digits.length === 10 && digits.startsWith("8")) {
                digits = "0" + digits;
            }

            return digits;
        };

        const ownerNumber = normalize(process.env.OWNER_NUMBER);
        const senderNumber = normalize(senderPhoneNumber);

        return Boolean(
            ownerNumber &&
            senderNumber &&
            ownerNumber === senderNumber
        );
    }

    async handleAntiLink({
        chatId,
        senderId,
        senderPhoneJid,
        senderIsAdmin,
        groupBotIsAdmin,
        text
    }) {
        try {
            const group = getOrCreateGroup(chatId, chatId);

            if (!group || !group.antilink_enabled) {
                return false;
            }

            if (
                senderIsAdmin ||
                this.isBotOwner(
                    senderPhoneJid
                        ? senderPhoneJid.split("@")[0]
                        : ""
                )
            ) {
                return false;
            }

            if (!this.containsLink(text)) {
                return false;
            }

            const warningCount = recordAntiLinkWarning(
                chatId,
                senderId
            );

            const mentionNumber = senderPhoneJid
                ? senderPhoneJid.split("@")[0]
                : senderId.split("@")[0];

            const warningMessage =
                `⚠️ *🚨 Warning ${warningCount}/5 🚨*\n\n` +
                `💥 @${mentionNumber} Please avoid sharing links, or you may be removed from the group!\n\n` +
                `🛑 *Stay safe and follow the rules!* 🔒`;

            await this.socket.sendMessage(chatId, {
                text: warningMessage,
                mentions: [senderPhoneJid || senderId]
            });

            addLog(
                `Anti-link warning ${warningCount}/5 issued in ${chatId}.`,
                "warning"
            );

            // FIFTH VIOLATION
            if (warningCount >= 5) {
                if (!groupBotIsAdmin) {
                    await this.socket.sendMessage(chatId, {
                        text:
                            "❌ *REMOVAL FAILED*\n\n" +
                            "I have issued Warning 5/5, but I need to be a group administrator to remove this member."
                    });

                    return true;
                }

                if (
                    typeof this.socket.groupParticipantsUpdate !== "function"
                ) {
                    await this.socket.sendMessage(chatId, {
                        text:
                            "❌ I couldn't access the group removal function."
                    });

                    return true;
                }

                try {
                    const participantJid = senderPhoneJid || senderId;

                    const result =
                        await this.socket.groupParticipantsUpdate(
                            chatId,
                            [participantJid],
                            "remove"
                        );

                    const failed = Array.isArray(result) &&
                        result.some(item =>
                            item.status &&
                            String(item.status) !== "200"
                        );

                    if (failed) {
                        throw new Error(
                            "WhatsApp did not confirm member removal."
                        );
                    }

                    await this.socket.sendMessage(chatId, {
                        text:
                            "🚫 *MEMBER REMOVED*\n\n" +
                            "The member has reached 5/5 anti-link warnings and has been removed from the group."
                    });

                    clearAntiLinkWarnings(chatId, senderId);

                    addLog(
                        `Member removed after five anti-link violations in ${chatId}.`,
                        "warning"
                    );

                } catch (error) {
                    addError(error, "Anti-link member removal");

                    console.error(
                        "Anti-link removal error:",
                        error.message
                    );

                    await this.socket.sendMessage(chatId, {
                        text:
                            "❌ *REMOVAL FAILED*\n\n" +
                            "I couldn't remove this member. Please check my group administrator permissions."
                    });
                }
            }

            return true;

        } catch (error) {
            addError(error, "Anti-link protection");

            console.error(
                "Anti-link protection error:",
                error.message
            );

            return false;
        }
    }

    // ========================================
    // ONE PIECE CARD EVENTS
    // ========================================

    randomItem(items) {
        return items[Math.floor(Math.random() * items.length)];
    }

    generateCardDetails() {
        const roll = Math.random();

        if (roll < 0.02) {
            return {
                cardName: this.randomItem(SPECIAL_CARDS),
                rarity: "SPECIAL"
            };
        }

        if (roll < 0.12) {
            return {
                cardName: this.randomItem(RARE_CARDS),
                rarity: "RARE"
            };
        }

        return {
            cardName: this.randomItem(COMMON_CARDS),
            rarity: "COMMON"
        };
    }

    async generateUniqueCardId() {
        for (let attempt = 0; attempt < 100; attempt++) {
            const first = String(
                Math.floor(Math.random() * 100)
            ).padStart(2, "0");

            const second = String(
                Math.floor(Math.random() * 100)
            ).padStart(2, "0");

            const cardId = `${first}-${second}`;

            if (!getCardById(cardId)) {
                return cardId;
            }
        }

        throw new Error("Could not generate a unique card ID.");
    }

    async maybeSpawnCard(groupId) {
        try {
            if (!areCardEventsEnabled(groupId)) return;

            if (!isCardSpawnReady(groupId, 30)) return;

            const cardDetails = this.generateCardDetails();
            const cardId = await this.generateUniqueCardId();

            const createdCard = createSpawnedCard({
                cardId,
                cardName: cardDetails.cardName,
                rarity: cardDetails.rarity,
                imagePath: null,
                groupId
            });

            if (
                createdCard === false ||
                createdCard?.success === false
            ) {
                addLog(
                    "A card drop could not be saved.",
                    "warning"
                );
                return;
            }

            const announcement =
                "🏴‍☠️ A card just spawned! " +
                `Do .claim ${cardId} to claim it!\n\n` +
                `👤 Character: ${cardDetails.cardName}\n` +
                `⭐ Rarity: ${cardDetails.rarity}\n` +
                `🆔 Card ID: ${cardId}`;

            await this.socket.sendMessage(groupId, {
                text: announcement
            });

            addLog(
                `One Piece card spawned in ${groupId}: ${cardId}`,
                "success"
            );

        } catch (error) {
            addError(error, "One Piece card spawning");
            console.error("Card spawn error:", error.message);
        }
    }

    // ========================================
    // HANDLE INCOMING MESSAGES
    // ========================================

    async handleIncoming(message) {
        console.log("[WA DIAGNOSTIC] handleIncoming reached:", {
            hasMessage: Boolean(message.message),
            fromMe: Boolean(message.key.fromMe),
            group: String(message.key.remoteJid || "").endsWith("@g.us")
        });

        if (!message.message || message.key.fromMe) {
            console.log("[WA DIAGNOSTIC] Message filtered out.");
            return;
        }

        const chatId = message.key.remoteJid;

        if (!chatId || chatId === "status@broadcast") return;

        const isGroup = chatId.endsWith("@g.us");

        const rawSenderIds = isGroup
            ? [
                message.key.participant,
                message.key.participantAlt,
                message.key.participantPn,
                message.key.senderPn
            ]
            : [
                message.key.remoteJid,
                message.key.remoteJidAlt,
                message.key.senderPn
            ];

        const senderIds = rawSenderIds.filter(Boolean);

        if (!senderIds.length) return;

        const senderPhoneJid = await this.resolvePhoneJid(
            ...senderIds
        );

        const senderId = senderPhoneJid || senderIds[0];

        const text = this.extractText(message);

        // AUTOMATIC MUTE ENFORCEMENT
        if (isGroup) {
            const muted = isMutedMember(chatId, senderId);

            if (muted) {
                try {
                    await this.socket.sendMessage(chatId, {
                        delete: message.key
                    });

                    addLog(
                        `Deleted a message from a muted member in ${chatId}.`,
                        "warning"
                    );
                } catch (error) {
                    addError(error, "Muted member message deletion");

                    console.error(
                        "Could not delete muted member message:",
                        error.message
                    );
                }

                return;
            }
        }

        // IGNORE MESSAGES WITHOUT TEXT
        if (!text.trim()) return;

        // RECORD GROUP ACTIVITY
        if (isGroup) {
            recordGroupMessage(
                chatId,
                senderId,
                message.pushName || "WhatsApp User",
                senderIds
            );
        }

        state.messagesReceived++;

        addLog(
            `Incoming ${isGroup ? "group" : "private"} message received.`
        );

        const pushName = message.pushName || "WhatsApp User";

        const participantIdentifiers = [
            ...senderIds,
            senderPhoneJid
        ].filter(Boolean);

        // ========================================
        // OPTIMIZATION:
        // FETCH GROUP METADATA ONLY ONCE
        // ========================================

        let groupMetadata = null;

        if (isGroup) {
            try {
                groupMetadata = await this.getGroupMetadata(chatId);
            } catch (error) {
                addError(error, "Group metadata fetch");
                console.error(
                    "Could not fetch group metadata:",
                    error.message
                );
            }
        }

        // CHECK SENDER ADMIN STATUS
        const senderIsAdmin = isGroup
            ? this.isGroupAdminFromMetadata(
                groupMetadata,
                participantIdentifiers
            )
            : false;

        // CHECK BOT ADMIN STATUS
        const botIdentifiers = isGroup
            ? await this.getBotIdentifiers()
            : [];

        const botParticipant = isGroup
            ? this.findParticipant(groupMetadata, botIdentifiers)
            : null;

        const groupBotIsAdmin = Boolean(
            botParticipant?.admin === "admin" ||
            botParticipant?.admin === "superadmin"
        );

        if (isGroup) {
            console.log("[BOT IDENTITY DETAILS]", {
    bot: botIdentifiers.map(id => ({
        suffix: String(id).slice(-6),
        domain: String(id).split("@").pop()
    })),
    participants: (groupMetadata?.participants || []).map(p => ({
        id: p.id ? {
            suffix: String(p.id).slice(-6),
            domain: String(p.id).split("@").pop()
        } : null,
        phoneNumber: p.phoneNumber ? {
            suffix: String(p.phoneNumber).slice(-6),
            domain: String(p.phoneNumber).split("@").pop()
        } : null,
        lid: p.lid ? {
            suffix: String(p.lid).slice(-6),
            domain: String(p.lid).split("@").pop()
        } : null,
        admin: p.admin || null
    }))
});
            console.log("[BOT IDENTITY COMPARISON]", JSON.stringify({
    bot: botIdentifiers.map(value => {
        const parts = String(value).split("@");
        const local = (parts[0] || "").replace(/:\d+$/, "");
        return {
            localSuffix: local.slice(-4),
            domain: parts[1] || null,
            hasDeviceSuffix: /:\d+$/.test(parts[0] || "")
        };
    }),
    participants: (groupMetadata?.participants || []).map(p => {
        const describe = value => {
            if (!value) return null;
            const parts = String(value).split("@");
            const local = (parts[0] || "").replace(/:\d+$/, "");
            return {
                localSuffix: local.slice(-4),
                domain: parts[1] || null,
                hasDeviceSuffix: /:\d+$/.test(parts[0] || "")
            };
        };
        return {
            id: describe(p.id),
            phoneNumber: describe(p.phoneNumber),
            lid: describe(p.lid),
            admin: p.admin || null
        };
    })
}, null, 2));
            console.log("[GROUP ADMIN CHECK]", {
                metadataLoaded: Boolean(groupMetadata),
                participantCount: Array.isArray(groupMetadata?.participants)
                    ? groupMetadata.participants.length
                    : 0,
                botIdentifierCount: botIdentifiers.length,
                botParticipantFound: Boolean(botParticipant),
                botAdminRole: botParticipant?.admin || null,
                groupBotIsAdmin
            });
        }

        // ========================================
        // ANTI-LINK MESSAGE CHECK
        // ========================================

        if (isGroup) {
            const handled = await this.handleAntiLink({
                chatId,
                senderId,
                senderPhoneJid,
                senderIsAdmin,
                groupBotIsAdmin,
                text
            });

            if (handled) return;
        }

        // ========================================
        // MENTION INFORMATION
        // ========================================

        const mentions = this.extractMentions(message);
        const content = this.extractContent(message);
        const contextInfo =
            content?.extendedTextMessage?.contextInfo ||
            content?.imageMessage?.contextInfo ||
            content?.videoMessage?.contextInfo ||
            content?.documentMessage?.contextInfo ||
            {};

        const normalizeJid = value =>
            typeof value === "string"
                ? value.replace(/:\d+@/, "@").toLowerCase()
                : "";

        const canonicalBotIdentifiers = new Set(
            botIdentifiers.map(normalizeJid).filter(Boolean)
        );

        const botPhoneJid = await this.resolvePhoneJid(
            ...botIdentifiers
        );

        if (botPhoneJid) {
            canonicalBotIdentifiers.add(normalizeJid(botPhoneJid));
        }

        const matchesBotIdentifier = async identifiers => {
            for (const identifier of identifiers) {
                if (!identifier) continue;

                if (canonicalBotIdentifiers.has(
                    normalizeJid(identifier)
                )) {
                    return true;
                }

                const resolved = await this.resolvePhoneJid(identifier);

                if (
                    resolved &&
                    canonicalBotIdentifiers.has(normalizeJid(resolved))
                ) {
                    return true;
                }
            }

            return false;
        };

        const isBotMentioned = await matchesBotIdentifier([
            ...mentions.mentionedJid,
            ...mentions.mentionedJidAlt
        ]);

        const quotedParticipants = [
            contextInfo.participant,
            contextInfo.participantAlt
        ].filter(Boolean);

        const replyTargetId =
            await this.resolvePhoneJid(...quotedParticipants) ||
            quotedParticipants[0] ||
            null;

        const isReplyToBot = Boolean(
            contextInfo.stanzaId &&
            await matchesBotIdentifier(quotedParticipants)
        );
        const replyTargetMessageKey =
            isGroup && contextInfo.stanzaId && quotedParticipants.length
                ? {
                    remoteJid: chatId,
                    fromMe: isReplyToBot,
                    id: contextInfo.stanzaId,
                    participant: quotedParticipants[0]
                }
                : null;

        const targetIds = [];
        const targetAdminChecks = [];

        const mentionCount = Math.max(
            mentions.mentionedJid.length,
            mentions.mentionedJidAlt.length
        );

        for (let index = 0; index < mentionCount; index++) {
            const primaryMention =
                mentions.mentionedJid[index] || null;

            const alternateMention =
                mentions.mentionedJidAlt[index] || null;

            const resolved = await this.resolvePhoneJid(
                primaryMention,
                alternateMention
            );

            const targetId =
                resolved || primaryMention || alternateMention;

            if (!targetId) continue;

            targetIds.push(targetId);

            const targetIdentifiers = [
                targetId,
                primaryMention,
                alternateMention
            ].filter(Boolean);

            targetAdminChecks.push(
                isGroup
                    ? this.isGroupAdminFromMetadata(
                        groupMetadata,
                        targetIdentifiers
                    )
                    : false
            );
        }

        // ========================================
        // BOT MESSAGE OBJECT
        // ========================================

        const botMessage = {
            text,
            receivedAt: Date.now(),
            senderId,

            senderLid: senderIds.find(
                id => id.endsWith("@lid")
            ) || null,

            senderPhoneNumber: senderPhoneJid
                ? senderPhoneJid.split("@")[0]
                : null,

            isBotOwner: this.isBotOwner(
                senderPhoneJid ? senderPhoneJid.split("@")[0] : ""
            ),

            senderName: pushName,

            // Fetch the sender's current WhatsApp profile picture when requested.
            getProfilePicture: async () => {
                if (typeof this.socket.profilePictureUrl !== "function") {
                    return null;
                }

                const candidates = [
                    senderPhoneJid,
                    ...senderIds
                ].filter(Boolean);

                for (const jid of [...new Set(candidates)]) {
                    try {
                        const imageUrl = await this.socket.profilePictureUrl(
                            jid,
                            "image"
                        );

                        if (!imageUrl) continue;

                        const response = await fetch(imageUrl);

                        if (!response.ok) continue;

                        const declaredSize = Number(
                            response.headers.get("content-length") || 0
                        );

                        if (declaredSize > 5 * 1024 * 1024) continue;

                        const buffer = Buffer.from(
                            await response.arrayBuffer()
                        );

                        if (
                            buffer.length > 0 &&
                            buffer.length <= 5 * 1024 * 1024
                        ) {
                            return buffer;
                        }
                    } catch (error) {
                        console.warn(
                            "[ONE PIECE] Could not fetch profile picture:",
                            error.message
                        );
                    }
                }

                return null;
            },
            senderMentionId: senderPhoneJid || senderIds[0],
            replyTargetId,
            replyTargetMessageKey,
            replyTargetIsAdmin: isGroup
                ? this.isGroupAdminFromMetadata(groupMetadata, [replyTargetId])
                : false,
            senderIsAdmin,
            isGroup,
            groupId: isGroup ? chatId : null,
            groupName: isGroup ? chatId : null,

            mentionedJids: mentions.mentionedJid,
            mentionedJidsAlt: mentions.mentionedJidAlt,
            isBotMentioned,
            isReplyToBot,

            targetUserId: targetIds[0] || null,
            targetIsAdmin: targetAdminChecks[0] || false,

            groupBotIsAdmin,

            // USED BY .CLOSE AND .OPEN
            setGroupAnnouncementOnly: async (enabled) => {
                if (!isGroup) {
                    throw new Error(
                        "Group settings can only be changed in groups."
                    );
                }

                if (typeof enabled !== "boolean") {
                    throw new Error(
                        "Group announcement setting must be true or false."
                    );
                }

                await this.socket.groupSettingUpdate(
                    chatId,
                    enabled ? "announcement" : "not_announcement"
                );
            },

            updateGroupParticipant: async (participantId, action) => {
                if (!isGroup) {
                    throw new Error("This action requires a group.");
                }

                if (!groupBotIsAdmin) {
                    throw new Error("The bot must be a group administrator.");
                }

                if (!participantId || typeof participantId !== "string") {
                    throw new Error("A valid participant is required.");
                }

                if (!["promote", "demote", "remove"].includes(action)) {
                    throw new Error("Invalid participant action.");
                }

                const result = await this.socket.groupParticipantsUpdate(
                    chatId,
                    [participantId],
                    action
                );

                if (Array.isArray(result) && result.some(item => item.status &&
                    !["200", "ok"].includes(String(item.status).toLowerCase()))) {
                    throw new Error("WhatsApp rejected the participant update.");
                }

                return result;
            },

            platform: "whatsapp"
        };

        const reply = response => this.sendReply(chatId, response, message);
        const commandHandled = await this.bot.handleMessage(botMessage, reply);

        if (!commandHandled && !text.trim().startsWith(".")) {
            await handleChatbotMessage(botMessage, reply);
        }

        // ========================================
        // CARD EVENTS
        // ========================================

        if (
            isGroup &&
            !text.trim().startsWith(".")
        ) {
            await this.maybeSpawnCard(chatId);
        }
    }

    // ========================================
    // START ADAPTER
    // ========================================

    start() {
        const processedMessageIds = new Set();

        this.socket.ev.on("messages.upsert", async event => {
            this.socket.__royaltyLastInboundAt = Date.now();

            console.log("[WA DIAGNOSTIC] messages.upsert received:", {
                type: event.type,
                count: event.messages?.length || 0
            });

            if (!["notify", "append"].includes(event.type)) {
                return;
            }

            for (const message of event.messages || []) {
                try {
                    const messageId = message.key?.id;
                    const remoteJid = message.key?.remoteJid || "";

                    if (!messageId || !message.message) continue;

                    const uniqueId = `${remoteJid}:${messageId}`;

                    if (processedMessageIds.has(uniqueId)) {
                        continue;
                    }

                    // Append events can contain old history.
                    if (event.type === "append") {
                        const rawTimestamp = message.messageTimestamp;
                        const seconds = typeof rawTimestamp === "number"
                            ? rawTimestamp
                            : rawTimestamp?.toNumber?.() ?? Number(rawTimestamp);

                        const timestampMs = seconds * 1000;
                        const age = Date.now() - timestampMs;

                        if (
                            !Number.isFinite(timestampMs) ||
                            age < -60000 ||
                            age > 5 * 60 * 1000
                        ) {
                            continue;
                        }
                    }

                    processedMessageIds.add(uniqueId);

                    if (processedMessageIds.size > 2000) {
                        const oldest = processedMessageIds.values().next().value;
                        processedMessageIds.delete(oldest);
                    }

                    await this.handleIncoming(message);
                } catch (error) {
                    addError(error, "WhatsApp message handling");

                    console.error(
                        "WhatsApp message handling error:",
                        error.message
                    );
                }
            }
        });

        addLog(
            "WhatsApp message adapter initialized.",
            "success"
        );

        console.log(
            "RIMURU WhatsApp message adapter is ready."
        );
    }
}

module.exports = WhatsAppBaileys;
