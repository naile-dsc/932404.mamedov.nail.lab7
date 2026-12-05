const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const dbPath = path.join(__dirname, 'notes.db');
const db = new DatabaseSync(dbPath);

// Создаём таблицу notes при старте, если её ещё нет
db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        body TEXT NOT NULL DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]'
    )
`);

// Преобразуем строку из БД: парсим поле tags из JSON-строки обратно в массив
function formatNote(row) {
    if (!row) return null;

    let parsedTags = [];
    try {
        const raw = JSON.parse(row.tags);
        parsedTags = Array.isArray(raw) ? raw : [];
    } catch {
        parsedTags = [];
    }

    return {
        id: Number(row.id),
        title: row.title,
        body: row.body,
        tags: parsedTags
    };
}

// READ: получить все заметки или отфильтровать по тегу (?tag=js)
function getAllNotes(tag) {
    if (tag && tag.trim() !== '') {
        const normalizedTag = tag.trim().toLowerCase();
        // Используем json_each для точного поиска тега внутри JSON-массива
        // и параметризованный запрос (?) для защиты от SQL-инъекций
        const stmt = db.prepare(`
            SELECT DISTINCT notes.id, notes.title, notes.body, notes.tags
            FROM notes, json_each(notes.tags)
            WHERE LOWER(json_each.value) = ?
            ORDER BY notes.id DESC
        `);
        return stmt.all(normalizedTag).map(formatNote);
    }

    const stmt = db.prepare(`
        SELECT id, title, body, tags
        FROM notes
        ORDER BY id DESC
    `);
    return stmt.all().map(formatNote);
}

// READ (одна запись): получить заметку по id
function getNoteById(id) {
    const stmt = db.prepare(`
        SELECT id, title, body, tags
        FROM notes
        WHERE id = ?
    `);
    return formatNote(stmt.get(id));
}

// CREATE: создать новую заметку
function createNote({ title, body, tags }) {
    const stmt = db.prepare(`
        INSERT INTO notes (title, body, tags)
        VALUES (?, ?, ?)
    `);
    const result = stmt.run(title, body, JSON.stringify(tags));
    return getNoteById(Number(result.lastInsertRowid));
}

// UPDATE: обновить существующую заметку по id
function updateNote(id, { title, body, tags }) {
    const stmt = db.prepare(`
        UPDATE notes
        SET title = ?, body = ?, tags = ?
        WHERE id = ?
    `);
    const result = stmt.run(title, body, JSON.stringify(tags), id);
    if (result.changes === 0) {
        return null;
    }
    return getNoteById(id);
}

// DELETE: удалить заметку по id
function deleteNote(id) {
    const stmt = db.prepare('DELETE FROM notes WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
}

module.exports = {
    getAllNotes,
    getNoteById,
    createNote,
    updateNote,
    deleteNote
};