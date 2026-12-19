function parseCommand(text, prefix = ".") {
    if (typeof text !== "string") return null;

    const message = text.trim();

    if (!message.startsWith(prefix)) return null;

    const content = message.slice(prefix.length).trim();

    if (!content) return null;

    const parts = content.split(/\s+/);
    const command = parts.shift().toLowerCase();

    return {
        command,
        args: parts,
        rawArgs: parts.join(" "),
        prefix
    };
}

module.exports = { parseCommand };