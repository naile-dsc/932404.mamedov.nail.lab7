const express = require('express');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = 3000;

// Парсинг JSON в теле POST/PUT-запросов и раздача статики из public/
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Перехват синтаксически битого JSON в теле запроса -> 400
app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({ error: 'Некорректный JSON в теле запроса' });
    }
    next(err);
});

// Проверка числового ID из URL (/api/notes/:id)
function parseId(rawId) {
    if (!/^\d+$/.test(String(rawId))) {
        return null;
    }
    const id = Number(rawId);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// Валидация title, body и парсинг/валидация массива tags
function validateNotePayload(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return { error: 'Тело запроса должно быть JSON-объектом' };
    }

    // 1. Проверка title (пустой title -> 400)
    if (typeof payload.title !== 'string' || payload.title.trim() === '') {
        return { error: 'Поле title обязательно и не может быть пустым' };
    }
    const title = payload.title.trim();

    // 2. Проверка body (необязательное текстовое поле)
    const rawBody = payload.body === undefined ? '' : payload.body;
    if (typeof rawBody !== 'string') {
        return { error: 'Поле body должно быть строкой' };
    }
    const body = rawBody.trim();

    // 3. Парсинг и валидация tags (массив строк или JSON-строка с массивом)
    let rawTags = payload.tags;
    if (rawTags === undefined || rawTags === null) {
        rawTags = [];
    } else if (typeof rawTags === 'string') {
        try {
            rawTags = JSON.parse(rawTags);
        } catch {
            return { error: 'Поле tags содержит некорректную JSON-строку' };
        }
    }

    if (!Array.isArray(rawTags)) {
        return { error: 'Поле tags должно быть массивом тегов (например, ["js", "sql"])' };
    }

    const cleanedTags = [];
    for (const item of rawTags) {
        if (typeof item !== 'string') {
            return { error: 'Каждый тег в массиве tags должен быть строкой' };
        }
        const normalized = item.trim().toLowerCase();
        if (normalized !== '' && !cleanedTags.includes(normalized)) {
            cleanedTags.push(normalized);
        }
    }

    return {
        data: {
            title,
            body,
            tags: cleanedTags
        }
    };
}

// --- REST API МАРШРУТЫ (/api/notes) ---

// GET /api/notes и GET /api/notes?tag=js
app.get('/api/notes', (req, res) => {
    try {
        const tag = typeof req.query.tag === 'string' ? req.query.tag : '';
        const notes = db.getAllNotes(tag);
        res.json(notes);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка при чтении заметок из БД' });
    }
});

// GET /api/notes/:id
app.get('/api/notes/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (!id) {
        return res.status(400).json({ error: 'Некорректный ID заметки' });
    }

    try {
        const note = db.getNoteById(id);
        if (!note) {
            return res.status(404).json({ error: 'Заметка не найдена' });
        }
        res.json(note);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка при получении заметки' });
    }
});

// POST /api/notes
app.post('/api/notes', (req, res) => {
    const { data, error } = validateNotePayload(req.body);
    if (error) {
        return res.status(400).json({ error });
    }

    try {
        const created = db.createNote(data);
        res.status(201).json(created);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка при создании заметки' });
    }
});

// PUT /api/notes/:id
app.put('/api/notes/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (!id) {
        return res.status(400).json({ error: 'Некорректный ID заметки' });
    }

    const { data, error } = validateNotePayload(req.body);
    if (error) {
        return res.status(400).json({ error });
    }

    try {
        const updated = db.updateNote(id, data);
        if (!updated) {
            return res.status(404).json({ error: 'Заметка не найдена' });
        }
        res.json(updated);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка при обновлении заметки' });
    }
});

// DELETE /api/notes/:id
app.delete('/api/notes/:id', (req, res) => {
    const id = parseId(req.params.id);
    if (!id) {
        return res.status(400).json({ error: 'Некорректный ID заметки' });
    }

    try {
        const deleted = db.deleteNote(id);
        if (!deleted) {
            return res.status(404).json({ error: 'Заметка не найдена' });
        }
        res.json({ deleted: true, id });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Ошибка при удалении заметки' });
    }
});

app.listen(PORT, () => {
    console.log(`Сервер ЛР №7 (Заметки с тегами) запущен: http://localhost:${PORT}`);
});