
const os = require("os");

const state = {
    status: "offline",
    qrCode: null,
    startedAt: null,
    connectedAt: null,
    commandCount: 0,
    messagesReceived: 0,
    errors: [],
    logs: []
};

function addLog(message, type = "info") {
    state.logs.unshift({
        message,
        type,
        time: new Date().toISOString()
    });

    state.logs = state.logs.slice(0, 100);
}

function addError(error, source = "Bot") {
    const message = String(error?.message || error);

    state.errors.unshift({
        message,
        source,
        time: new Date().toISOString()
    });

    state.errors = state.errors.slice(0, 50);

    addLog(`${source}: ${message}`, "error");
}

function getSystemHealth() {
    const memory = process.memoryUsage();

    return {
        uptime: process.uptime(),
        memoryUsedMB: Math.round(memory.rss / 1024 / 1024),
        heapUsedMB: Math.round(memory.heapUsed / 1024 / 1024),
        totalMemoryMB: Math.round(os.totalmem() / 1024 / 1024),
        freeMemoryMB: Math.round(os.freemem() / 1024 / 1024),
        platform: os.platform(),
        nodeVersion: process.version
    };
}

function getSnapshot() {
    return {
        status: state.status,
        qrCode: state.qrCode,
        startedAt: state.startedAt,
        connectedAt: state.connectedAt,
        commandCount: state.commandCount,
        messagesReceived: state.messagesReceived,
        errors: state.errors,
        logs: state.logs,
        health: getSystemHealth()
    };
}

module.exports = {
    state,
    addLog,
    addError,
    getSystemHealth,
    getSnapshot
};
