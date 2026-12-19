
const crypto = require("crypto");

function calculate(expression) {
    const input = String(expression || "").replace(/\s+/g, "");

    if (!input || input.length > 100) {
        throw new Error("Enter a valid calculation (maximum 100 characters).");
    }

    const tokens = input.match(/\d+(?:\.\d+)?|[()+\-*/%^]/g);

    if (!tokens || tokens.join("") !== input) {
        throw new Error("Invalid characters in calculation.");
    }

    let position = 0;

    function peek() {
        return tokens[position];
    }

    function consume() {
        return tokens[position++];
    }

    function primary() {
        const token = peek();

        if (token === "+" || token === "-") {
            consume();
            const value = primary();
            return token === "-" ? -value : value;
        }

        if (token === "(") {
            consume();
            const value = addSub();

            if (consume() !== ")") {
                throw new Error("Missing closing bracket.");
            }

            return value;
        }

        if (!token || !/^\d+(?:\.\d+)?$/.test(token)) {
            throw new Error("Invalid calculation.");
        }

        consume();
        return Number(token);
    }

    function power() {
        const left = primary();

        if (peek() === "^") {
            consume();
            return Math.pow(left, power());
        }

        return left;
    }

    function multiplyDivide() {
        let value = power();

        while (["*", "/", "%"].includes(peek())) {
            const operator = consume();
            const right = power();

            if (right === 0 && (operator === "/" || operator === "%")) {
                throw new Error("Division by zero is not allowed.");
            }

            if (operator === "*") value *= right;
            if (operator === "/") value /= right;
            if (operator === "%") value %= right;
        }

        return value;
    }

    function addSub() {
        let value = multiplyDivide();

        while (peek() === "+" || peek() === "-") {
            const operator = consume();
            const right = multiplyDivide();

            value = operator === "+"
                ? value + right
                : value - right;
        }

        return value;
    }

    const result = addSub();

    if (position !== tokens.length || !Number.isFinite(result)) {
        throw new Error("Invalid or out-of-range calculation.");
    }

    return result;
}

function registerToolsCommands(registry) {

    // CALCULATOR
    registry.register({
        name: "calc",
        aliases: ["calculate"],
        description: "Calculate basic mathematical expressions.",

        async execute({ rawArgs, reply }) {
            try {
                const result = calculate(rawArgs);

                await reply(
                    "RIMURU CALCULATOR\n\n" +
                    `Expression: ${rawArgs}\n` +
                    `Result: ${result}`
                );
            } catch (error) {
                await reply(
                    "CALCULATOR ERROR\n\n" +
                    error.message +
                    "\n\nExample: .calc (25 + 5) * 2"
                );
            }
        }
    });

    // QR CODE GENERATOR
    registry.register({
        name: "qr",
        description: "Generate a QR code from text or a link.",

        async execute({ rawArgs, reply }) {
            const content = rawArgs.trim();

            if (!content) {
                await reply(
                    "RIMURU QR GENERATOR\n\n" +
                    "Usage: .qr your text or link\n\n" +
                    "Example: .qr https://example.com"
                );
                return;
            }

            if (content.length > 1500) {
                await reply("That content is too long for this QR command.");
                return;
            }

            const imageUrl =
                "https://api.qrserver.com/v1/create-qr-code/" +
                "?size=300x300&data=" +
                encodeURIComponent(content);

            await reply({
                text: "RIMURU QR CODE\n\nScan the image to read your content.",
                imageUrl
            });
        }
    });

    // TIME
    registry.register({
        name: "time",
        description: "Display the current time and date.",

        async execute({ reply }) {
            const now = new Date();

            const date = new Intl.DateTimeFormat("en-GB", {
                timeZone: "Africa/Lagos",
                dateStyle: "full"
            }).format(now);

            const time = new Intl.DateTimeFormat("en-GB", {
                timeZone: "Africa/Lagos",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hour12: true
            }).format(now);

            await reply(
                "RIMURU TIME SERVICE\n\n" +
                `Date: ${date}\n` +
                `Time: ${time}\n` +
                "Timezone: West Africa Time (WAT)"
            );
        }
    });

    // PASSWORD GENERATOR
    registry.register({
        name: "password",
        aliases: ["passgen"],
        description: "Generate a random password privately.",

        async execute({ message, args, reply }) {
            if (message.isGroup) {
                await reply(
                    "For your privacy, use .password in a private chat with RIMURU."
                );
                return;
            }

            const requestedLength = args[0]
                ? Number(args[0])
                : 16;

            if (
                !Number.isInteger(requestedLength) ||
                requestedLength < 12 ||
                requestedLength > 32
            ) {
                await reply(
                    "Choose a password length from 12 to 32 characters.\n\n" +
                    "Example: .password 20"
                );
                return;
            }

            const characters =
                "ABCDEFGHJKLMNPQRSTUVWXYZ" +
                "abcdefghijkmnopqrstuvwxyz" +
                "23456789!@#$%&*_-";

            let password = "";

            for (let i = 0; i < requestedLength; i++) {
                password += characters[
                    crypto.randomInt(characters.length)
                ];
            }

            await reply(
                "RIMURU PASSWORD GENERATOR\n\n" +
                `Generated password:\n${password}\n\n` +
                "Save it in a trusted password manager. " +
                "Do not share it with anyone."
            );
        }
    });
}

module.exports = registerToolsCommands;
