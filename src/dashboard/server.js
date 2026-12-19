
const express = require("express");
const path = require("path");

const {
    getSnapshot,
    addLog,
    addError
} = require("./state");

const app = express();

const PORT = Number(process.env.PORT) || 3030;
const HOST = process.env.HOST || "127.0.0.1";

let whatsappSocket = null;
let authCredentials = null;
let pairingInProgress = false;
let pairingReady = false;

app.disable("x-powered-by");
app.use(express.json({ limit: "2kb" }));

app.get("/api/status", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(getSnapshot());
});

app.get("/api/health", (req, res) => {
    const snapshot = getSnapshot();

    res.json({
        status: snapshot.status,
        health: snapshot.health
    });
});

app.post("/api/pairing-code", async (req, res) => {
    if (!whatsappSocket || !authCredentials) {
        return res.status(503).json({
            error: "WhatsApp connection is not initialized."
        });
    }

    if (authCredentials.registered) {
        return res.status(409).json({
            error: "This WhatsApp session is already registered."
        });
    }

    if (!pairingReady) {
        return res.status(409).json({
            error: "WhatsApp is still preparing. Wait a moment and try again."
        });
    }

    if (pairingInProgress) {
        return res.status(409).json({
            error: "A pairing request is already in progress."
        });
    }

    const phoneNumber = String(
        req.body?.phoneNumber || ""
    ).trim();

    if (!/^[1-9]\d{9,14}$/.test(phoneNumber)) {
        return res.status(400).json({
            error: "Enter a valid international phone number using digits only."
        });
    }

    pairingInProgress = true;

    try {
        const code = await whatsappSocket.requestPairingCode(
            phoneNumber
        );

        addLog("WhatsApp pairing code generated.", "success");

        res.setHeader("Cache-Control", "no-store");
        res.json({ code });
    } catch (error) {
        addError(error, "Phone-number pairing");

        res.status(500).json({
            error: "Could not generate a pairing code. Check the WhatsApp connection and try again."
        });
    } finally {
        pairingInProgress = false;
    }
});

app.get("/", (req, res) => {
    res.sendFile(
        path.join(__dirname, "../../public/dashboard.html")
    );
});

function setWhatsAppSocket(socket, credentials) {
    whatsappSocket = socket;
    authCredentials = credentials;
    pairingReady = false;
}

function setPairingReady(ready) {
    pairingReady = ready === true;
}

function startDashboard() {
    const server = app.listen(PORT, HOST, () => {
        addLog("Dashboard server started.", "success");

        console.log(`RIMURU Dashboard: http://${HOST}:${PORT}`);
    });

    server.on("error", error => {
        console.error("Dashboard server error:", error.message);
    });

    return server;
}

module.exports = {
    app,
    startDashboard,
    setWhatsAppSocket,
    setPairingReady
};
