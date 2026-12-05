document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('note-form');
    const formTitle = document.getElementById('form-title');
    const editBadge = document.getElementById('edit-badge');
    const titleInput = document.getElementById('note-title');
    const bodyInput = document.getElementById('note-body');
    const tagsInput = document.getElementById('note-tags');
    const tagsPreview = document.getElementById('tags-preview');
    const submitBtn = document.getElementById('submit-btn');
    const cancelEditBtn = document.getElementById('cancel-edit-btn');

    const testEmptyTitleBtn = document.getElementById('test-empty-title-btn');
    const testBadTagsBtn = document.getElementById('test-bad-tags-btn');
    const statusAlert = document.getElementById('status-alert');

    const filterForm = document.getElementById('filter-form');
    const filterTagInput = document.getElementById('filter-tag-input');
    const resetFilterBtn = document.getElementById('reset-filter-btn');
    const activeFilterInfo = document.getElementById('active-filter-info');
    const notesList = document.getElementById('notes-list');
    const notesCount = document.getElementById('notes-count');

    const apiMethodUrl = document.getElementById('api-method-url');
    const apiStatusBadge = document.getElementById('api-status-badge');
    const apiJsonPreview = document.getElementById('api-json-preview');
    const themeToggle = document.getElementById('theme-toggle');

    let editingId = null;
    let currentFilterTag = '';

    // Светлая / тёмная тема
    if (localStorage.getItem('lab7-theme') === 'dark') {
        document.body.classList.add('dark-theme');
        themeToggle.textContent = 'Светлая тема';
    }

    themeToggle.addEventListener('click', () => {
        const isDark = document.body.classList.toggle('dark-theme');
        themeToggle.textContent = isDark ? 'Светлая тема' : 'Тёмная тема';
        localStorage.setItem('lab7-theme', isDark ? 'dark' : 'light');
    });

    // Преобразование строки тегов через запятую в массив
    function parseTagsInput(raw) {
        return raw
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter((t, idx, arr) => t !== '' && arr.indexOf(t) === idx);
    }

    function updateTagsPreview() {
        tagsPreview.textContent = JSON.stringify(parseTagsInput(tagsInput.value));
    }

    tagsInput.addEventListener('input', updateTagsPreview);

    function showAlert(message, isError = false) {
        statusAlert.textContent = message;
        statusAlert.className = `alert ${isError ? 'err' : 'ok'}`;
    }

    function updateApiLog(method, url, status, data) {
        apiMethodUrl.textContent = `${method} ${url}`;
        apiStatusBadge.textContent = String(status);
        apiStatusBadge.className = `badge ${status >= 200 && status < 300 ? 'badge-ok' : 'badge-err'}`;
        apiJsonPreview.textContent = JSON.stringify(data, null, 2);
    }

    function resetForm() {
        editingId = null;
        form.reset();
        updateTagsPreview();
        formTitle.textContent = 'Новая заметка';
        submitBtn.textContent = 'Создать заметку (POST)';
        editBadge.classList.add('badge-hidden');
        cancelEditBtn.classList.add('hidden');
    }

    function startEdit(note) {
        editingId = note.id;
        titleInput.value = note.title;
        bodyInput.value = note.body;
        tagsInput.value = note.tags.join(', ');
        updateTagsPreview();
        formTitle.textContent = `Редактирование #${note.id}`;
        submitBtn.textContent = 'Сохранить изменения (PUT)';
        editBadge.classList.remove('badge-hidden');
        cancelEditBtn.classList.remove('hidden');
        titleInput.focus();
    }

    cancelEditBtn.addEventListener('click', resetForm);

    // Безопасная отрисовка списка заметок (только textContent — защита от XSS)
    function renderNotes(notes) {
        notesList.replaceChildren();
        notesCount.textContent = `${notes.length} шт.`;

        if (notes.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'empty-state';
            empty.textContent = currentFilterTag
                ? `Заметок с тегом «${currentFilterTag}» не найдено.`
                : 'Заметок пока нет. Создайте первую в форме слева!';
            notesList.appendChild(empty);
            return;
        }

        notes.forEach((note) => {
            const card = document.createElement('article');
            card.className = 'note-item';

            const header = document.createElement('div');
            header.className = 'note-header';

            const titleEl = document.createElement('h3');
            titleEl.className = 'note-title';
            titleEl.textContent = note.title;

            const idEl = document.createElement('span');
            idEl.className = 'note-id';
            idEl.textContent = `#${note.id}`;

            header.append(titleEl, idEl);
            card.appendChild(header);

            if (note.body) {
                const bodyEl = document.createElement('p');
                bodyEl.className = 'note-body';
                bodyEl.textContent = note.body;
                card.appendChild(bodyEl);
            }

            const footer = document.createElement('div');
            footer.className = 'note-footer';

            const tagsWrap = document.createElement('div');
            tagsWrap.className = 'note-tags';

            if (note.tags.length === 0) {
                const noTag = document.createElement('span');
                noTag.className = 'hint';
                noTag.textContent = 'Без тегов';
                tagsWrap.appendChild(noTag);
            } else {
                note.tags.forEach((tag) => {
                    const tagBtn = document.createElement('button');
                    tagBtn.type = 'button';
                    tagBtn.className = 'tag-chip';
                    tagBtn.textContent = `#${tag}`;
                    tagBtn.title = `Найти все заметки с тегом ${tag}`;
                    tagBtn.addEventListener('click', () => {
                        filterTagInput.value = tag;
                        loadNotes(tag);
                    });
                    tagsWrap.appendChild(tagBtn);
                });
            }

            const actions = document.createElement('div');
            actions.className = 'note-actions';

            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = 'btn-mini';
            editBtn.textContent = 'Изменить';
            editBtn.addEventListener('click', () => startEdit(note));

            const deleteBtn = document.createElement('button');
            deleteBtn.type = 'button';
            deleteBtn.className = 'btn-mini btn-mini-delete';
            deleteBtn.textContent = 'Удалить';
            deleteBtn.addEventListener('click', () => deleteNote(note.id));

            actions.append(editBtn, deleteBtn);
            footer.append(tagsWrap, actions);
            card.appendChild(footer);

            notesList.appendChild(card);
        });
    }

    // GET /api/notes или GET /api/notes?tag=...
    async function loadNotes(tag = '', updateLog = true) {
        currentFilterTag = tag.trim();
        const url = currentFilterTag
            ? `/api/notes?tag=${encodeURIComponent(currentFilterTag)}`
            : '/api/notes';

        if (currentFilterTag) {
            activeFilterInfo.textContent = `Активный фильтр: ?tag=${currentFilterTag}`;
            activeFilterInfo.classList.remove('hidden');
        } else {
            activeFilterInfo.classList.add('hidden');
        }

        try {
            const response = await fetch(url);
            const data = await response.json();
            if (updateLog) {
                updateApiLog('GET', url, response.status, data);
            }
            if (response.ok) {
                renderNotes(data);
            }
        } catch {
            showAlert('Не удалось подключиться к серверу', true);
        }
    }

    // POST /api/notes или PUT /api/notes/:id
    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        const payload = {
            title: titleInput.value,
            body: bodyInput.value,
            tags: parseTagsInput(tagsInput.value)
        };

        const isEdit = editingId !== null;
        const method = isEdit ? 'PUT' : 'POST';
        const url = isEdit ? `/api/notes/${editingId}` : '/api/notes';

        try {
            const response = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await response.json();
            updateApiLog(method, url, response.status, data);

            if (!response.ok) {
                showAlert(`Ошибка ${response.status}: ${data.error}`, true);
                return;
            }

            showAlert(isEdit ? `Заметка #${data.id} обновлена` : `Заметка #${data.id} создана`);
            resetForm();
            // Обновляем список, не перезатирая лог только что выполненного POST/PUT
            await loadNotes(currentFilterTag, false);
        } catch {
            showAlert('Ошибка сети при отправке запроса', true);
        }
    });

    // DELETE /api/notes/:id
    async function deleteNote(id) {
        const url = `/api/notes/${id}`;
        try {
            const response = await fetch(url, { method: 'DELETE' });
            const data = await response.json();
            updateApiLog('DELETE', url, response.status, data);

            if (!response.ok) {
                showAlert(`Ошибка ${response.status}: ${data.error}`, true);
                return;
            }

            if (editingId === id) {
                resetForm();
            }
            showAlert(`Заметка #${id} удалена`);
            await loadNotes(currentFilterTag, false);
        } catch {
            showAlert('Ошибка сети при удалении заметки', true);
        }
    }

    // Фильтрация по тегу
    filterForm.addEventListener('submit', (event) => {
        event.preventDefault();
        loadNotes(filterTagInput.value);
    });

    resetFilterBtn.addEventListener('click', () => {
        filterTagInput.value = '';
        loadNotes('');
    });

    // Кнопки быстрой проверки ошибок 400
    testEmptyTitleBtn.addEventListener('click', async () => {
        const response = await fetch('/api/notes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: '   ', body: 'Тест пустого заголовка', tags: ['test'] })
        });
        const data = await response.json();
        updateApiLog('POST', '/api/notes', response.status, data);
        showAlert(`Ошибка ${response.status}: ${data.error}`, true);
    });

    testBadTagsBtn.addEventListener('click', async () => {
        const response = await fetch('/api/notes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'Тест тегов', body: 'Передаём не массив', tags: 'не-json' })
        });
        const data = await response.json();
        updateApiLog('POST', '/api/notes', response.status, data);
        showAlert(`Ошибка ${response.status}: ${data.error}`, true);
    });

    // Первичная загрузка списка из SQLite
    loadNotes('');
});