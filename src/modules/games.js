
const path = require("path");
const fs = require("fs");

const games = new Map();

const LOBBY_TIME = 30;
const TTT_TIME = 20;
const QUIZ_TIME = 20;
const RPS_TIME = 30;
const GUESS_TIME = 30;

const victoryGif = path.join(
    __dirname,
    "../../media/games/victory/anime-victory.gif"
);

const fallbackGif = path.join(
    __dirname,
    "../../media/reactions/dance/anime-dance.gif"
);

const quizQuestions = [
    {
        question: "🍥 Who is the main character of Naruto?",
        options: ["A. Sasuke", "B. Naruto", "C. Kakashi", "D. Itachi"],
        answer: "B"
    },
    {
        question: "⚔️ What is the name of Ichigo's anime?",
        options: ["A. Bleach", "B. One Piece", "C. Fairy Tail", "D. Black Clover"],
        answer: "A"
    },
    {
        question: "💧 What is Rimuru Tempest?",
        options: ["A. Dragon", "B. Human", "C. Slime", "D. Demon"],
        answer: "C"
    },
    {
        question: "🏴‍☠️ Who wants to become the Pirate King?",
        options: ["A. Zoro", "B. Luffy", "C. Sanji", "D. Ace"],
        answer: "B"
    },
    {
        question: "👁️ Which anime features the Sharingan?",
        options: ["A. Naruto", "B. Bleach", "C. Death Note", "D. Demon Slayer"],
        answer: "A"
    }
];

const words = [
    "anime", "dragon", "slime", "ninja",
    "sword", "magic", "shadow", "king",
    "hero", "spirit"
];

function normalizeName(name) {
    return String(name || "")
        .replace(/^@/, "")
        .trim()
        .toLowerCase();
}

function getGameKey(message) {
    return message.groupId || "default-group";
}

function getGame(groupId) {
    return games.get(groupId);
}

function send(game, text) {
    if (game && typeof game.reply === "function") {
        return Promise.resolve(game.reply(text)).catch(console.error);
    }
    return Promise.resolve();
}

function sendWinner(game, name, extra = "") {
    const gif = fs.existsSync(victoryGif)
        ? victoryGif
        : fallbackGif;

    const response = {
        text:
            "🏆 RIMURU GAME CENTER 🏆\n\n" +
            `🎉 @${name} WON!\n\n` +
            "👑 Congratulations, champion!\n" +
            "💧 RIMURU TEMPEST celebrates your victory!" +
            extra,
        image: fs.existsSync(gif) ? gif : null
    };

    return Promise.resolve(game.reply(response)).catch(console.error);
}

function stopTimers(game) {
    if (!game) return;

    if (game.timer) clearTimeout(game.timer);
    if (game.lobbyTimer) clearTimeout(game.lobbyTimer);
}

function clearGame(groupId) {
    const game = games.get(groupId);
    stopTimers(game);
    games.delete(groupId);
}

function requireGroup(message, reply) {
    if (message.isGroup) return true;

    reply("🎮 These games are currently available in group chats.");
    return false;
}

function samePlayer(message, player) {
    return (
        message.senderId === player.id ||
        normalizeName(message.senderName) === normalizeName(player.name)
    );
}

function registerGame(registry, command) {
    registry.register(command);
}

function getHeatTime(wordsAccepted) {
    if (wordsAccepted >= 16) return 5;
    if (wordsAccepted >= 13) return 10;
    if (wordsAccepted >= 10) return 15;
    if (wordsAccepted >= 7) return 20;
    if (wordsAccepted >= 4) return 25;
    return 30;
}

function wordChainTurn(groupId, game) {
    if (games.get(groupId) !== game || game.type !== "wordchain") return;

    if (game.players.length <= 1) {
        if (game.players.length === 1) {
            clearGame(groupId);
            sendWinner(
                game,
                game.players[0].name,
                "\n\n🔥 Last survivor of the HEAT WAVE!"
            );
        } else {
            clearGame(groupId);
            send(game, "🤝 No players remain. Word Chain ended.");
        }
        return;
    }

    const player = game.players[game.turn];

    const seconds = getHeatTime(game.used.length);
    game.turnEndsAt = Date.now() + seconds * 1000;

    send(
        game,
        "🔥 HEAT WAVE TURN!\n\n" +
        `🎮 Current player: @${player.name}\n` +
        `⏳ You have ${seconds} seconds!\n` +
        `🔠 Required starting letter: ${
            game.lastWord ? game.lastWord.slice(-1).toUpperCase() : "ANY"
        }\n\n` +
        "📝 Submit using .word yourword"
    );

    game.timer = setTimeout(async () => {
        if (games.get(groupId) !== game) return;

        const eliminated = game.players[game.turn];

        await send(
            game,
            `⌛ TIME'S UP!\n\n🚫 @${eliminated.name} has been eliminated from Word Chain!`
        );

        game.players.splice(game.turn, 1);

        if (game.players.length <= 1) {
            wordChainTurn(groupId, game);
            return;
        }

        if (game.turn >= game.players.length) {
            game.turn = 0;
        }

        wordChainTurn(groupId, game);
    }, seconds * 1000);
}

function startWordChain(groupId, game) {
    if (games.get(groupId) !== game) return;

    if (game.players.length < 2) {
        clearGame(groupId);
        send(
            game,
            "❌ Not enough players joined!\n\n" +
            "🔗 Word Chain needs at least 2 players."
        );
        return;
    }

    if (game.lobbyTimer) clearTimeout(game.lobbyTimer);

    game.phase = "playing";
    game.turn = 0;
    game.lastWord = "";
    game.used = [];

    send(
        game,
        "🔥💧 HEAT WAVE ACTIVATED!\n\n" +
        `👥 Players: ${game.players.length}\n` +
        "🔗 WORD CHAIN HAS BEGUN!\n\n" +
        `⚡ First player: @${game.players[0].name}`
    );

    wordChainTurn(groupId, game);
}

function createTimedGame(groupId, game, seconds, onExpire) {
    game.timer = setTimeout(async () => {
        if (games.get(groupId) !== game) return;
        await onExpire();
    }, seconds * 1000);
}

function resetTimer(groupId, game, seconds, onExpire) {
    if (game.timer) clearTimeout(game.timer);

    game.turnEndsAt = Date.now() + seconds * 1000;

    createTimedGame(groupId, game, seconds, onExpire);
}

function registerGameCommands(registry) {

    // GAME MENU
    registerGame(registry, {
        name: "games",
        description: "Show the RIMURU Game Center.",

        async execute({ reply }) {
            await reply(
                "🎮💧 RIMURU GAME CENTER 💧🎮\n\n" +
                "❌ .ttt @name — Tic-Tac-Toe (20 sec)\n" +
                "🔗 .wordchain — Word Chain + HEAT WAVE\n" +
                "   .join — Join Word Chain lobby\n" +
                "   .word apple — Submit a word\n" +
                "🍥 .quiz — Anime Quiz (20 sec)\n" +
                "✊ .rps @name — Rock Paper Scissors (30 sec)\n" +
                "🔤 .guess — Guess the Word (30 sec)\n\n" +
                "🛑 .gstop — Stop active game\n" +
                "🏆 Challenge your friends!"
            );
        }
    });

    // TIC-TAC-TOE
    registerGame(registry, {
        name: "ttt",
        description: "Start a Tic-Tac-Toe match.",

        async execute({ message, rawArgs, reply }) {
            if (!requireGroup(message, reply)) return;

            const groupId = getGameKey(message);
            const target = rawArgs.trim().replace(/^@/, "");

            if (!target) {
                await reply("❌ Usage: .ttt @player");
                return;
            }

            if (normalizeName(target) === normalizeName(message.senderName)) {
                await reply("😅 You cannot challenge yourself!");
                return;
            }

            if (getGame(groupId)) {
                await reply("⚠️ Another game is already active!");
                return;
            }

            const game = {
                type: "ttt",
                reply,
                players: [
                    { id: message.senderId, name: message.senderName },
                    { id: null, name: target }
                ],
                board: ["1", "2", "3", "4", "5", "6", "7", "8", "9"],
                turn: 0
            };

            games.set(groupId, game);

            await reply(
                "❌⭕ TIC-TAC-TOE!\n\n" +
                `🎮 @${message.senderName} vs @${target}\n\n` +
                "❌ First player: Player 1\n" +
                "⭕ Second player: Player 2\n\n" +
                "⏳ Each turn has 20 seconds!\n" +
                "🎯 First move: .move 1"
            );

            resetTimer(groupId, game, TTT_TIME, async () => {
                const winner = game.players[1 - game.turn];
                clearGame(groupId);
                await sendWinner(
                    game,
                    winner.name,
                    "\n\n⌛ Opponent ran out of time!"
                );
            });
        }
    });

    registerGame(registry, {
        name: "move",
        description: "Make a Tic-Tac-Toe move.",

        async execute({ message, args, reply }) {
            const groupId = getGameKey(message);
            const game = getGame(groupId);

            if (!game || game.type !== "ttt") {
                await reply("🎮 No active Tic-Tac-Toe game.");
                return;
            }

            const playerIndex = game.players.findIndex(p =>
                samePlayer(message, p)
            );

            if (playerIndex === -1) {
                await reply("🚫 You are not a player.");
                return;
            }

            if (playerIndex !== game.turn) {
                await reply("⏳ It is not your turn!");
                return;
            }

            const position = Number(args[0]) - 1;

            if (!Number.isInteger(position) || position < 0 || position > 8) {
                await reply("⚠️ Choose a position from 1 to 9.");
                return;
            }

            if (game.board[position] === "❌" || game.board[position] === "⭕") {
                await reply("❌ That position is occupied!");
                return;
            }

            game.board[position] = playerIndex === 0 ? "❌" : "⭕";

            const lines = [
                [0, 1, 2], [3, 4, 5], [6, 7, 8],
                [0, 3, 6], [1, 4, 7], [2, 5, 8],
                [0, 4, 8], [2, 4, 6]
            ];

            const boardText =
                `${game.board[0]} | ${game.board[1]} | ${game.board[2]}\n` +
                "───┼───┼───\n" +
                `${game.board[3]} | ${game.board[4]} | ${game.board[5]}\n` +
                "───┼───┼───\n" +
                `${game.board[6]} | ${game.board[7]} | ${game.board[8]}`;

            const won = lines.some(line =>
                line.every(index => game.board[index] === game.board[position])
            );

            if (won) {
                clearGame(groupId);
                await sendWinner(game, game.players[playerIndex].name, "\n\n❌⭕ Tic-Tac-Toe champion!");
                return;
            }

            if (game.board.every(cell => cell === "❌" || cell === "⭕")) {
                clearGame(groupId);
                await reply("🤝 DRAW!\n\n" + boardText);
                return;
            }

            game.turn = 1 - game.turn;

            resetTimer(groupId, game, TTT_TIME, async () => {
                const winner = game.players[1 - game.turn];
                clearGame(groupId);
                await sendWinner(game, winner.name, "\n\n⌛ Opponent ran out of time!");
            });

            await reply(
                "🎮 TIC-TAC-TOE\n\n" +
                boardText + "\n\n" +
                `⏳ @${game.players[game.turn].name}'s turn — 20 seconds!`
            );
        }
    });

    // WORD CHAIN LOBBY
    registerGame(registry, {
        name: "wordchain",
        description: "Open a timed Word Chain lobby.",

        async execute({ message, reply }) {
            if (!requireGroup(message, reply)) return;

            const groupId = getGameKey(message);

            if (getGame(groupId)) {
                await reply("⚠️ Another game is active!");
                return;
            }

            const game = {
                type: "wordchain",
                phase: "lobby",
                reply,
                hostId: message.senderId,
                players: [
                    { id: message.senderId, name: message.senderName }
                ],
                lastWord: "",
                used: [],
                turn: 0,
                lobbyEndsAt: Date.now() + LOBBY_TIME * 1000
            };

            games.set(groupId, game);

            await reply(
                "🔗💧 RIMURU WORD CHAIN\n\n" +
                "🔥 HEAT WAVE LOBBY OPEN!\n\n" +
                "✅ Lobby creator: @" + message.senderName + "\n" +
                "👥 Players: 1/10\n" +
                "⏳ Starting in 30 seconds!\n\n" +
                "🎮 Type .join to enter.\n" +
                "🚫 Lobby closes automatically!"
            );

            game.lobbyTimer = setTimeout(
                () => startWordChain(groupId, game),
                LOBBY_TIME * 1000
            );
        }
    });

    registerGame(registry, {
        name: "join",
        description: "Join the Word Chain lobby.",

        async execute({ message, reply }) {
            const groupId = getGameKey(message);
            const game = getGame(groupId);

            if (!game || game.type !== "wordchain" || game.phase !== "lobby") {
                await reply("🔗 There is no open Word Chain lobby.");
                return;
            }

            if (game.players.some(p => p.id === message.senderId)) {
                await reply("ℹ️ You are already in the lobby!");
                return;
            }

            if (game.players.length >= 10) {
                await reply("🚫 The lobby is full! Maximum 10 players.");
                return;
            }

            game.players.push({
                id: message.senderId,
                name: message.senderName
            });

            await reply(
                `✅ @${message.senderName} has joined the lobby!\n\n` +
                `👥 PLAYERS: ${game.players.length}/10\n` +
                `⏳ ${Math.max(0, Math.ceil((game.lobbyEndsAt - Date.now()) / 1000))} seconds remaining!`
            );

            if (game.players.length === 10) {
                startWordChain(groupId, game);
            }
        }
    });

    registerGame(registry, {
        name: "word",
        description: "Submit a Word Chain word.",

        async execute({ message, rawArgs, reply }) {
            const groupId = getGameKey(message);
            const game = getGame(groupId);

            if (!game || game.type !== "wordchain" || game.phase !== "playing") {
                await reply("🔗 Word Chain is not currently running.");
                return;
            }

            const player = game.players[game.turn];

            if (!player || !samePlayer(message, player)) {
                await reply("⏳ Wait for your turn!");
                return;
            }

            const word = rawArgs.trim().toLowerCase();

            if (!/^[a-z]{2,20}$/.test(word)) {
                await reply("⚠️ Enter one English word using letters only.");
                return;
            }

            if (game.used.includes(word)) {
                await reply("🔁 That word has already been used!");
                return;
            }

            if (game.lastWord && word[0] !== game.lastWord.slice(-1)) {
                await reply(
                    `❌ Your word must start with ${game.lastWord.slice(-1).toUpperCase()}!`
                );
                return;
            }

            if (game.timer) clearTimeout(game.timer);

            game.used.push(word);
            game.lastWord = word;

            await reply(
                `✅ @${player.name} played ${word.toUpperCase()}!\n\n` +
                `🔥 Heat level: ${game.used.length} words\n` +
                `⏳ Next turn: ${getHeatTime(game.used.length)} seconds`
            );

            game.turn = (game.turn + 1) % game.players.length;
            wordChainTurn(groupId, game);
        }
    });

    // ANIME QUIZ
    registerGame(registry, {
        name: "quiz",
        description: "Start an anime quiz.",

        async execute({ message, reply }) {
            if (!requireGroup(message, reply)) return;

            const groupId = getGameKey(message);

            if (getGame(groupId)) {
                await reply("⚠️ Another game is active!");
                return;
            }

            const question = quizQuestions[
                Math.floor(Math.random() * quizQuestions.length)
            ];

            const game = {
                type: "quiz",
                reply,
                question
            };

            games.set(groupId, game);

            await reply(
                "🍥💧 RIMURU ANIME QUIZ!\n\n" +
                question.question + "\n\n" +
                question.options.join("\n") +
                "\n\n✍️ Answer using .answer A\n⏳ You have 20 seconds!"
            );

            createTimedGame(groupId, game, QUIZ_TIME, async () => {
                clearGame(groupId);
                await send(game, "⌛ TIME'S UP! The anime quiz has expired!");
            });
        }
    });

    registerGame(registry, {
        name: "answer",
        description: "Answer the active anime quiz.",

        async execute({ message, args, reply }) {
            const groupId = getGameKey(message);
            const game = getGame(groupId);

            if (!game || game.type !== "quiz") {
                await reply("🍥 There is no active quiz.");
                return;
            }

            const answer = String(args[0] || "").toUpperCase();

            if (!["A", "B", "C", "D"].includes(answer)) {
                await reply("⚠️ Answer with A, B, C or D.");
                return;
            }

            if (answer === game.question.answer) {
                clearGame(groupId);
                await sendWinner(game, message.senderName, "\n\n🍥 Anime Quiz champion!");
            } else {
                await reply("❌ Incorrect answer! Try again before time runs out.");
            }
        }
    });

    // ROCK PAPER SCISSORS
    registerGame(registry, {
        name: "rps",
        description: "Challenge someone to Rock Paper Scissors.",

        async execute({ message, rawArgs, reply }) {
            if (!requireGroup(message, reply)) return;

            const groupId = getGameKey(message);
            const game = getGame(groupId);
            const choice = rawArgs.trim().toLowerCase();

            if (game && game.type === "rps" &&
                ["rock", "paper", "scissors"].includes(choice)) {

                const index = game.players.findIndex(p => samePlayer(message, p));

                if (index === -1) {
                    await reply("🚫 You are not part of this match.");
                    return;
                }

                if (game.choices[index]) {
                    await reply("⚠️ You have already submitted your choice.");
                    return;
                }

                game.choices[index] = choice;

                if (!game.choices[0] || !game.choices[1]) {
                    await reply("✅ Choice locked! Waiting for the other player.");
                    return;
                }

                const [a, b] = game.choices;
                let winner = -1;

                if (a !== b) {
                    winner =
                        (a === "rock" && b === "scissors") ||
                        (a === "paper" && b === "rock") ||
                        (a === "scissors" && b === "paper") ? 0 : 1;
                }

                clearGame(groupId);

                if (winner === -1) {
                    await reply("🤝 IT'S A DRAW!");
                } else {
                    await sendWinner(game, game.players[winner].name, "\n\n✊ Rock Paper Scissors champion!");
                }

                await reply(
                    `✊ ${game.players[0].name}: ${a}\n` +
                    `✊ ${game.players[1].name}: ${b}`
                );
                return;
            }

            const target = choice.replace(/^@/, "");

            if (!target || normalizeName(target) === normalizeName(message.senderName)) {
                await reply("✊ Usage: .rps @player");
                return;
            }

            if (game) {
                await reply("⚠️ Another game is active!");
                return;
            }

            const newGame = {
                type: "rps",
                reply,
                players: [
                    { id: message.senderId, name: message.senderName },
                    { id: null, name: target }
                ],
                choices: []
            };

            games.set(groupId, newGame);

            await reply(
                "✊ ROCK PAPER SCISSORS!\n\n" +
                `⚔️ @${message.senderName} vs @${target}\n\n` +
                "🎮 Both players have 30 seconds!\n" +
                ".rps rock\n.rps paper\n.rps scissors"
            );

            createTimedGame(groupId, newGame, RPS_TIME, async () => {
                const missing = newGame.choices[0] ? 1 : 0;
                const winner = newGame.players[1 - missing];

                clearGame(groupId);

                if (newGame.choices[0] && newGame.choices[1]) return;

                if (!newGame.choices[0] && !newGame.choices[1]) {
                    await send(newGame, "⌛ Both players ran out of time. Match cancelled.");
                } else {
                    await sendWinner(newGame, winner.name, "\n\n⌛ Opponent failed to choose!");
                }
            });
        }
    });

    // GUESS THE WORD
    registerGame(registry, {
        name: "guess",
        description: "Start Guess the Word.",

        async execute({ message, reply }) {
            if (!requireGroup(message, reply)) return;

            const groupId = getGameKey(message);

            if (getGame(groupId)) {
                await reply("⚠️ Another game is active!");
                return;
            }

            const word = words[Math.floor(Math.random() * words.length)];

            const game = {
                type: "guess",
                reply,
                word,
                attempts: 0
            };

            games.set(groupId, game);

            await reply(
                "🔤💧 GUESS THE WORD!\n\n" +
                `💡 Hint: It has ${word.length} letters.\n` +
                "🎯 Use .ganswer yourword\n" +
                "⏳ You have 30 seconds!"
            );

            createTimedGame(groupId, game, GUESS_TIME, async () => {
                clearGame(groupId);
                await send(game, "⌛ TIME'S UP! Guess the Word has ended!");
            });
        }
    });

    registerGame(registry, {
        name: "ganswer",
        description: "Submit a Guess the Word answer.",

        async execute({ message, rawArgs, reply }) {
            const groupId = getGameKey(message);
            const game = getGame(groupId);

            if (!game || game.type !== "guess") {
                await reply("🔤 There is no active Guess the Word game.");
                return;
            }

            const guess = rawArgs.trim().toLowerCase();

            if (guess === game.word) {
                clearGame(groupId);
                await sendWinner(
                    game,
                    message.senderName,
                    `\n\n🔤 Correct word: ${game.word.toUpperCase()}`
                );
                return;
            }

            game.attempts++;

            await reply(
                `❌ Not correct!\n` +
                `🔢 Attempts: ${game.attempts}\n` +
                "💡 Keep guessing before time runs out!"
            );
        }
    });

    // STOP GAME
    registerGame(registry, {
        name: "gstop",
        description: "Stop the active game in this group.",

        async execute({ message, reply }) {
            const groupId = getGameKey(message);
            const game = getGame(groupId);

            if (!game) {
                await reply("🎮 There is no active game.");
                return;
            }

            clearGame(groupId);

            await reply(
                "🛑 GAME STOPPED!\n\n" +
                "💧 RIMURU has ended the current game."
            );
        }
    });
}

module.exports = registerGameCommands;
