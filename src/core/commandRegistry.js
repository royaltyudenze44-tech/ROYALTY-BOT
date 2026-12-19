
class CommandRegistry {
    constructor() {
        this.commands = new Map();
        this.aliases = new Map();
    }

    register(command) {
        if (
            !command ||
            typeof command.name !== "string" ||
            !command.name.trim() ||
            typeof command.execute !== "function"
        ) {
            throw new Error("Invalid command registration.");
        }

        const name = command.name.trim().toLowerCase();

        if (this.commands.has(name) || this.aliases.has(name)) {
            throw new Error(`Command already exists: ${name}`);
        }

        const aliases = (command.aliases || []).map(alias => {
            if (typeof alias !== "string" || !alias.trim()) {
                throw new Error(`Invalid alias for command: ${name}`);
            }

            return alias.trim().toLowerCase();
        });

        // Validate every alias before changing the registry.
        const uniqueAliases = new Set();

        for (const alias of aliases) {
            if (
                alias === name ||
                uniqueAliases.has(alias) ||
                this.commands.has(alias) ||
                this.aliases.has(alias)
            ) {
                throw new Error(`Alias already exists: ${alias}`);
            }

            uniqueAliases.add(alias);
        }

        const registeredCommand = {
            description: "No description available.",
            aliases,
            groupOnly: false,
            adminOnly: false,
            ownerOnly: false,
            economyOnly: false,
            ...command,
            name,
            aliases
        };

        this.commands.set(name, registeredCommand);

        for (const alias of aliases) {
            this.aliases.set(alias, name);
        }

        return registeredCommand;
    }

    get(name) {
        if (typeof name !== "string") return null;

        const normalized = name.trim().toLowerCase();
        const realName = this.aliases.get(normalized) || normalized;

        return this.commands.get(realName) || null;
    }

    list() {
        return Array.from(this.commands.values());
    }
}

module.exports = CommandRegistry;
