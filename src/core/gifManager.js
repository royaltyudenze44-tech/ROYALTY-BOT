const fs = require("fs");
const path = require("path");

const reactionsDirectory = path.join(
    __dirname,
    "../../media/reactions"
);

const reactions = [
    "hug",
    "wave",
    "laugh",
    "dance",
    "cry",
    "pat",
    "bonk",
    "kiss",
    "defeat",
    "lick",
    "punch"
];

function getReactionGif(reaction) {
    if (typeof reaction !== "string") return null;

    const normalized = reaction.toLowerCase().trim();

    if (!reactions.includes(normalized)) return null;

    const folder = path.join(reactionsDirectory, normalized);

    if (!fs.existsSync(folder)) return null;

    const files = fs.readdirSync(folder).filter(file =>
        file.toLowerCase().endsWith(".mp4")
    );

    if (files.length === 0) return null;

    const selected = files[
        Math.floor(Math.random() * files.length)
    ];

    return path.join(folder, selected);
}

function getAvailableReactions() {
    return reactions.map(reaction => {
        const folder = path.join(reactionsDirectory, reaction);

        const files = fs.existsSync(folder)
            ? fs.readdirSync(folder).filter(file =>
                file.toLowerCase().endsWith(".mp4")
            )
            : [];

        return {
            reaction,
            gifCount: files.length,
            ready: files.length > 0
        };
    });
}

module.exports = {
    getReactionGif,
    getAvailableReactions
};