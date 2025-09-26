// const express = require("express");
// const bodyParser = require("body-parser");
// const WebSocket = require("ws");
// const axios = require("axios");
// const cors = require("cors");

// const app = express();
// app.use(bodyParser.json());
// app.use(cors()); // Allow Flutter app to make requests

// const RPC_URL = "https://testnet.hashio.io/api"; // Hedera RPC
// const PORT = process.env.PORT || 3000;

// let txWatchList = {}; // { txHash: { status, timestamp, walletAddress } }

// // WebSocket server for Flutter clients
// const wss = new WebSocket.Server({ noServer: true });

// wss.on("connection", (ws) => {
//     console.log("Flutter client connected");

//     // Send current status of all pending transactions to new client
//     Object.keys(txWatchList).forEach(txHash => {
//         if (txWatchList[txHash].status === "pending") {
//             ws.send(JSON.stringify({
//                 txHash,
//                 status: "pending",
//                 walletAddress: txWatchList[txHash].walletAddress
//             }));
//         }
//     });

//     ws.on("message", (message) => {
//         try {
//             const data = JSON.parse(message);
//             console.log("Received from client:", data);
//         } catch (err) {
//             console.error("Invalid message from client:", message);
//         }
//     });

//     ws.on("close", () => {
//         console.log("Flutter client disconnected");
//     });

//     ws.on("error", (error) => {
//         console.error("WebSocket error:", error);
//     });
// });

// // Health check endpoint
// app.get("/health", (req, res) => {
//     res.json({
//         status: "ok",
//         activeTransactions: Object.keys(txWatchList).length,
//         timestamp: new Date().toISOString()
//     });
// });

// // Endpoint: MetaMask DApp reports new transaction
// app.post("/track-tx", (req, res) => {
//     const { txHash, walletAddress } = req.body;

//     if (!txHash) {
//         return res.status(400).json({ error: "Missing txHash" });
//     }

//     if (!walletAddress) {
//         return res.status(400).json({ error: "Missing walletAddress" });
//     }

//     // Check if already tracking this transaction
//     if (txWatchList[txHash]) {
//         return res.json({
//             message: "Transaction already being tracked",
//             txHash,
//             status: txWatchList[txHash].status
//         });
//     }

//     txWatchList[txHash] = {
//         status: "pending",
//         walletAddress,
//         timestamp: new Date().toISOString()
//     };

//     monitorTransaction(txHash);

//     console.log(`Started tracking transaction: ${txHash} for wallet: ${walletAddress}`);
//     res.json({ message: "Transaction tracking started", txHash });
// });

// // Get status of specific transaction
// app.get("/tx-status/:txHash", (req, res) => {
//     const { txHash } = req.params;

//     if (txWatchList[txHash]) {
//         res.json({
//             txHash,
//             status: txWatchList[txHash].status,
//             walletAddress: txWatchList[txHash].walletAddress,
//             timestamp: txWatchList[txHash].timestamp
//         });
//     } else {
//         res.status(404).json({ error: "Transaction not found" });
//     }
// });

// // Get all tracked transactions
// app.get("/transactions", (req, res) => {
//     res.json(txWatchList);
// });

// // Monitor a tx until it resolves
// async function monitorTransaction(txHash) {
//     console.log("Monitoring transaction:", txHash);
//     let attempts = 0;
//     const maxAttempts = 150; // 10 minutes with 4s intervals

//     const interval = setInterval(async () => {
//         attempts++;

//         try {
//             const resp = await axios.post(RPC_URL, {
//                 jsonrpc: "2.0",
//                 method: "eth_getTransactionReceipt",
//                 params: [txHash],
//                 id: 1
//             }, {
//                 timeout: 10000, // 10 second timeout
//                 headers: {
//                     'Content-Type': 'application/json'
//                 }
//             });

//             const receipt = resp.data.result;

//             if (receipt) {
//                 const status = receipt.status === "0x1" ? "success" : "failure";
//                 txWatchList[txHash].status = status;
//                 console.log(`Transaction ${txHash} → ${status}`);

//                 // Broadcast to all Flutter clients
//                 const message = JSON.stringify({
//                     txHash,
//                     status,
//                     walletAddress: txWatchList[txHash].walletAddress,
//                     receipt: {
//                         blockNumber: receipt.blockNumber,
//                         gasUsed: receipt.gasUsed,
//                         transactionHash: receipt.transactionHash
//                     }
//                 });

//                 wss.clients.forEach((client) => {
//                     if (client.readyState === WebSocket.OPEN) {
//                         client.send(message);
//                     }
//                 });

//                 clearInterval(interval); // Stop checking
//             } else if (attempts >= maxAttempts) {
//                 // Timeout after max attempts
//                 txWatchList[txHash].status = "timeout";
//                 console.log(`Transaction ${txHash} timed out after ${maxAttempts} attempts`);

//                 const message = JSON.stringify({
//                     txHash,
//                     status: "timeout",
//                     walletAddress: txWatchList[txHash].walletAddress
//                 });

//                 wss.clients.forEach((client) => {
//                     if (client.readyState === WebSocket.OPEN) {
//                         client.send(message);
//                     }
//                 });

//                 clearInterval(interval);
//             } else {
//                 console.log(`Transaction ${txHash} still pending... (attempt ${attempts}/${maxAttempts})`);
//             }
//         } catch (err) {
//             console.error("Error fetching receipt for", txHash, ":", err.message);

//             if (attempts >= maxAttempts) {
//                 txWatchList[txHash].status = "error";

//                 const message = JSON.stringify({
//                     txHash,
//                     status: "error",
//                     walletAddress: txWatchList[txHash].walletAddress,
//                     error: err.message
//                 });

//                 wss.clients.forEach((client) => {
//                     if (client.readyState === WebSocket.OPEN) {
//                         client.send(message);
//                     }
//                 });

//                 clearInterval(interval);
//             }
//         }
//     }, 4000); // check every 4 seconds
// }

// // Create HTTP server
// const server = app.listen(PORT, () => {
//     console.log(`🚀 Server running on port ${PORT}`);
//     console.log(`📡 WebSocket ready for Flutter connections`);
//     console.log(`🔍 Health check: http://localhost:${PORT}/health`);
// });

// // Upgrade HTTP → WebSocket
// server.on("upgrade", (req, socket, head) => {
//     wss.handleUpgrade(req, socket, head, (ws) => {
//         wss.emit("connection", ws, req);
//     });
// });

// // Graceful shutdown
// process.on('SIGTERM', () => {
//     console.log('SIGTERM received, shutting down gracefully');
//     server.close(() => {
//         console.log('Server closed');
//         process.exit(0);
//     });
// });

// process.on('SIGINT', () => {
//     console.log('SIGINT received, shutting down gracefully');
//     server.close(() => {
//         console.log('Server closed');
//         process.exit(0);
//     });
// });

// server.js
const express = require("express");
const bodyParser = require("body-parser");
const sqlite3 = require("sqlite3").verbose();
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 10000;

// Middleware
app.use(cors());
app.use(bodyParser.json());

// Initialize SQLite DB
const db = new sqlite3.Database("./transactions.db", (err) => {
    if (err) console.error(err.message);
    else console.log("Connected to SQLite database.");
});

// Create table if not exists
db.run(`
    CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        walletAddress TEXT,
        transactionHash TEXT,
        status TEXT DEFAULT 'pending',
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);

// Endpoint to receive txn hash from DApp
app.post("/report-txn", (req, res) => {
    const { walletAddress, transactionHash } = req.body;
    if (!walletAddress || !transactionHash) return res.status(400).send("Missing fields");

    db.run(
        "INSERT INTO transactions (walletAddress, transactionHash) VALUES (?, ?)",
        [walletAddress, transactionHash],
        function (err) {
            if (err) return res.status(500).send(err.message);
            res.json({ success: true, id: this.lastID });
        }
    );
});

// Endpoint for Flutter to poll
app.get("/poll-tx", (req, res) => {
    const { lastId = 0 } = req.query; // get only new txns
    db.all(
        "SELECT * FROM transactions WHERE id > ? ORDER BY id ASC",
        [lastId],
        (err, rows) => {
            if (err) return res.status(500).send(err.message);
            res.json(rows);
        }
    );
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
