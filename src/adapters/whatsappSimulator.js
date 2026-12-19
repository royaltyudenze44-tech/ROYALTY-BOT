const fs = require("fs");
const path = require("path");

class WhatsAppSimulator {
    constructor(bot) {
        this.bot = bot;
    }

    async receiveMessage({
        text,
        senderId = "test-user",
        senderName = "WhatsApp User",
        groupId = "test-whatsapp-group",
        groupName = "RIMURU TEST GROUP",
        senderIsAdmin = false
    }) {
        console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
        console.log("📱 WHATSAPP GROUP MESSAGE");
        console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
        console.log(`Group: ${groupName}`);
        console.log(`Sender: ${senderName}`);
        console.log(`Message: ${text}`);
        console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

        const message = {
            text,
            senderId,
            senderName,
            senderIsAdmin,
            isGroup: true,
            groupId,
            groupName,
            platform: "whatsapp-simulator"
        };

        const handled = await this.bot.handleMessage(
            message,
            async (response) => {
                console.log("\n💧 RIMURU REPLY:");

                // Support ordinary text replies.
                if (typeof response === "string") {
                    console.log(response);
                    return;
                }

                // Support replies containing text and an image.
                if (response && typeof response === "object") {
                    if (response.text) {
                        console.log(response.text);
                    }

                    if (response.image) {
                        const imagePath = path.resolve(response.image);

                        if (fs.existsSync(imagePath)) {
                            console.log("\n🖼️ IMAGE ATTACHMENT READY:");
                            console.log(imagePath);
                            console.log("✅ Image file found successfully.");
                        } else {
                            console.log("\n⚠️ MENU IMAGE NOT FOUND:");
                            console.log(imagePath);
                            console.log(
                                "Check that rimuru-menu.png is inside the media folder."
                            );
                        }
                    }
                }
            }
        );

        if (!handled) {
            console.log("\n💬 Message delivered to group.");
        }

        return handled;
    }

    async simulateMemberJoin({
        memberId = "new-member",
        memberName = "New Member",
        groupId = "test-whatsapp-group",
        groupName = "RIMURU TEST GROUP"
    }) {
        console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
        console.log("👤 NEW GROUP MEMBER");
        console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
        console.log(`Group: ${groupName}`);
        console.log(`Member: ${memberName}`);
        console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

        console.log("\n💧 RIMURU: Join event received.");

        return true;
    }
}

module.exports = WhatsAppSimulator;