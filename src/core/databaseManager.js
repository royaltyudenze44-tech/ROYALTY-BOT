const db = require("../../database/database");

// ========================================
// USERS AND GROUPS
// ========================================

function getOrCreateUser(userId, username = "User") {
    db.prepare(`
        INSERT OR IGNORE INTO users (user_id, username)
        VALUES (?, ?)
    `).run(userId, username);

    return db.prepare(`
        SELECT * FROM users WHERE user_id = ?
    `).get(userId);
}

function getOrCreateGroup(groupId, groupName = "Unknown Group") {
    db.prepare(`
        INSERT OR IGNORE INTO groups (group_id, group_name)
        VALUES (?, ?)
    `).run(groupId, groupName);

    return db.prepare(`
        SELECT * FROM groups WHERE group_id = ?
    `).get(groupId);
}

// ========================================
// BOT STATISTICS
// ========================================

function recordCommand(isUnknown = false) {
    const column = isUnknown
        ? "unknown_commands"
        : "commands_executed";

    db.prepare(`
        UPDATE bot_stats
        SET ${column} = ${column} + 1
        WHERE id = 1
    `).run();
}

function getStats() {
    return db.prepare(`
        SELECT commands_executed, unknown_commands
        FROM bot_stats
        WHERE id = 1
    `).get();
}

// ========================================
// GROUP ACTIVITY TRACKING
// ========================================

db.exec(`
    CREATE TABLE IF NOT EXISTS group_activity_aliases (
        group_id TEXT NOT NULL,
        alias_user_id TEXT NOT NULL,
        canonical_user_id TEXT NOT NULL,
        PRIMARY KEY (group_id, alias_user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_group_activity_alias_canonical
    ON group_activity_aliases (group_id, canonical_user_id);
`);
function recordGroupMessage(groupId, userId, username, aliases = []) {
    if (!groupId || !userId) return;

    const now = new Date().toISOString();

    const normalize = value => {
        if (typeof value !== "string") return null;

        const normalized = value
            .trim()
            .replace(/:\d+@/, "@")
            .toLowerCase();

        return normalized || null;
    };

    const identifiers = [...new Set(
        [userId, ...aliases]
            .filter(value => typeof value === "string" && value.trim())
            .flatMap(value => {
                const normalized = normalize(value);
                return normalized ? [normalized, value.trim()] : [];
            })
    )];

    const phoneJid = identifiers.find(
        value => value.endsWith("@s.whatsapp.net")
    );

    const placeholders = identifiers.map(() => "?").join(", ");

    const previousMapping = db.prepare(`
        SELECT canonical_user_id
        FROM group_activity_aliases
        WHERE group_id = ?
          AND alias_user_id IN (${placeholders})
        LIMIT 1
    `).get(groupId, ...identifiers);

    const canonicalId =
        phoneJid ||
        normalize(previousMapping?.canonical_user_id) ||
        normalize(userId);

    if (!canonicalId) return;

    const allIdentifiers = [...new Set([
        ...identifiers,
        canonicalId,
        previousMapping?.canonical_user_id
    ].filter(Boolean))];

    const allPlaceholders = allIdentifiers.map(() => "?").join(", ");

    db.exec("BEGIN IMMEDIATE");
    try {
        const existing = db.prepare(`
            SELECT
                COALESCE(SUM(message_count), 0) AS total_messages,
                MIN(first_message_at) AS first_message,
                MAX(last_message_at) AS last_message
            FROM group_activity
            WHERE group_id = ?
              AND user_id IN (${allPlaceholders})
        `).get(groupId, ...allIdentifiers);

        const totalMessages = Number(existing?.total_messages || 0) + 1;

        const firstMessage = existing?.first_message || now;

        db.prepare(`
            DELETE FROM group_activity
            WHERE group_id = ?
              AND user_id IN (${allPlaceholders})
              AND user_id != ?
        `).run(groupId, ...allIdentifiers, canonicalId);

        db.prepare(`
            INSERT INTO group_activity (
                group_id,
                user_id,
                username,
                message_count,
                first_message_at,
                last_message_at
            )
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(group_id, user_id)
            DO UPDATE SET
                username = excluded.username,
                message_count = excluded.message_count,
                first_message_at = excluded.first_message_at,
                last_message_at = excluded.last_message_at
        `).run(
            groupId,
            canonicalId,
            username || "User",
            totalMessages,
            firstMessage,
            now
        );

        // Move any older aliases to the preferred canonical identity.
        db.prepare(`
            UPDATE group_activity_aliases
            SET canonical_user_id = ?
            WHERE group_id = ?
              AND canonical_user_id IN (${allPlaceholders})
        `).run(canonicalId, groupId, ...allIdentifiers);

        const saveAlias = db.prepare(`
            INSERT INTO group_activity_aliases (
                group_id,
                alias_user_id,
                canonical_user_id
            )
            VALUES (?, ?, ?)
            ON CONFLICT(group_id, alias_user_id)
            DO UPDATE SET
                canonical_user_id = excluded.canonical_user_id
        `);

        for (const identifier of identifiers) {
            saveAlias.run(groupId, identifier, canonicalId);
        }

        saveAlias.run(groupId, canonicalId, canonicalId);
        db.exec("COMMIT");
    } catch (error) {
        try {
            db.exec("ROLLBACK");
        } catch {}

        throw error;
    }
}
function getTopMembers(groupId, limit = 10000) {
    return db.prepare(`
        SELECT user_id, username, message_count, last_message_at
        FROM group_activity
        WHERE group_id = ?
          AND message_count > 0
        ORDER BY message_count DESC, last_message_at DESC
        LIMIT ?
    `).all(groupId, limit);
}

function getLeastActiveMembers(groupId, daysMin = 7, daysMax = 14) {
    return db.prepare(`
        SELECT user_id, username, message_count, last_message_at
        FROM group_activity
        WHERE group_id = ?
          AND datetime(last_message_at) <= datetime('now', ?)
          AND datetime(last_message_at) >= datetime('now', ?)
        ORDER BY last_message_at ASC
    `).all(
        groupId,
        `-${daysMin} days`,
        `-${daysMax} days`
    );
}

// ========================================
// ONE PIECE CARD EVENTS
// ========================================

function areCardEventsEnabled(groupId) {
    // Card events are temporarily disabled.
    return false;
}

function getLatestCardSpawn(groupId) {
    return db.prepare(`
        SELECT *
        FROM spawned_cards
        WHERE spawned_group = ?
        ORDER BY datetime(spawned_at) DESC
        LIMIT 1
    `).get(groupId) || null;
}

function isCardSpawnReady(groupId, cooldownMinutes = 30) {
    const latest = getLatestCardSpawn(groupId);

    if (!latest) return true;

    const lastSpawnTime = new Date(
        latest.spawned_at.replace(" ", "T") + "Z"
    ).getTime();

    if (!Number.isFinite(lastSpawnTime)) return true;

    const elapsed = Date.now() - lastSpawnTime;

    return elapsed >= cooldownMinutes * 60 * 1000;
}

function createSpawnedCard({
    cardId,
    cardName,
    rarity,
    imagePath = null,
    groupId
}) {
    if (!cardId || !cardName || !rarity || !groupId) {
        throw new Error("Missing required card information.");
    }

    const result = db.prepare(`
        INSERT INTO spawned_cards (
            card_id,
            card_name,
            rarity,
            image_path,
            status,
            spawned_group
        )
        VALUES (?, ?, ?, ?, 'available', ?)
    `).run(
        cardId,
        cardName,
        rarity,
        imagePath,
        groupId
    );

    return db.prepare(`
        SELECT *
        FROM spawned_cards
        WHERE id = ?
    `).get(Number(result.lastInsertRowid));
}

function getAvailableCard(groupId) {
    return db.prepare(`
        SELECT *
        FROM spawned_cards
        WHERE spawned_group = ?
          AND status = 'available'
        ORDER BY datetime(spawned_at) DESC
        LIMIT 1
    `).get(groupId) || null;
}

function getCardById(cardId) {
    return db.prepare(`
        SELECT *
        FROM spawned_cards
        WHERE card_id = ?
    `).get(cardId) || null;
}

// ========================================
// CARD CLAIMING
// ========================================

function claimSpawnedCard(userId, cardId) {
    if (!userId || !cardId) {
        return {
            success: false,
            reason: "invalid_input"
        };
    }

    db.exec("BEGIN IMMEDIATE");

    try {
        const card = db.prepare(`
            SELECT *
            FROM spawned_cards
            WHERE card_id = ?
        `).get(cardId);

        if (!card) {
            db.exec("ROLLBACK");

            return {
                success: false,
                reason: "not_found"
            };
        }

        if (card.status !== "available") {
            db.exec("ROLLBACK");

            return {
                success: false,
                reason: "already_claimed",
                card
            };
        }

        const update = db.prepare(`
            UPDATE spawned_cards
            SET
                status = 'claimed',
                claimed_by = ?,
                claimed_at = CURRENT_TIMESTAMP
            WHERE card_id = ?
              AND status = 'available'
        `).run(userId, cardId);

        if (Number(update.changes) !== 1) {
            db.exec("ROLLBACK");

            return {
                success: false,
                reason: "already_claimed"
            };
        }

        db.prepare(`
            INSERT INTO user_cards (
                user_id,
                card_id
            )
            VALUES (?, ?)
        `).run(userId, cardId);

        db.exec("COMMIT");

        return {
            success: true,
            reason: "claimed",
            card: getCardById(cardId)
        };
    } catch (error) {
        db.exec("ROLLBACK");
        throw error;
    }
}

// ========================================
// COLLECTIONS
// ========================================

function getUserCollection(userId) {
    return db.prepare(`
        SELECT
            cards.card_id,
            cards.card_name,
            cards.rarity,
            cards.image_path,
            cards.spawned_at,
            user_cards.acquired_at
        FROM user_cards
        INNER JOIN spawned_cards AS cards
            ON cards.card_id = user_cards.card_id
        WHERE user_cards.user_id = ?
        ORDER BY datetime(user_cards.acquired_at) DESC
    `).all(userId);
}

function getAllCardsForOwner() {
    return db.prepare(`
        SELECT *
        FROM spawned_cards
        ORDER BY datetime(spawned_at) DESC
    `).all();
}

function getCardCollectionCount(userId) {
    const result = db.prepare(`
        SELECT COUNT(*) AS total
        FROM user_cards
        WHERE user_id = ?
    `).get(userId);

    return result.total;
}

function getTotalSpawnedCards() {
    const result = db.prepare(`
        SELECT COUNT(*) AS total
        FROM spawned_cards
    `).get();

    return result.total;
}

// ========================================
// MEMBER MUTE MANAGEMENT
// ========================================

function muteMember(groupId, userId, mutedBy) {
    if (!groupId || !userId || !mutedBy) {
        throw new Error("Missing mute information.");
    }

    const result = db.prepare(`
        INSERT OR IGNORE INTO muted_members (
            group_id,
            user_id,
            muted_by
        )
        VALUES (?, ?, ?)
    `).run(groupId, userId, mutedBy);

    return Number(result.changes) === 1;
}

function unmuteMember(groupId, userId) {
    if (!groupId || !userId) return false;

    const result = db.prepare(`
        DELETE FROM muted_members
        WHERE group_id = ?
          AND user_id = ?
    `).run(groupId, userId);

    return Number(result.changes) === 1;
}

function isMutedMember(groupId, userId) {
    if (!groupId || !userId) return false;

    const result = db.prepare(`
        SELECT 1
        FROM muted_members
        WHERE group_id = ?
          AND user_id = ?
        LIMIT 1
    `).get(groupId, userId);

    return Boolean(result);
}

// ========================================
// ANTI-LINK WARNING MANAGEMENT
// ========================================

function recordAntiLinkWarning(groupId, userId) {
    if (!groupId || !userId) {
        throw new Error("Missing anti-link warning information.");
    }

    db.prepare(`
        INSERT INTO antilink_warnings (
            group_id,
            user_id,
            warnings
        )
        VALUES (?, ?, 1)

        ON CONFLICT(group_id, user_id)
        DO UPDATE SET
            warnings = MIN(
                antilink_warnings.warnings + 1,
                5
            )
    `).run(groupId, userId);

    const result = db.prepare(`
        SELECT warnings
        FROM antilink_warnings
        WHERE group_id = ?
          AND user_id = ?
    `).get(groupId, userId);

    return result ? result.warnings : 1;
}

function clearAntiLinkWarnings(groupId, userId) {
    if (!groupId || !userId) return false;

    const result = db.prepare(`
        DELETE FROM antilink_warnings
        WHERE group_id = ?
          AND user_id = ?
    `).run(groupId, userId);

    return Number(result.changes) === 1;
}

// ========================================
// EXPORTS
// ========================================

module.exports = {
    getOrCreateUser,
    getOrCreateGroup,
    recordCommand,
    getStats,

    recordGroupMessage,
    getTopMembers,
    getLeastActiveMembers,

    areCardEventsEnabled,
    getLatestCardSpawn,
    isCardSpawnReady,
    createSpawnedCard,
    getAvailableCard,
    getCardById,
    claimSpawnedCard,
    getUserCollection,
    getAllCardsForOwner,
    getCardCollectionCount,
    getTotalSpawnedCards,

    muteMember,
    unmuteMember,
    isMutedMember,

    recordAntiLinkWarning,
    clearAntiLinkWarnings
};