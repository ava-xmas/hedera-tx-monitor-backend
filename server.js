// server.js
const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 8080; // Railway defaults to 8080, so let's use that for compatibility

// 🚨 FIX 1: Middleware configuration
// 1. Enable CORS for all origins (Crucial for Flutter/DApp interaction)
app.use(cors());
// 2. Parse incoming JSON requests. This must be BEFORE any app.post/app.put route.
app.use(express.json());
// 3. Optional: Basic URL-encoded form data parser (for completeness)
app.use(express.urlencoded({ extended: true }));

// Initialize SQLite DB
const db = new sqlite3.Database("./transactions.db", (err) => {
    if (err) console.error("Database connection error:", err.message);
    else console.log("Connected to SQLite database: transactions.db");
});

// Create table if not exists
db.run(`
    CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        walletAddress TEXT NOT NULL,
        transactionHash TEXT NOT NULL UNIQUE, 
        status TEXT DEFAULT 'pending',
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`, (err) => {
    if (err) console.error("Error creating table:", err.message);
});

// Endpoint to receive txn hash from DApp
// URL: /report-txn
app.post("/report-txn", (req, res) => {
    // 🚨 The request body (req.body) is now correctly parsed here
    const { walletAddress, transactionHash } = req.body;

    console.log(`Received report: Hash=${transactionHash}, Wallet=${walletAddress}`);

    if (!walletAddress || !transactionHash) {
        return res.status(400).json({ error: "Missing required fields (walletAddress or transactionHash)" });
    }

    db.run(
        "INSERT INTO transactions (walletAddress, transactionHash) VALUES (?, ?)",
        [walletAddress, transactionHash],
        function (err) {
            if (err) {
                // Handle unique constraint violation (if hash already exists)
                if (err.message.includes("UNIQUE constraint failed")) {
                    return res.status(200).json({ success: true, message: "Transaction already reported.", id: this.lastID });
                }
                console.error("DB INSERT Error:", err.message);
                return res.status(500).json({ error: err.message });
            }
            res.status(201).json({ success: true, message: "Transaction reported successfully.", id: this.lastID });
        }
    );
});

// Endpoint for Flutter to poll for NEW transactions
// URL: /poll-tx?lastId=0
app.get("/poll-tx", (req, res) => {
    // Ensure lastId is treated as an integer for comparison
    const lastId = parseInt(req.query.lastId) || 0;

    db.all(
        "SELECT * FROM transactions WHERE id > ? ORDER BY id ASC",
        [lastId],
        (err, rows) => {
            if (err) {
                console.error("DB SELECT Error:", err.message);
                return res.status(500).json({ error: err.message });
            }
            res.json(rows);
        }
    );
});

// Endpoint for Flutter to get status of specific hashes
// URL: /get-tx-statuses
app.post("/report-tx", (req, res) => {
    const { txHashes } = req.body;
    if (!Array.isArray(txHashes) || txHashes.length === 0) {
        return res.status(400).json({ error: "Invalid or missing txHashes array." });
    }

    // Create placeholders for the SQL query: ?, ?, ?...
    const placeholders = txHashes.map(() => '?').join(',');
    const sql = `SELECT * FROM transactions WHERE transactionHash IN (${placeholders})`;

    db.all(sql, txHashes, (err, rows) => {
        if (err) {
            console.error("DB Status Select Error:", err.message);
            return res.status(500).json({ error: err.message });
        }

        // Return the rows directly. The Flutter app will process them.
        res.json(rows);
    });
});


// Start server
app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`🔍 Access the backend at http://localhost:${PORT}`);
});