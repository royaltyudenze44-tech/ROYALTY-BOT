
const {
    getTopMembers,
    getLeastActiveMembers
} = require("../core/databaseManager");

const MENTION_BATCH_SIZE = 15;

function formatLastActivity(value) {
    if (!value) return "Unknown";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Unknown";
    }

    return date.toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Lagos"
    });
}

function splitIntoBatches(items, batchSize) {
    const batches = [];

    for (let i = 0; i < items.length; i += batchSize) {
        batches.push(items.slice(i, i + batchSize));
    }

    return batches;
}

function buildMentionBatch(members, title, startIndex, showLastActivity = false) {
    const lines = [
        title,
        "━━━━━━━━━━━━━━━━━━━━"
    ];

    members.forEach((member, index) => {
        const number = startIndex + index + 1;

        lines.push(
            `${number}. @${member.user_id.split("@")[0]}`,
            `   Messages: ${member.message_count}`
        );

        if (showLastActivity) {
            lines.push(
                `   Last active: ${formatLastActivity(member.last_message_at)}`
            );
        }
    });

    lines.push("━━━━━━━━━━━━━━━━━━━━");

    return {
        text: lines.join("\n"),
        mentions: members.map(member => member.user_id)
    };
}

async function sendMentionList(
    members,
    title,
    emptyMessage,
    reply,
    showLastActivity = false
) {
    if (!members.length) {
        await reply(emptyMessage);
        return;
    }

    const batches = splitIntoBatches(members, MENTION_BATCH_SIZE);

    for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];

        const batchTitle = batches.length > 1
            ? `${title} — PART ${batchIndex + 1}/${batches.length}`
            : title;

        const result = buildMentionBatch(
            batch,
            batchTitle,
            batchIndex * MENTION_BATCH_SIZE,
            showLastActivity
        );

        await reply(result);
    }
}

function registerActivityCommands(registry) {
    registry.register({
        name: "tm",
        aliases: ["activity", "active"],
        description: "Rank and mention group members by message count.",
        groupOnly: true,

        async execute({ message, reply }) {
            const members = getTopMembers(message.groupId, 10000);

            await sendMentionList(
                members,
                "🏆 RIMURU — TOP MEMBERS",
                "No group activity has been recorded yet.",
                reply
            );
        }
    });

    registry.register({
        name: "lm",
        aliases: ["inactive"],
        description: "Mention members inactive for 7–14 days.",
        groupOnly: true,

        async execute({ message, reply }) {
            const members = getLeastActiveMembers(
                message.groupId,
                7,
                14
            );

            await sendMentionList(
                members,
                "💤 RIMURU — LEAST ACTIVE MEMBERS",
                "No members match the 7–14 day inactivity period.",
                reply,
                true
            );
        }
    });
}

module.exports = registerActivityCommands;
