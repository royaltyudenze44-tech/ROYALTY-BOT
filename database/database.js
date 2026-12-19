const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const path = require("path");

const databasePath = process.env.DATABASE_PATH || path.join(__dirname, "royalty-bot.db");
fs.mkdirSync(path.dirname(databasePath), { recursive: true });
const db = new DatabaseSync(databasePath);

db.exec("PRAGMA foreign_keys = ON");

// ============================================
// RIMURU TEMPEST — DATABASE INITIALIZATION
// ============================================

db.exec(`
    CREATE TABLE IF NOT EXISTS groups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id TEXT UNIQUE NOT NULL,
        group_name TEXT DEFAULT 'Unknown Group',
        prefix TEXT DEFAULT '.',
        rules TEXT DEFAULT '',
        welcome_enabled INTEGER DEFAULT 0,
        antilink_enabled INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT UNIQUE NOT NULL,
        username TEXT DEFAULT 'User',
        balance INTEGER DEFAULT 0,
        warnings INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS bot_stats (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        commands_executed INTEGER DEFAULT 0,
        unknown_commands INTEGER DEFAULT 0
    );

    INSERT OR IGNORE INTO bot_stats (id) VALUES (1);

    CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        amount INTEGER NOT NULL,
        transaction_type TEXT NOT NULL,
        description TEXT DEFAULT '',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(user_id)
    );
`);

// ============================================
// SAFE DATABASE MIGRATIONS
// ============================================

function addColumnIfMissing(table, column, definition) {
    const columns = db.prepare(
        "PRAGMA table_info(" + table + ")"
    ).all();

    const exists = columns.some(
        item => item.name === column
    );

    if (!exists) {
        db.exec(
            "ALTER TABLE " + table +
            " ADD COLUMN " + column + " " + definition
        );

        console.log(
            "Database migration: added " + table + "." + column
        );
    }
}

// ============================================
// WELCOME AND GOODBYE SETTINGS
// ============================================

addColumnIfMissing(
    "groups",
    "welcome_message",
    "TEXT DEFAULT 'Welcome {user} to {group}! 💧'"
);

addColumnIfMissing("groups", "leave_enabled", "INTEGER DEFAULT 0");

addColumnIfMissing(
    "groups",
    "leave_message",
    "TEXT DEFAULT 'Goodbye {user}! We will miss you in {group}. 👋'"
);

// ============================================
// DAILY ECONOMY FEATURE
// ============================================

addColumnIfMissing("users", "daily_claimed_at", "TEXT DEFAULT NULL");

// ============================================
// ROYALTY COMMUNITY REGISTRATION & BANKING
// ============================================

addColumnIfMissing(
    "users",
    "bank_balance",
    "INTEGER NOT NULL DEFAULT 0"
);

addColumnIfMissing(
    "users",
    "is_registered",
    "INTEGER NOT NULL DEFAULT 0"
);

addColumnIfMissing(
    "users",
    "registration_status",
    "TEXT NOT NULL DEFAULT 'unregistered'"
);

// ============================================
// WORK SHIFT SYSTEM
// ============================================

db.exec(`
    CREATE TABLE IF NOT EXISTS work_shifts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL UNIQUE,
        started_at INTEGER NOT NULL,
        ends_at INTEGER NOT NULL,
        miners INTEGER NOT NULL DEFAULT 3,
        fishermen INTEGER NOT NULL DEFAULT 3,
        efficiency INTEGER NOT NULL DEFAULT 100,
        last_resolved_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        FOREIGN KEY (user_id) REFERENCES users(user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_work_shifts_status
    ON work_shifts(status);
`);

// ============================================
// ONE PIECE CARD EVENT SETTINGS
// ============================================

addColumnIfMissing(
    "groups",
    "card_events_enabled",
    "INTEGER NOT NULL DEFAULT 0"
);

// ============================================
// GROUP ACTIVITY TRACKING
// ============================================

db.exec(`
    CREATE TABLE IF NOT EXISTS group_activity (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        username TEXT DEFAULT 'User',
        message_count INTEGER NOT NULL DEFAULT 0,
        first_message_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        last_message_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(group_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_group_activity_count
    ON group_activity (group_id, message_count DESC);

    CREATE INDEX IF NOT EXISTS idx_group_activity_last
    ON group_activity (group_id, last_message_at);
`);

// ============================================
// ONE PIECE CARD STORAGE
// ============================================

db.exec(`
    CREATE TABLE IF NOT EXISTS spawned_cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        card_id TEXT UNIQUE NOT NULL,
        card_name TEXT NOT NULL,
        rarity TEXT NOT NULL,
        image_path TEXT DEFAULT NULL,
        status TEXT NOT NULL DEFAULT 'available',
        spawned_group TEXT NOT NULL,
        spawned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        claimed_by TEXT DEFAULT NULL,
        claimed_at TEXT DEFAULT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_spawned_cards_status
    ON spawned_cards(status);

    CREATE TABLE IF NOT EXISTS user_cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        card_id TEXT NOT NULL,
        acquired_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (card_id) REFERENCES spawned_cards(card_id),
        UNIQUE(user_id, card_id)
    );

    CREATE INDEX IF NOT EXISTS idx_user_cards_user
    ON user_cards(user_id);
`);

// ============================================
// GROUP MUTED MEMBERS
// ============================================

db.exec(`
    CREATE TABLE IF NOT EXISTS muted_members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        muted_by TEXT NOT NULL,
        muted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(group_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_muted_members_group
    ON muted_members(group_id);
`);

// ============================================
// ANTI-LINK WARNING TRACKING
// ============================================

db.exec(`
    CREATE TABLE IF NOT EXISTS antilink_warnings (
        group_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        warnings INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (group_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_antilink_warnings_group
    ON antilink_warnings(group_id);
`);

// ============================================
// DATABASE READY
// ============================================

console.log("========================================");
console.log("       RIMURU TEMPEST DATABASE");
console.log("========================================");
console.log("Original tables: READY");
console.log("Welcome settings: READY");
console.log("Daily economy: READY");
console.log("Work shifts: READY");
console.log("Group activity: READY");
console.log("Card event settings: READY (OFF by default)");
console.log("One Piece card storage: READY");
console.log("Muted members storage: READY");
console.log("Anti-link warnings storage: READY");
console.log("========================================");
console.log("ROYALTY BOT DATABASE READY!");

module.exports = db;