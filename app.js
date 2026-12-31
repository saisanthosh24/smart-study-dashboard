'use strict';

/* ---------- CONFIGURATION ---------- */
// Change only the proxy URL.
// Never put an API key in frontend JavaScript.
const AI_PROXY_URL = '/api/ai/chat';

/* ---------- DOM ELEMENTS ---------- */
const $ = (selector) => document.querySelector(selector);

const form = $('#task-form');
const nameInput = $('#task-name');
const dueInput = $('#due-date');
const priorityInput = $('#priority');
const submitBtn = $('#submit-btn');
const formHeading = $('#form-heading');
const cancelEditBtn = $('#cancel-edit');
const taskList = $('#task-list');
const emptyState = $('#empty-state');
const searchInput = $('#search-input');
const priorityFilter = $('#priority-filter');
const notesBox = $('#study-notes');
const notesStatus = $('#notes-status');

const TASKS_KEY = 'sst_tasks_v2';
const NOTES_KEY = 'sst_notes_v2';

/* ---------- INITIAL TASKS ---------- */
const seedTasks = () => [
    {
        id: crypto.randomUUID(),
        title: 'Read ES6+ concepts',
        due: '2026-12-30',
        priority: 'Medium',
        done: true
    },
    {
        id: crypto.randomUUID(),
        title: 'Build CRUD for tasks',
        due: '2026-12-31',
        priority: 'High',
        done: false
    },
    {
        id: crypto.randomUUID(),
        title: 'Integrate AI (summary/quiz/plan)',
        due: '2026-12-31',
        priority: 'Medium',
        done: false
    },
    {
        id: crypto.randomUUID(),
        title: 'Deploy to GitHub Pages',
        due: '2026-12-31',
        priority: 'Low',
        done: true
    }
];

/* ---------- LOCAL STORAGE ---------- */
function loadTasks() {
    try {
        const raw = localStorage.getItem(TASKS_KEY);

        if (!raw) {
            return seedTasks();
        }

        const parsed = JSON.parse(raw);

        return Array.isArray(parsed) ? parsed : [];

    } catch (error) {
        console.error('Error loading tasks:', error);
        return [];
    }
}

function saveTasks() {
    try {
        localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
    } catch (error) {
        console.error('Unable to save tasks:', error);
        alert('Could not save tasks. Check browser storage settings.');
    }
}

let tasks = loadTasks();
let editingId = null;
let statusFilter = 'all';
let aiMode = 'summary';

/* ---------- FILTERING ---------- */
function visibleTasks() {
    const q = searchInput.value.trim().toLowerCase();

    return tasks.filter((task) => {

        const okStatus =
            statusFilter === 'all' ||
            (statusFilter === 'completed'
                ? task.done
                : !task.done);

        const okPriority =
            priorityFilter.value === 'all' ||
            task.priority === priorityFilter.value;

        const okSearch =
            !q || task.title.toLowerCase().includes(q);

        return okStatus && okPriority && okSearch;
    });
}

/* ---------- RENDER TASKS ---------- */
const priorityBadge = {
    High: 'b-high',
    Medium: 'b-med',
    Low: 'b-low'
};

function renderTasks() {
    const list = visibleTasks();

    taskList.innerHTML = '';

    list.forEach((task) => {

        const li = document.createElement('li');

        li.className = 'task' + (task.done ? ' done' : '');

        // Checkbox
        const checkbox = document.createElement('input');

        checkbox.type = 'checkbox';
        checkbox.checked = task.done;

        checkbox.setAttribute(
            'aria-label',
            `Mark "${task.title}" ${
                task.done ? 'pending' : 'completed'
            }`
        );

        checkbox.addEventListener('change', () => {
            toggleTask(task.id);
        });

        // Task information
        const body = document.createElement('div');
        body.className = 't';

        const title = document.createElement('b');
        title.textContent = task.title;

        const meta = document.createElement('small');

        meta.textContent = `📅 Due: ${task.due || '—'}`;

        body.append(title, meta);

        // Priority badge
        const badge = document.createElement('span');

        badge.className =
            'badge ' +
            (task.done
                ? 'b-done'
                : priorityBadge[task.priority] || 'b-med');

        badge.textContent = task.done
            ? 'Completed'
            : task.priority;

        // Edit button
        const editBtn = document.createElement('button');

        editBtn.type = 'button';
        editBtn.className = 'icon-btn';
        editBtn.textContent = '✏️';
        editBtn.setAttribute('aria-label', `Edit ${task.title}`);

        editBtn.addEventListener('click', () => {
            startEdit(task.id);
        });

        // Delete button
        const delBtn = document.createElement('button');

        delBtn.type = 'button';
        delBtn.className = 'icon-btn';
        delBtn.textContent = '🗑️';
        delBtn.setAttribute('aria-label', `Delete ${task.title}`);

        delBtn.addEventListener('click', () => {
            deleteTask(task.id);
        });

        li.append(
            checkbox,
            body,
            badge,
            editBtn,
            delBtn
        );

        taskList.appendChild(li);
    });

    emptyState.hidden = list.length !== 0;

    renderProgress();
}

/* ---------- PROGRESS DASHBOARD ---------- */
function renderProgress() {

    const total = tasks.length;

    const done = tasks.filter((task) => task.done).length;

    const pct = total
        ? Math.round((done / total) * 100)
        : 0;

    $('#task-count').textContent = total;

    $('#count-all').textContent = total;
    $('#count-pending').textContent = total - done;
    $('#count-completed').textContent = done;

    $('#legend-completed').textContent = done;
    $('#legend-pending').textContent = total - done;
    $('#legend-total').textContent = total;

    $('#progress-percent').textContent = `${pct}%`;

    $('#progress-text').textContent =
        `${done} of ${total} tasks completed`;

    $('#progress-donut').style.background =
        `conic-gradient(
            #16a34a 0% ${pct}%,
            #dbeafe ${pct}% 100%
        )`;

    const pending = tasks.filter((task) => !task.done);

    const byPriority = (priority) =>
        pending.filter(
            (task) => task.priority === priority
        ).length;

    const max = Math.max(
        1,
        byPriority('High'),
        byPriority('Medium'),
        byPriority('Low')
    );

    ['High', 'Medium', 'Low'].forEach((priority) => {

        const n = byPriority(priority);

        $(`#num-${priority.toLowerCase()}`).textContent = n;

        $(`#bar-${priority.toLowerCase()}`).style.width =
            `${(n / max) * 100}%`;
    });
}

/* ---------- CREATE AND UPDATE TASKS ---------- */
form.addEventListener('submit', (event) => {

    event.preventDefault();

    const title = nameInput.value.trim();
    const due = dueInput.value;

    if (!title || !due) {
        alert('Please enter task name and due date.');
        return;
    }

    const existingTask = tasks.find(
        (task) => task.id === editingId
    );

    const task = {
        id: editingId ?? crypto.randomUUID(),
        title,
        due,
        priority: priorityInput.value,
        done: existingTask?.done ?? false
    };

    if (editingId) {

        // UPDATE
        tasks = tasks.map((t) =>
            t.id === editingId ? task : t
        );

    } else {

        // CREATE
        tasks = [task, ...tasks];
    }

    saveTasks();

    resetForm();

    renderTasks();
});

/* ---------- TOGGLE TASK ---------- */
function toggleTask(id) {

    tasks = tasks.map((task) =>
        task.id === id
            ? { ...task, done: !task.done }
            : task
    );

    saveTasks();

    renderTasks();
}

/* ---------- DELETE TASK ---------- */
function deleteTask(id) {

    const task = tasks.find((t) => t.id === id);

    if (task && confirm(`Delete "${task.title}"?`)) {

        // DELETE
        tasks = tasks.filter((t) => t.id !== id);

        saveTasks();

        renderTasks();

        if (editingId === id) {
            resetForm();
        }
    }
}

/* ---------- EDIT TASK ---------- */
function startEdit(id) {

    const task = tasks.find((t) => t.id === id);

    if (!task) return;

    editingId = id;

    nameInput.value = task.title;
    dueInput.value = task.due;
    priorityInput.value = task.priority;

    formHeading.textContent = 'Edit Task';

    submitBtn.textContent = 'Save Changes';

    cancelEditBtn.hidden = false;

    nameInput.focus();
}

/* ---------- RESET FORM ---------- */
function resetForm() {

    editingId = null;

    form.reset();

    priorityInput.value = 'Medium';

    formHeading.textContent = 'Add New Task';

    submitBtn.textContent = 'Add Task';

    cancelEditBtn.hidden = true;
}

cancelEditBtn.addEventListener('click', resetForm);

/* ---------- STATUS FILTERS ---------- */
document
    .querySelectorAll('.tabs .tab[data-filter]')
    .forEach((btn) => {

        btn.addEventListener('click', () => {

            document
                .querySelectorAll('.tabs .tab[data-filter]')
                .forEach((b) => {
                    b.classList.remove('active');
                });

            btn.classList.add('active');

            statusFilter = btn.dataset.filter;

            renderTasks();
        });
    });

/* ---------- SEARCH AND PRIORITY FILTER ---------- */
priorityFilter.addEventListener('change', renderTasks);

searchInput.addEventListener('input', renderTasks);

/* ---------- STUDY NOTES ---------- */
function loadNotes() {

    try {
        notesBox.value =
            localStorage.getItem(NOTES_KEY) || '';

    } catch (error) {
        console.error('Unable to load notes:', error);
    }
}

$('#save-notes').addEventListener('click', () => {

    try {

        localStorage.setItem(NOTES_KEY, notesBox.value);

        notesStatus.textContent =
            '✅ Notes saved (localStorage)';

    } catch (error) {

        notesStatus.textContent =
            'Unable to save notes. Check browser storage settings.';

        console.error(error);
    }
});

$('#clear-notes').addEventListener('click', () => {

    notesBox.value = '';

    localStorage.removeItem(NOTES_KEY);

    notesStatus.textContent =
        'Notes cleared. Type and Save Notes to store them again.';
});

/* ---------- AI ASSISTANT ---------- */
const modePrompts = {

    summary: (notes, ask) =>
        ask || `Create a short summary of my notes:\n${notes}`,

    quiz: (notes, ask) =>
        ask || `Create 3 quiz questions from my notes:\n${notes}`,

    'study-plan': (notes, ask) =>
        ask || `Create a simple study plan from my notes:\n${notes}`
};

const modeTitles = {
    summary: '✨ Summary',
    quiz: '❓ Quiz',
    'study-plan': '🗓 Study Plan'
};

/* ---------- AI MODE TABS ---------- */
document
    .querySelectorAll('.ai-tabs .tab')
    .forEach((btn) => {

        btn.addEventListener('click', () => {

            document
                .querySelectorAll('.ai-tabs .tab')
                .forEach((b) => {
                    b.classList.remove('active');
                });

            btn.classList.add('active');

            aiMode = btn.dataset.mode;

            $('#ai-output-title').textContent =
                modeTitles[aiMode] || 'AI Assistant';
        });
    });

/* ---------- DEMO FALLBACK ---------- */
function demoFallback(notes) {

    const clean = notes.replace(/\s+/g, ' ').trim();

    if (!clean) {
        return 'Add some study notes first, then press Generate again.';
    }

    const sentences = clean
        .split(/(?<=[.!?])\s+/)
        .filter(Boolean);

    if (aiMode === 'quiz') {

        const first = sentences[0];

        return `Demo fallback (no proxy configured): Turn your first note into a question — "What does this describe: ${first.slice(0, 120)}${first.length > 120 ? '…' : ''}"`;
    }

    if (aiMode === 'study-plan') {

        return `Demo fallback (no proxy configured):

1. Read your notes once.
2. Say the key ideas aloud.
3. Write one practice question.
4. Revisit tomorrow.`;
    }

    return `Demo fallback (no proxy configured): ${sentences.slice(0, 3).join(' ')}`;
}

/* ---------- AI GENERATE BUTTON ---------- */
const aiOutput = $('#ai-output');
const aiStatus = $('#ai-status');
const generateBtn = $('#ai-generate');

generateBtn.addEventListener('click', async () => {

    const notes = notesBox.value.trim();

    const ask = $('#ai-input').value.trim();

    const prompt = modePrompts[aiMode](notes, ask);

    if (!notes && !ask) {

        aiOutput.textContent =
            'Please enter study notes or a question first.';

        return;
    }

    generateBtn.disabled = true;

    aiStatus.textContent =
        '⏳ Generating via secure AI proxy…';

    aiOutput.textContent = 'Please wait…';

    try {

        const res = await fetch(AI_PROXY_URL, {

            method: 'POST',

            headers: {
                'Content-Type': 'application/json'
            },

            body: JSON.stringify({
                mode: aiMode,
                prompt,
                notes
            })
        });

        if (!res.ok) {
            throw new Error(`Proxy returned ${res.status}`);
        }

        const data = await res.json();

        aiOutput.textContent =
            data.reply ||
            data.output ||
            'The proxy responded, but with no text.';

        aiStatus.textContent =
            '✅ Generated via secure AI proxy';

    } catch (error) {

        // Clearly labelled fallback.
        aiOutput.textContent = demoFallback(notes);

        aiStatus.textContent =
            'Demo fallback — proxy not reachable from this page';

        console.warn(
            'AI proxy unavailable:',
            error.message
        );

    } finally {

        generateBtn.disabled = false;
    }
});

/* ---------- INITIALIZATION ---------- */
loadNotes();

renderTasks();