/* ========== 深色记事本 - 核心逻辑 ========== */
(function () {
    'use strict';

    /* ---- 常量与状态 ---- */
    const STORAGE_KEY = 'darkNotes';
    let notes = loadNotes();
    let editingId = null;      // 当前正在编辑的笔记 id
    let pendingDeleteId = null; // 待确认删除的笔记 id
    let toastTimer = null;

    /* ---- DOM 引用 ---- */
    const notesList = document.getElementById('notesList');
    const emptyState = document.getElementById('emptyState');
    const addNoteBtn = document.getElementById('addNoteBtn');
    const searchInput = document.getElementById('searchInput');

    const editorMask = document.getElementById('editorMask');
    const editorPanel = document.getElementById('editorPanel');
    const noteTitle = document.getElementById('noteTitle');
    const noteContent = document.getElementById('noteContent');
    const saveNoteBtn = document.getElementById('saveNoteBtn');
    const deleteNoteBtn = document.getElementById('deleteNoteBtn');
    const closeEditorBtn = document.getElementById('closeEditorBtn');
    const saveHint = document.getElementById('saveHint');

    const confirmMask = document.getElementById('confirmMask');
    const cancelDeleteBtn = document.getElementById('cancelDeleteBtn');
    const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');

    const toast = document.getElementById('toast');

    /* ---- 数据持久化 ---- */
    function loadNotes() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const data = raw ? JSON.parse(raw) : [];
            return Array.isArray(data) ? data : [];
        } catch (e) {
            return [];
        }
    }

    function saveNotes() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    }

    function createNote() {
        return {
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            title: '',
            content: '',
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
    }

    /* ---- 渲染列表 ---- */
    function render() {
        const keyword = searchInput.value.trim().toLowerCase();
        const filtered = keyword
            ? notes.filter(n =>
                (n.title || '').toLowerCase().includes(keyword) ||
                (n.content || '').toLowerCase().includes(keyword)
            )
            : notes;

        // 按更新时间倒序
        const sorted = [...filtered].sort((a, b) => b.updatedAt - a.updatedAt);

        notesList.innerHTML = '';
        if (sorted.length === 0) {
            notesList.classList.add('hidden');
            emptyState.classList.remove('hidden');
            if (keyword) {
                emptyState.querySelector('.empty-icon').textContent = '🔍';
                emptyState.querySelector('p').textContent = '没有找到相关笔记';
                emptyState.querySelector('.empty-tip').textContent = '换个关键词试试';
            } else {
                emptyState.querySelector('.empty-icon').textContent = '📝';
                emptyState.querySelector('p').textContent = '还没有笔记';
                emptyState.querySelector('.empty-tip').textContent = '点击右上角 ＋ 新建笔记';
            }
            return;
        }

        notesList.classList.remove('hidden');
        emptyState.classList.add('hidden');

        const fragment = document.createDocumentFragment();
        sorted.forEach(note => {
            const li = document.createElement('li');
            li.className = 'note-item';
            li.dataset.id = note.id;

            const title = document.createElement('div');
            title.className = 'note-title';
            title.textContent = note.title.trim() || '无标题笔记';

            const preview = document.createElement('div');
            preview.className = 'note-preview';
            preview.textContent = note.content.trim() || '（空白笔记）';

            const meta = document.createElement('div');
            meta.className = 'note-meta';

            const time = document.createElement('span');
            time.textContent = formatTime(note.updatedAt);

            const delBtn = document.createElement('button');
            delBtn.className = 'note-del';
            delBtn.textContent = '🗑';
            delBtn.setAttribute('aria-label', '删除笔记');
            delBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                askDelete(note.id);
            });

            meta.appendChild(time);
            meta.appendChild(delBtn);
            li.appendChild(title);
            li.appendChild(preview);
            li.appendChild(meta);

            // 点击笔记进入编辑
            li.addEventListener('click', () => openEditor(note.id));

            fragment.appendChild(li);
        });
        notesList.appendChild(fragment);
    }

    function formatTime(ts) {
        const d = new Date(ts);
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    /* ---- 编辑器 ---- */
    function openEditor(id) {
        const note = notes.find(n => n.id === id);
        if (!note) return;
        editingId = id;
        noteTitle.value = note.title || '';
        noteContent.value = note.content || '';
        deleteNoteBtn.classList.remove('hidden');
        saveHint.textContent = '';
        editorMask.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        // 延迟聚焦，等动画完成
        setTimeout(() => noteTitle.focus(), 150);
    }

    function openNewEditor() {
        const note = createNote();
        notes.push(note);
        saveNotes();
        editingId = note.id;
        noteTitle.value = '';
        noteContent.value = '';
        deleteNoteBtn.classList.add('hidden');
        saveHint.textContent = '';
        editorMask.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
        setTimeout(() => noteTitle.focus(), 150);
    }

    function closeEditor() {
        editorMask.classList.add('hidden');
        document.body.style.overflow = '';
        editingId = null;
    }

    function saveCurrent() {
        if (!editingId) return;
        const note = notes.find(n => n.id === editingId);
        if (!note) return;

        note.title = noteTitle.value.trim();
        note.content = noteContent.value;
        note.updatedAt = Date.now();

        // 空笔记直接删除
        if (!note.title && !note.content.trim()) {
            removeNoteById(note.id, false);
            showToast('已删除空笔记');
            return;
        }

        saveNotes();
        render();
        showToast('已保存');
    }

    /* ---- 删除 ---- */
    function removeNoteById(id, withConfirm) {
        if (withConfirm) {
            askDelete(id);
            return;
        }
        notes = notes.filter(n => n.id !== id);
        saveNotes();
        render();
    }

    function askDelete(id) {
        pendingDeleteId = id;
        confirmMask.classList.remove('hidden');
    }

    /* ---- 轻提示 ---- */
    function showToast(msg) {
        toast.textContent = msg;
        toast.classList.remove('hidden');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.add('hidden'), 1800);
    }

    /* ---- 事件绑定 ---- */
    addNoteBtn.addEventListener('click', openNewEditor);

    saveNoteBtn.addEventListener('click', () => {
        saveCurrent();
        closeEditor();
    });

    closeEditorBtn.addEventListener('click', closeEditor);

    // 点击遮罩关闭
    editorMask.addEventListener('click', (e) => {
        if (e.target === editorMask) closeEditor();
    });

    // 搜索实时过滤
    searchInput.addEventListener('input', render);

    // 删除确认
    confirmDeleteBtn.addEventListener('click', () => {
        if (pendingDeleteId) {
            notes = notes.filter(n => n.id !== pendingDeleteId);
            saveNotes();
            render();
            // 若删的是正在编辑的笔记，同步关闭编辑面板
            if (editingId === pendingDeleteId) closeEditor();
            showToast('已删除');
        }
        confirmMask.classList.add('hidden');
        pendingDeleteId = null;
    });

    cancelDeleteBtn.addEventListener('click', () => {
        confirmMask.classList.add('hidden');
        pendingDeleteId = null;
    });

    confirmMask.addEventListener('click', (e) => {
        if (e.target === confirmMask) {
            confirmMask.classList.add('hidden');
            pendingDeleteId = null;
        }
    });

    // 防止 iOS 上橡皮筋滚动影响布局
    document.addEventListener('touchmove', (e) => {
        if (editorMask.classList.contains('hidden') === false) {
            e.preventDefault();
        }
    }, { passive: false });

    // 首次渲染
    render();
})();
