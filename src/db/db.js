const Database = require('better-sqlite3');
const path = require('path');
const { app } = require('electron');

let db;

function initDb() {
    const isDev = process.env.NODE_ENV === 'development';
    // In dev, use project folder. In prod, use userData folder.
    const dbPath = isDev
        ? path.join(__dirname, '../../pos.db')
        : path.join(app.getPath('userData'), 'pos.db');

    db = new Database(dbPath);

    // Enable WAL mode for better performance
    db.pragma('journal_mode = WAL');

    // Create tables here
    console.log('Connected to SQLite database at', dbPath);

    return db;
}

function getDb() {
    if (!db) {
        throw new Error('Database not initialized. Call initDb() first.');
    }
    return db;
}

module.exports = {
    initDb,
    getDb
};
