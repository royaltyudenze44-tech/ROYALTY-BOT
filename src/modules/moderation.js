
const db = require("../../database/database");

const {
    getOrCreateUser,
    getOrCreateGroup,
    muteMember,
    unmuteMember
} = require("../core/databaseManager");

function registerModerationCommands(registry) {

    // WARN A MEMBER — ADMINS ONLY
    registry.register({
        name: "warn",
        description: "Give a group member a warning.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, reply }) {
            const target = message.targetUserId;

            if (!target) {
                await reply("Please select a member to warn.");
                return;
            }

            const username = message.targetUserName || "Group member";

            getOrCreateUser(target, username);

            db.prepare(`
                UPDATE users
                SET warnings = warnings + 1
                WHERE user_id = ?
            `).run(target);

            const user = getOrCreateUser(target, username);

            await reply(
                `⚠️ MEMBER WARNING\n\n` +
                `Member: ${user.username}\n` +
                `Total warnings: ${user.warnings}`
            );
        }
    });

    // RESET WARNINGS — ADMINS ONLY
    registry.register({
        name: "resetwarn",
        description: "Clear a member's warnings.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, reply }) {
            const target = message.targetUserId;

            if (!target) {
                await reply("Please select a member.");
                return;
            }

            const user = db.prepare(`
                SELECT user_id FROM users
                WHERE user_id = ?
            `).get(target);

            if (!user) {
                await reply("Member not found.");
                return;
            }

            db.prepare(`
                UPDATE users
                SET warnings = 0
                WHERE user_id = ?
            `).run(target);

            await reply("✅ Member warnings have been reset.");
        }
    });

    // MUTE A MEMBER — ADMINS ONLY
    registry.register({
        name: "mute",
        description: "Mute a group member.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, reply }) {
            const target = message.targetUserId;
            const groupId = message.groupId;

            if (!target) {
                await reply("Usage: .mute @member");
                return;
            }

            if (target === message.senderId) {
                await reply("You cannot mute yourself.");
                return;
            }

            if (message.targetIsAdmin) {
                await reply("You cannot mute another group administrator.");
                return;
            }

            if (!groupId) {
                await reply("This command can only be used in a group.");
                return;
            }

            try {
                const added = muteMember(
                    groupId,
                    target,
                    message.senderId
                );

                if (!added) {
                    await reply("🔇 That member is already muted.");
                    return;
                }

                await reply(
                    "🔇 MEMBER MUTED\n\n" +
                    "The member's messages will now be automatically deleted.\n" +
                    "Use .unmute @member to restore their permission."
                );
            } catch (error) {
                console.error("Mute command error:", error);
                await reply("Unable to mute that member right now.");
            }
        }
    });

    // UNMUTE A MEMBER — ADMINS ONLY
    registry.register({
        name: "unmute",
        description: "Unmute a group member.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, reply }) {
            const target = message.targetUserId;
            const groupId = message.groupId;

            if (!target) {
                await reply("Usage: .unmute @member");
                return;
            }

            if (!groupId) {
                await reply("This command can only be used in a group.");
                return;
            }

            const removed = unmuteMember(groupId, target);

            if (!removed) {
                await reply("That member is not currently muted.");
                return;
            }

            await reply(
                "🔊 MEMBER UNMUTED\n\n" +
                "The member can now send messages normally."
            );
        }
    });

    // CLOSE GROUP — ADMINS ONLY
    registry.register({
        name: "close",
        description: "Allow only admins to send messages.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, reply }) {
            if (message.groupBotIsAdmin !== true) {
                await reply(
                    "❌ I need to be a group admin before I can close this group."
                );
                return;
            }

            if (typeof message.setGroupAnnouncementOnly !== "function") {
                await reply("❌ Group control is not configured yet.");
                return;
            }

            try {
                await message.setGroupAnnouncementOnly(true);

                await reply(
                    "🔒 GROUP CLOSED\n\n" +
                    "Only group admins can send messages now."
                );
            } catch (error) {
                console.error("Close group error:", error);
                await reply("❌ I couldn't close the group.");
            }
        }
    });

    // OPEN GROUP — ADMINS ONLY
    registry.register({
        name: "open",
        description: "Allow all members to send messages.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, reply }) {
            if (message.groupBotIsAdmin !== true) {
                await reply(
                    "❌ I need to be a group admin before I can open this group."
                );
                return;
            }

            if (typeof message.setGroupAnnouncementOnly !== "function") {
                await reply("❌ Group control is not configured yet.");
                return;
            }

            try {
                await message.setGroupAnnouncementOnly(false);

                await reply(
                    "🔓 GROUP OPENED\n\n" +
                    "All group members can send messages again."
                );
            } catch (error) {
                console.error("Open group error:", error);
                await reply("❌ I couldn't open the group.");
            }
        }
    });

    // ANTI-LINK SETTING — ADMINS ONLY
    registry.register({
        name: "antilink",
        description: "Enable or disable the group's link filter.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, args, reply }) {
            const setting = (args[0] || "").toLowerCase();

            if (!["on", "off"].includes(setting)) {
                await reply("Usage: .antilink on OR .antilink off");
                return;
            }

            const groupId = message.groupId || "unknown-group";
            const enabled = setting === "on" ? 1 : 0;

            getOrCreateGroup(
                groupId,
                message.groupName || "Unknown Group"
            );

            db.prepare(`
                UPDATE groups
                SET antilink_enabled = ?
                WHERE group_id = ?
            `).run(enabled, groupId);

            await reply(
                `🔗 Anti-link setting is now ${setting.toUpperCase()}.`
            );
        }
    });

    // WELCOME SETTING — ADMINS ONLY
    registry.register({
        name: "welcome",
        description: "Enable or disable welcome messages.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, args, reply }) {
            const setting = (args[0] || "").toLowerCase();

            if (!["on", "off"].includes(setting)) {
                await reply("Usage: .welcome on OR .welcome off");
                return;
            }

            const groupId = message.groupId || "unknown-group";
            const enabled = setting === "on" ? 1 : 0;

            getOrCreateGroup(
                groupId,
                message.groupName || "Unknown Group"
            );

            db.prepare(`
                UPDATE groups
                SET welcome_enabled = ?
                WHERE group_id = ?
            `).run(enabled, groupId);

            await reply(
                `👋 Welcome messages are now ${setting.toUpperCase()}.`
            );
        }
    });

    // CUSTOM WELCOME MESSAGE — ADMINS ONLY
    registry.register({
        name: "setwelcome",
        description: "Customize the group's welcome message.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, rawArgs, reply }) {
            const welcomeMessage = (rawArgs || "").trim();

            if (!welcomeMessage) {
                await reply(
                    "Usage: .setwelcome Welcome {user} to {group}! 💧"
                );
                return;
            }

            const groupId = message.groupId || "unknown-group";

            getOrCreateGroup(
                groupId,
                message.groupName || "Unknown Group"
            );

            db.prepare(`
                UPDATE groups
                SET welcome_message = ?
                WHERE group_id = ?
            `).run(welcomeMessage, groupId);

            await reply(
                "✅ Custom welcome message saved!\n\n" +
                "Available placeholders:\n" +
                "{user} = Member name\n" +
                "{group} = Group name"
            );
        }
    });

    // LEAVE SETTING — ADMINS ONLY
    registry.register({
        name: "leave",
        description: "Enable or disable goodbye messages.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, args, reply }) {
            const setting = (args[0] || "").toLowerCase();

            if (!["on", "off"].includes(setting)) {
                await reply("Usage: .leave on OR .leave off");
                return;
            }

            const groupId = message.groupId || "unknown-group";
            const enabled = setting === "on" ? 1 : 0;

            getOrCreateGroup(
                groupId,
                message.groupName || "Unknown Group"
            );

            db.prepare(`
                UPDATE groups
                SET leave_enabled = ?
                WHERE group_id = ?
            `).run(enabled, groupId);

            await reply(
                `👋 Goodbye messages are now ${setting.toUpperCase()}.`
            );
        }
    });

    // CUSTOM GOODBYE MESSAGE — ADMINS ONLY
    registry.register({
        name: "setleave",
        description: "Customize the group's goodbye message.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, rawArgs, reply }) {
            const leaveMessage = (rawArgs || "").trim();

            if (!leaveMessage) {
                await reply(
                    "Usage: .setleave Goodbye {user}! We will miss you from {group}. 👋"
                );
                return;
            }

            const groupId = message.groupId || "unknown-group";

            getOrCreateGroup(
                groupId,
                message.groupName || "Unknown Group"
            );

            db.prepare(`
                UPDATE groups
                SET leave_message = ?
                WHERE group_id = ?
            `).run(leaveMessage, groupId);

            await reply(
                "✅ Custom goodbye message saved!\n\n" +
                "Available placeholders:\n" +
                "{user} = Member name\n" +
                "{group} = Group name"
            );
        }
    });

    // ONE PIECE CARD EVENTS — COMING SOON
    registry.register({
        name: "cardevent",
        description: "Check the status of One Piece card events.",
        groupOnly: true,
        adminOnly: true,

        async execute({ reply }) {
            return reply(
                "🎴 ROYALTY CARD CENTER\n\n" +
                "🚧 ONE PIECE CARD EVENTS — COMING SOON!\n\n" +
                "Card events are temporarily unavailable.\n" +
                "The feature is being prepared for a future update.\n\n" +
                "👑 Powered by RIMURU TEMPEST"
            );
        }
    });

    // GROUP STATISTICS — EVERYONE CAN VIEW
    registry.register({
        name: "groupstats",
        description: "View this group's saved settings.",
        groupOnly: true,

        async execute({ message, reply }) {
            const group = getOrCreateGroup(
                message.groupId || "unknown-group",
                message.groupName || "Unknown Group"
            );

            await reply(
                "📊 RIMURU — GROUP SETTINGS\n" +
                "━━━━━━━━━━━━━━━━━━━━\n\n" +
                `🏷️ Group: ${group.group_name}\n` +
                `⚙️ Prefix: ${group.prefix}\n` +
                `🔗 Anti-link: ${group.antilink_enabled ? "ON" : "OFF"}\n` +
                `👋 Welcome: ${group.welcome_enabled ? "ON" : "OFF"}\n` +
                `🚪 Leave: ${group.leave_enabled ? "ON" : "OFF"}\n` +
                `🎴 Card events: COMING SOON 🚧\n\n` +
                "📨 Welcome message:\n" +
                (group.welcome_message || "Default welcome message") +
                "\n\n" +
                "📤 Goodbye message:\n" +
                (group.leave_message || "Default goodbye message") +
                "\n\n" +
                "📜 Saved group rules:\n" +
                (group.rules || "No rules configured.") +
                "\n\n━━━━━━━━━━━━━━━━━━━━"
            );
        }
    });

    // SET GROUP RULES — ADMINS ONLY
    registry.register({
        name: "setrules",
        description: "Set this group's rules.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, rawArgs, reply }) {
            const rules = (rawArgs || "").trim();

            if (!rules) {
                await reply(
                    "Usage: .setrules Be respectful; no spam; respect everyone."
                );
                return;
            }

            const groupId = message.groupId || "unknown-group";

            getOrCreateGroup(
                groupId,
                message.groupName || "Unknown Group"
            );

            db.prepare(`
                UPDATE groups
                SET rules = ?
                WHERE group_id = ?
            `).run(rules, groupId);

            await reply("✅ Group rules saved successfully!");
        }
    });
    // PROMOTE A GROUP MEMBER
    registry.register({
        name: "promote",
        description: "Promote a group member to administrator.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, reply }) {
            const target = message.targetUserId || message.replyTargetId;
            const targetIsAdmin = message.targetUserId
                ? message.targetIsAdmin
                : message.replyTargetIsAdmin;

            if (!target) {
                await reply("Usage: reply to a member or mention them with .promote");
                return;
            }

            if (target === message.senderId) {
                await reply("You cannot use this command to promote yourself.");
                return;
            }

            if (targetIsAdmin) {
                await reply("That member is already a group administrator.");
                return;
            }

            if (message.groupBotIsAdmin !== true) {
                await reply("I need to be a group administrator to promote members.");
                return;
            }

            try {
                await message.updateGroupParticipant(target, "promote");
                await reply("Member successfully promoted to group administrator.");
            } catch (error) {
                console.error("Promote command error:", error);
                await reply("I couldn't promote that member. Check my group permissions and try again.");
            }
        }
    });

    // DEMOTE A GROUP ADMINISTRATOR
    registry.register({
        name: "demote",
        description: "Remove a member's administrator role.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, reply }) {
            const target = message.targetUserId || message.replyTargetId;
            const targetIsAdmin = message.targetUserId
                ? message.targetIsAdmin
                : message.replyTargetIsAdmin;

            if (!target) {
                await reply("Usage: reply to an administrator or mention them with .demote");
                return;
            }

            if (target === message.senderId) {
                await reply("You cannot use this command to demote yourself.");
                return;
            }

            if (!targetIsAdmin) {
                await reply("That member is not a group administrator.");
                return;
            }

            if (message.groupBotIsAdmin !== true) {
                await reply("I need to be a group administrator to demote members.");
                return;
            }

            try {
                await message.updateGroupParticipant(target, "demote");
                await reply("Member successfully demoted.");
            } catch (error) {
                console.error("Demote command error:", error);
                await reply("I couldn't demote that member. Check my group permissions and try again.");
            }
        }
    });

    // REMOVE A NON-ADMIN GROUP MEMBER
    registry.register({
        name: "kick",
        description: "Remove a non-admin member from the group.",
        groupOnly: true,
        adminOnly: true,

        async execute({ message, reply }) {
            const target = message.targetUserId || message.replyTargetId;
            const targetIsAdmin = message.targetUserId
                ? message.targetIsAdmin
                : message.replyTargetIsAdmin;

            if (!target) {
                await reply("Usage: reply to a member or mention them with .kick");
                return;
            }

            if (target === message.senderId) {
                await reply("You cannot remove yourself with this command.");
                return;
            }

            if (targetIsAdmin) {
                await reply("You cannot remove another group administrator.");
                return;
            }

            if (message.groupBotIsAdmin !== true) {
                await reply("I need to be a group administrator to remove members.");
                return;
            }

            try {
                await message.updateGroupParticipant(target, "remove");
                await reply("Member removal request completed.");
            } catch (error) {
                console.error("Kick command error:", error);
                await reply("I couldn't remove that member. Check my group permissions and try again.");
            }
        }
    });
}

module.exports = registerModerationCommands;
