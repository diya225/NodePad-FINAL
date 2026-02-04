// ============================================
// GLOBAL STATE MANAGEMENT
// ============================================

const AppState = {
    notes: [],
    currentNote: null,
    selectedLineId: null,
    connectionStatus: 'disconnected',
    backendProcess: null,
    isBackendReady: false,
    searchQuery: '',
    focusMode: false,
    // Local undo/redo stacks
    undoStack: [],
    redoStack: [],
    maxUndoSteps: 50
};

// ============================================
// BACKEND CONNECTION (HTTP-based approach for cross-platform)
// ============================================

class BackendManager {
    constructor() {
        this.baseUrl = 'http://localhost:8080'; // Backend will run on port 8080
        this.isConnected = false;
    }

    async checkConnection() {
        try {
            const response = await fetch(`${this.baseUrl}/health`, {
                method: 'GET',
                mode: 'cors'
            });
            
            if (response.ok) {
                this.isConnected = true;
                updateConnectionStatus('connected', 'Connected');
                return true;
            }
        } catch (error) {
            this.isConnected = false;
            updateConnectionStatus('disconnected', 'Backend Offline');
            return false;
        }
        return false;
    }

    async addLine(text) {
        try {
            const response = await fetch(`${this.baseUrl}/add`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text })
            });
            return await response.json();
        } catch (error) {
            console.error('Error adding line:', error);
            return null;
        }
    }

    async insertAfter(nodeId, text) {
        try {
            const response = await fetch(`${this.baseUrl}/insert`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nodeId, text })
            });
            return await response.json();
        } catch (error) {
            console.error('Error inserting line:', error);
            return null;
        }
    }

    async deleteLine(nodeId) {
        try {
            const response = await fetch(`${this.baseUrl}/delete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nodeId })
            });
            return await response.json();
        } catch (error) {
            console.error('Error deleting line:', error);
            return null;
        }
    }

    async undo() {
        try {
            const response = await fetch(`${this.baseUrl}/undo`, {
                method: 'POST'
            });
            return await response.json();
        } catch (error) {
            console.error('Error undoing:', error);
            return null;
        }
    }

    async redo() {
        try {
            const response = await fetch(`${this.baseUrl}/redo`, {
                method: 'POST'
            });
            return await response.json();
        } catch (error) {
            console.error('Error redoing:', error);
            return null;
        }
    }

    async getDocument() {
        try {
            const response = await fetch(`${this.baseUrl}/document`, {
                method: 'GET'
            });
            return await response.json();
        } catch (error) {
            console.error('Error getting document:', error);
            return null;
        }
    }

    async search(query) {
        try {
            const response = await fetch(`${this.baseUrl}/search`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query })
            });
            return await response.json();
        } catch (error) {
            console.error('Error searching:', error);
            return null;
        }
    }

    async autocomplete(prefix) {
        try {
            const response = await fetch(`${this.baseUrl}/autocomplete`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ prefix })
            });
            return await response.json();
        } catch (error) {
            console.error('Error getting autocomplete:', error);
            return null;
        }
    }

    async saveNote(noteId, content) {
        try {
            const response = await fetch(`${this.baseUrl}/save`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ noteId, content })
            });
            return await response.json();
        } catch (error) {
            console.error('Error saving note:', error);
            return null;
        }
    }

    async loadNote(noteId) {
        try {
            const response = await fetch(`${this.baseUrl}/load`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ noteId })
            });
            return await response.json();
        } catch (error) {
            console.error('Error loading note:', error);
            return null;
        }
    }
}

const backend = new BackendManager();

// ============================================
// LOCAL STORAGE FOR NOTES (Frontend persistence)
// ============================================

class NoteManager {
    constructor() {
        this.loadNotes();
    }

    loadNotes() {
        const stored = localStorage.getItem('nodepad_notes');
        AppState.notes = stored ? JSON.parse(stored) : [];
    }

    saveNotes() {
        localStorage.setItem('nodepad_notes', JSON.stringify(AppState.notes));
    }

    createNote(title = 'Untitled Note') {
        const note = {
            id: this.generateId(),
            title: title,
            lines: [],
            created: new Date().toISOString(),
            updated: new Date().toISOString(),
            tags: {}
        };
        AppState.notes.unshift(note);
        this.saveNotes();
        return note;
    }

    updateNote(noteId, updates) {
        const note = AppState.notes.find(n => n.id === noteId);
        if (note) {
            Object.assign(note, updates);
            note.updated = new Date().toISOString();
            this.saveNotes();
        }
    }

    deleteNote(noteId) {
        AppState.notes = AppState.notes.filter(n => String(n.id) !== String(noteId));
        this.saveNotes();
    }


    generateId() {
        return 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    }
}

const noteManager = new NoteManager();

// ============================================
// UI RENDERING
// ============================================

function renderNotesList() {
    const notesList = document.getElementById('notesList');
    const notesCount = document.getElementById('notesCount');
    
    notesList.innerHTML = '';
    
    AppState.notes.forEach(note => {
        const noteItem = document.createElement('div');
        noteItem.className = 'note-item' + (AppState.currentNote?.id === note.id ? ' active' : '');
        noteItem.dataset.noteId = note.id;
        
        const lineCount = note.lines?.length || 0;
        const wordCount = note.lines?.reduce((sum, line) => sum + line.text.split(/\s+/).length, 0) || 0;
        
        noteItem.innerHTML = `
            <div class="note-item-title">${escapeHtml(note.title)}</div>
            <div class="note-item-meta">
                <span>${lineCount} lines • ${wordCount} words</span>
                <span>${formatDate(note.updated)}</span>
            </div>
        `;
        
        noteItem.addEventListener('click', () => loadNote(note.id));
        noteItem.addEventListener('contextmenu', (e) => showContextMenu(e, note.id));
        
        notesList.appendChild(noteItem);
    });
    
    notesCount.textContent = `${AppState.notes.length} note${AppState.notes.length !== 1 ? 's' : ''}`;
}

function renderDocument() {
    const documentContent = document.getElementById('documentContent');
    const lineCount = document.getElementById('lineCount');
    
    if (!AppState.currentNote || !AppState.currentNote.lines || AppState.currentNote.lines.length === 0) {
        documentContent.innerHTML = `
            <div class="empty-state">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                </svg>
                <p>Your document is empty</p>
                <span>Start by adding some text above</span>
            </div>
        `;
        lineCount.textContent = '0 lines';
        updateStatistics(); // Fix: Ensure stats are updated (reset to 0) when document is empty
        updateWordCloud(); // Fix: Clear word cloud too
        return;
    }
    
    documentContent.innerHTML = '';
    const lines = AppState.currentNote.lines;
    
    lines.forEach((line, index) => {
        const lineItem = document.createElement('div');
        lineItem.className = 'line-item' + (line.id === AppState.selectedLineId ? ' selected' : '');
        lineItem.dataset.lineId = line.id;
        
        const tag = AppState.currentNote.tags?.[line.id] || 'none';
        const tagEmoji = { none: '⚪', todo: '🔴', note: '🟡', idea: '🟢', important: '🔵' }[tag] || '⚪';
        
        lineItem.innerHTML = `
            <div class="line-number">${index + 1}</div>
            <div class="line-tag">${tagEmoji}</div>
            <div class="line-content">${escapeHtml(line.text)}</div>
            <div class="line-actions">
                <button class="line-action-btn" onclick="editLine('${line.id}')" title="Edit">✏️</button>
                <button class="line-action-btn" onclick="deleteLine('${line.id}')" title="Delete">🗑️</button>
            </div>
        `;
        
        lineItem.addEventListener('click', () => selectLine(line.id));
        
        documentContent.appendChild(lineItem);
    });
    
    lineCount.textContent = `${lines.length} line${lines.length !== 1 ? 's' : ''}`;
    
    updateStatistics();
    updateWordCloud();
}

function updateStatistics() {
    if (!AppState.currentNote || !AppState.currentNote.lines) return;
    
    const text = AppState.currentNote.lines.map(l => l.text).join(' ');
    const words = text.trim().split(/\s+/).filter(w => w.length > 0);
    const chars = text.length;
    const lines = AppState.currentNote.lines.length;
    const readTime = Math.ceil(words.length / 200); // 200 words per minute
    
    document.getElementById('statWords').textContent = words.length;
    document.getElementById('statChars').textContent = chars;
    document.getElementById('statLines').textContent = lines;
    document.getElementById('statReadTime').textContent = `${readTime} min`;
    
    updateCharFrequency(text);
}

function updateCharFrequency(text) {
    const freqBars = document.getElementById('freqBars');
    const charMap = {};
    
    for (let char of text.toLowerCase()) {
        if (char.match(/[a-z]/)) {
            charMap[char] = (charMap[char] || 0) + 1;
        }
    }
    
    const sorted = Object.entries(charMap).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const maxCount = sorted[0]?.[1] || 1;
    
    freqBars.innerHTML = sorted.map(([char, count]) => {
        const height = (count / maxCount) * 100;
        const colors = ['#00d4aa', '#7c3aed', '#3b82f6', '#22c55e', '#f59e0b', '#ec4899', '#06b6d4'];
        const color = colors[Math.floor(Math.random() * colors.length)];
        
        return `<div class="freq-bar" data-char="${char}" style="height: ${height}%; background: ${color};" title="${char}: ${count}"></div>`;
    }).join('');
}

function updateWordCloud() {
    const wordCloud = document.getElementById('wordCloud');
    
    if (!AppState.currentNote || !AppState.currentNote.lines || AppState.currentNote.lines.length === 0) {
        wordCloud.innerHTML = '<span class="cloud-empty">Add content to see word cloud</span>';
        return;
    }
    
    const text = AppState.currentNote.lines.map(l => l.text).join(' ');
    const words = text.toLowerCase().match(/\b[a-z]{3,}\b/g) || [];
    
    const wordMap = {};
    words.forEach(word => {
        if (!['the', 'and', 'for', 'are', 'but', 'not', 'you', 'with', 'this', 'that'].includes(word)) {
            wordMap[word] = (wordMap[word] || 0) + 1;
        }
    });
    
    const sorted = Object.entries(wordMap).sort((a, b) => b[1] - a[1]).slice(0, 30);
    const maxCount = sorted[0]?.[1] || 1;
    
    wordCloud.innerHTML = sorted.map(([word, count]) => {
        const size = Math.min(5, Math.ceil((count / maxCount) * 5));
        return `<span class="cloud-word size-${size}" title="${count} occurrences">${escapeHtml(word)}</span>`;
    }).join('');
}

function updateTimeline() {
    // Simple timeline visualization (can be enhanced with actual undo/redo history)
    const historyCount = document.getElementById('historyCount');
    historyCount.textContent = '0 actions'; // Will be updated when backend integration is complete
}

// ============================================
// NOTE OPERATIONS
// ============================================

function loadNote(noteId) {
    const note = AppState.notes.find(n => n.id === noteId);
    if (!note) return;
    
    AppState.currentNote = note;
    AppState.selectedLineId = null;
    
    document.getElementById('noNoteState').style.display = 'none';
    document.getElementById('editorContainer').style.display = 'block';
    document.getElementById('noteTitleInput').value = note.title;
    document.getElementById('noteUpdated').textContent = 'Last updated: ' + formatDate(note.updated);
    
    renderNotesList();
    renderDocument();
    
    showToast('Note loaded', 'success');
}

function createNewNote() {
    const note = noteManager.createNote();
    AppState.currentNote = note;
    
    renderNotesList();
    loadNote(note.id);
    
    document.getElementById('noteTitleInput').focus();
}

function updateNoteTitle(title) {
    if (!AppState.currentNote) return;
    
    noteManager.updateNote(AppState.currentNote.id, { title });
    AppState.currentNote.title = title;
    renderNotesList();
}

// ============================================
// LINE OPERATIONS
// ============================================

async function addLine() {
    const textInput = document.getElementById('textInput');
    const text = textInput.value.trim();
    
    if (!text) {
        showToast('Please enter some text', 'error');
        return;
    }
    
    if (!AppState.currentNote) {
        createNewNote();
    }
    
    // Save state for undo before making changes
    saveStateForUndo();
    
    // Try backend first, fallback to local
    if (backend.isConnected) {
        const result = await backend.addLine(text);
        if (result && result.success) {
            const line = {
                id: result.nodeId || generateLineId(),
                text: text
            };
            AppState.currentNote.lines.push(line);
        }
    } else {
        const line = {
            id: generateLineId(),
            text: text
        };
        AppState.currentNote.lines.push(line);
    }
    
    noteManager.updateNote(AppState.currentNote.id, { lines: AppState.currentNote.lines });
    
    textInput.value = '';
    renderDocument();
    updateLastAction('Added line');
    showToast('Line added', 'success');
}

async function insertAfterSelected() {
    if (!AppState.selectedLineId) {
        showToast('Please select a line first', 'error');
        return;
    }
    
    const textInput = document.getElementById('textInput');
    const text = textInput.value.trim();
    
    if (!text) {
        showToast('Please enter some text', 'error');
        return;
    }
    
    const index = AppState.currentNote.lines.findIndex(l => l.id === AppState.selectedLineId);
    
    // Save state for undo before making changes
    saveStateForUndo();
    
    if (backend.isConnected) {
        const result = await backend.insertAfter(AppState.selectedLineId, text);
        if (result && result.success) {
            const line = {
                id: result.nodeId || generateLineId(),
                text: text
            };
            AppState.currentNote.lines.splice(index + 1, 0, line);
        }
    } else {
        const line = {
            id: generateLineId(),
            text: text
        };
        AppState.currentNote.lines.splice(index + 1, 0, line);
    }
    
    noteManager.updateNote(AppState.currentNote.id, { lines: AppState.currentNote.lines });
    
    textInput.value = '';
    renderDocument();
    updateLastAction('Inserted line');
    showToast('Line inserted', 'success');
}

async function deleteLine(lineId) {
    if (!lineId) lineId = AppState.selectedLineId;
    if (!lineId) {
        showToast('Please select a line first', 'error');
        return;
    }
    
    // Save state for undo before making changes
    saveStateForUndo();
    
    if (backend.isConnected) {
        await backend.deleteLine(lineId);
    }
    
    AppState.currentNote.lines = AppState.currentNote.lines.filter(l => l.id !== lineId);
    noteManager.updateNote(AppState.currentNote.id, { lines: AppState.currentNote.lines });
    
    AppState.selectedLineId = null;
    renderDocument();
    updateLastAction('Deleted line');
    showToast('Line deleted', 'success');
}

function editLine(lineId) {
    const line = AppState.currentNote.lines.find(l => l.id === lineId);
    if (!line) return;
    
    const textInput = document.getElementById('textInput');
    textInput.value = line.text;
    textInput.focus();
    
    selectLine(lineId);
    showToast('Edit the text and click "Add Line" to update', 'info');
}

function selectLine(lineId) {
    AppState.selectedLineId = lineId;
    
    document.querySelectorAll('.line-item').forEach(item => {
        item.classList.toggle('selected', item.dataset.lineId === lineId);
    });
    
    const selectedInfo = document.getElementById('selectedInfo');
    if (lineId) {
        const line = AppState.currentNote.lines.find(l => l.id === lineId);
        selectedInfo.textContent = `Selected: "${line?.text.substring(0, 30)}${line?.text.length > 30 ? '...' : ''}"`;
        document.getElementById('insertBtn').disabled = false;
        document.getElementById('deleteBtn').disabled = false;
    } else {
        selectedInfo.textContent = '';
        document.getElementById('insertBtn').disabled = true;
        document.getElementById('deleteBtn').disabled = true;
    }
}

// ============================================
// UNDO/REDO (Local Implementation)
// ============================================

function saveStateForUndo() {
    if (!AppState.currentNote) return;
    
    // Create a deep copy of the current lines
    const snapshot = JSON.parse(JSON.stringify(AppState.currentNote.lines));
    
    // Add to undo stack
    AppState.undoStack.push(snapshot);
    
    // Limit stack size
    if (AppState.undoStack.length > AppState.maxUndoSteps) {
        AppState.undoStack.shift();
    }
    
    // Clear redo stack when new action is performed
    AppState.redoStack = [];
    
    renderTimeline();
}

async function performUndo() {
    if (!AppState.currentNote) {
        showToast('No document to undo', 'error');
        return;
    }
    
    if (AppState.undoStack.length === 0) {
        showToast('Nothing to undo', 'info');
        return;
    }
    
    // Save current state to redo stack
    const currentSnapshot = JSON.parse(JSON.stringify(AppState.currentNote.lines));
    AppState.redoStack.push(currentSnapshot);
    
    // Restore previous state
    const previousState = AppState.undoStack.pop();
    AppState.currentNote.lines = previousState;
    
    // Update storage and UI
    noteManager.updateNote(AppState.currentNote.id, { lines: AppState.currentNote.lines });
    renderDocument();
    renderTimeline();
    showToast('Undo successful', 'success');
    updateLastAction('Undo');
}

async function performRedo() {
    if (!AppState.currentNote) {
        showToast('No document to redo', 'error');
        return;
    }
    
    if (AppState.redoStack.length === 0) {
        showToast('Nothing to redo', 'info');
        return;
    }
    
    // Save current state to undo stack
    const currentSnapshot = JSON.parse(JSON.stringify(AppState.currentNote.lines));
    AppState.undoStack.push(currentSnapshot);
    
    // Restore next state
    const nextState = AppState.redoStack.pop();
    AppState.currentNote.lines = nextState;
    
    // Update storage and UI
    noteManager.updateNote(AppState.currentNote.id, { lines: AppState.currentNote.lines });
    renderDocument();
    renderTimeline();
    showToast('Redo successful', 'success');
    updateLastAction('Redo');
}

async function refreshDocument() {
    // Legacy support for backend refresh, might be deprecated later
    if (backend.isConnected && !AppState.undoStack.length && !AppState.redoStack.length) {
        const result = await backend.getDocument();
        if (result && result.lines) {
            AppState.currentNote.lines = result.lines;
            noteManager.updateNote(AppState.currentNote.id, { lines: AppState.currentNote.lines });
            renderDocument();
        }
    }
}

function renderTimeline() {
    const historyCount = document.getElementById('historyCount');
    const timelineProgress = document.getElementById('timelineProgress');
    const timelineMarkers = document.getElementById('timelineMarkers');
    
    if (!historyCount || !timelineProgress || !timelineMarkers) return;
    
    // Calculate total actions
    const undoCount = AppState.undoStack.length;
    const redoCount = AppState.redoStack.length;
    const totalSteps = undoCount + redoCount;
    
    // Update count text
    historyCount.textContent = `${totalSteps} actions`;
    
    // Update progress bar width
    // If we have total steps, calculate percentage based on undoCount (current position)
    // Add 1 to represent current state unless total is 0
    let progressPercent = 0;
    if (totalSteps > 0) {
        progressPercent = (undoCount / totalSteps) * 100;
    }
    timelineProgress.style.width = `${progressPercent}%`;
    timelineMarkers.innerHTML = '';
    
    // If no history, nothing to draw
    if (totalSteps === 0) return;
    
    // Create markers for each step
    // Strategy: We visualize the timeline from 0 to totalSteps
    // 0 to undoCount-1 are past states (undo stack)
    // undoCount is current state
    // undoCount+1 to totalSteps are future states (redo stack)
    
    for (let i = 0; i <= totalSteps; i++) {
        const marker = document.createElement('div');
        marker.className = 'timeline-marker';
        marker.style.position = 'absolute';
        marker.style.left = `${(i / totalSteps) * 100}%`;
        marker.style.width = '2px';
        marker.style.height = '100%';
        marker.style.backgroundColor = i <= undoCount ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.1)';
        marker.style.cursor = 'pointer';
        marker.title = i === undoCount ? 'Current State' : (i < undoCount ? 'Undo to here' : 'Redo to here');
        
        // Click handler to time travel
        marker.addEventListener('click', async () => {
            const diff = i - undoCount;
            if (diff === 0) return; // Already here
            
            if (diff < 0) {
                // Undo |diff| times
                for (let k = 0; k < Math.abs(diff); k++) {
                    await performUndo();
                }
            } else {
                // Redo diff times
                for (let k = 0; k < diff; k++) {
                    await performRedo();
                }
            }
        });
        
        timelineMarkers.appendChild(marker);
    }
}

// ============================================
// SEARCH & AUTOCOMPLETE
// ============================================

// ============================================
// AUTOCOMPLETE TRIE
// ============================================

class AutocompleteTrieNode {
    constructor() {
        this.children = new Map();
        this.isEndOfWord = false;
        this.frequency = 0;
    }
}

class AutocompleteTrie {
    constructor() {
        this.root = new AutocompleteTrieNode();
    }

    insert(word) {
        let node = this.root;
        for (const char of word.toLowerCase()) {
            if (!node.children.has(char)) {
                node.children.set(char, new AutocompleteTrieNode());
            }
            node = node.children.get(char);
        }
        node.isEndOfWord = true;
        node.frequency++;
    }

    getSuggestions(prefix, limit = 5) {
        const suggestions = [];
        let node = this.root;
        
        // Navigate to the prefix node
        for (const char of prefix.toLowerCase()) {
            if (!node.children.has(char)) {
                return suggestions;
            }
            node = node.children.get(char);
        }
        
        // DFS to find words
        this._dfs(node, prefix.toLowerCase(), suggestions);
        
        // Sort by frequency and length
        return suggestions
            .sort((a, b) => b.frequency - a.frequency || a.word.length - b.word.length)
            .slice(0, limit)
            .map(item => item.word);
    }

    _dfs(node, currentWord, suggestions) {
        if (node.isEndOfWord) {
            suggestions.push({ word: currentWord, frequency: node.frequency });
        }

        for (const [char, childNode] of node.children) {
            this._dfs(childNode, currentWord + char, suggestions);
        }
    }
}

// Global Trie instance
const searchTrie = new AutocompleteTrie();

// Function to populate Trie from current document
function updateSearchTrie() {
    // Clear trie by creating new instance
    // Ideally we'd clear the root, but this is simpler
    // Implementation note: In a real app we'd keep the trie persistent
    // but for this demo we'll rebuild it from the document content
    
    if (!AppState.currentNote) return;
    
    // Extract words from all lines
    AppState.currentNote.lines.forEach(line => {
        const words = line.text.split(/\W+/).filter(w => w.length > 2);
        words.forEach(word => searchTrie.insert(word));
    });
}

async function performSearch() {
    const query = document.getElementById('searchInput').value.trim();
    const dropdown = document.getElementById('autocompleteDropdown');
    
    // Hide dropdown if query is empty
    if (!query) {
        dropdown.style.display = 'none';
        renderDocument();
        return;
    }
    
    // Update Trie with latest content before searching
    updateSearchTrie();
    
    // Get autocomplete suggestions
    const suggestions = searchTrie.getSuggestions(query);
    
    // Render dropdown
    if (suggestions.length > 0) {
        dropdown.innerHTML = '';
        suggestions.forEach(word => {
            const div = document.createElement('div');
            div.className = 'autocomplete-item';
            div.textContent = word;
            div.addEventListener('click', () => {
                document.getElementById('searchInput').value = word;
                dropdown.style.display = 'none';
                performSearch(); // Trigger search with selected word
            });
            dropdown.appendChild(div);
        });
        dropdown.style.display = 'block';
    } else {
        dropdown.style.display = 'none';
    }
    
    AppState.searchQuery = query;
    
    if (backend.isConnected) {
        const result = await backend.search(query);
        if (result && result.results) {
            highlightSearchResults(result.results);
        }
    } else {
        // Local search
        const results = AppState.currentNote.lines.filter(line => 
            line.text.toLowerCase().includes(query.toLowerCase())
        );
        highlightSearchResults(results.map(r => r.id));
    }
    
    updateLastAction(`Searched: "${query}"`);
    
    // Hide dropdown when clicking elsewhere
    document.addEventListener('click', (e) => {
        if (e.target.id !== 'searchInput' && !e.target.classList.contains('autocomplete-item')) {
            dropdown.style.display = 'none';
        }
    }, { once: true });
}

function highlightSearchResults(resultIds) {
    document.querySelectorAll('.line-item').forEach(item => {
        const isMatch = resultIds.includes(item.dataset.lineId);
        item.classList.toggle('search-highlight', isMatch);
        item.style.display = isMatch || !AppState.searchQuery ? 'flex' : 'none';
    });
    
    const matchCount = resultIds.length;
    showToast(`Found ${matchCount} match${matchCount !== 1 ? 'es' : ''}`, 'info');
}

function clearSearch() {
    AppState.searchQuery = '';
    document.getElementById('searchInput').value = '';
    renderDocument();
}

async function handleAutocomplete(prefix) {
    if (!prefix || prefix.length < 2) return;
    
    if (backend.isConnected) {
        const result = await backend.autocomplete(prefix);
        if (result && result.suggestions && result.suggestions.length > 0) {
            showAutocompleteSuggestions(result.suggestions, prefix);
        } else {
            hideAutocompleteSuggestions();
        }
    }
}

function showAutocompleteSuggestions(suggestions, prefix) {
    // Remove any existing autocomplete dropdown
    hideAutocompleteSuggestions();
    
    const textInput = document.getElementById('textInput');
    if (!textInput) return;
    
    // Create dropdown container
    const dropdown = document.createElement('div');
    dropdown.id = 'autocompleteDropdown';
    dropdown.className = 'autocomplete-dropdown';
    
    // Create suggestion items
    suggestions.forEach((suggestion, index) => {
        const item = document.createElement('div');
        item.className = 'autocomplete-item';
        if (index === 0) item.classList.add('selected');
        
        // Highlight the matching prefix
        const prefixLen = prefix.length;
        const highlighted = `<strong>${suggestion.substring(0, prefixLen)}</strong>${suggestion.substring(prefixLen)}`;
        item.innerHTML = highlighted;
        item.dataset.suggestion = suggestion;
        
        item.addEventListener('click', () => {
            applyAutocompleteSuggestion(suggestion, prefix);
        });
        
        dropdown.appendChild(item);
    });
    
    // Position dropdown below text input
    const rect = textInput.getBoundingClientRect();
    dropdown.style.position = 'absolute';
    dropdown.style.top = (rect.bottom + window.scrollY + 5) + 'px';
    dropdown.style.left = rect.left + 'px';
    dropdown.style.minWidth = '200px';
    dropdown.style.maxWidth = '300px';
    
    document.body.appendChild(dropdown);
    
    // Add keyboard navigation
    let selectedIndex = 0;
    const handleKeyDown = (e) => {
        const items = dropdown.querySelectorAll('.autocomplete-item');
        
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            items[selectedIndex].classList.remove('selected');
            selectedIndex = (selectedIndex + 1) % items.length;
            items[selectedIndex].classList.add('selected');
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            items[selectedIndex].classList.remove('selected');
            selectedIndex = (selectedIndex - 1 + items.length) % items.length;
            items[selectedIndex].classList.add('selected');
        } else if (e.key === 'Enter' && dropdown.style.display !== 'none') {
            e.preventDefault();
            const selectedItem = items[selectedIndex];
            applyAutocompleteSuggestion(selectedItem.dataset.suggestion, prefix);
        } else if (e.key === 'Escape') {
            hideAutocompleteSuggestions();
        }
    };
    
    textInput.addEventListener('keydown', handleKeyDown);
    dropdown._keyHandler = handleKeyDown;
    
    // Close on click outside
    const closeOnClickOutside = (e) => {
        if (!dropdown.contains(e.target) && e.target !== textInput) {
            hideAutocompleteSuggestions();
        }
    };
    setTimeout(() => {
        document.addEventListener('click', closeOnClickOutside);
        dropdown._clickHandler = closeOnClickOutside;
    }, 100);
}

function hideAutocompleteSuggestions() {
    const dropdown = document.getElementById('autocompleteDropdown');
    if (dropdown) {
        const textInput = document.getElementById('textInput');
        if (textInput && dropdown._keyHandler) {
            textInput.removeEventListener('keydown', dropdown._keyHandler);
        }
        if (dropdown._clickHandler) {
            document.removeEventListener('click', dropdown._clickHandler);
        }
        dropdown.remove();
    }
}

function applyAutocompleteSuggestion(suggestion, prefix) {
    const textInput = document.getElementById('textInput');
    if (!textInput) return;
    
    const text = textInput.value;
    const words = text.split(/\s+/);
    
    // Replace the last word with the suggestion
    words[words.length - 1] = suggestion;
    textInput.value = words.join(' ') + ' ';
    
    hideAutocompleteSuggestions();
    textInput.focus();
    
    showToast(`Completed: ${suggestion}`, 'success');
}

// ============================================
// TAG OPERATIONS
// ============================================

function setLineTag(tag) {
    if (!AppState.selectedLineId) {
        showToast('Please select a line first', 'error');
        return;
    }
    
    if (!AppState.currentNote.tags) {
        AppState.currentNote.tags = {};
    }
    
    AppState.currentNote.tags[AppState.selectedLineId] = tag;
    noteManager.updateNote(AppState.currentNote.id, { tags: AppState.currentNote.tags });
    
    renderDocument();
    showToast(`Tag updated to ${tag}`, 'success');
}

// ============================================
// EXPORT FUNCTIONALITY
// ============================================

function exportDocument(format) {
    if (!AppState.currentNote || !AppState.currentNote.lines || AppState.currentNote.lines.length === 0) {
        showToast('No content to export', 'error');
        return;
    }
    
    let content = '';
    let filename = `${AppState.currentNote.title.replace(/\s+/g, '_')}.${format}`;
    let mimeType = 'text/plain';
    
    switch (format) {
        case 'txt':
            content = AppState.currentNote.lines.map(l => l.text).join('\n');
            break;
            
        case 'md':
            content = `# ${AppState.currentNote.title}\n\n`;
            content += AppState.currentNote.lines.map((l, i) => `${i + 1}. ${l.text}`).join('\n');
            mimeType = 'text/markdown';
            break;
            
        case 'json':
            content = JSON.stringify(AppState.currentNote, null, 2);
            mimeType = 'application/json';
            break;
            
        case 'html':
            content = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>${escapeHtml(AppState.currentNote.title)}</title>
    <style>
        body { font-family: Arial, sans-serif; max-width: 800px; margin: 40px auto; padding: 20px; }
        h1 { color: #333; }
        .line { margin: 10px 0; padding: 10px; background: #f5f5f5; border-radius: 5px; }
    </style>
</head>
<body>
    <h1>${escapeHtml(AppState.currentNote.title)}</h1>
    ${AppState.currentNote.lines.map((l, i) => `<div class="line"><strong>${i + 1}.</strong> ${escapeHtml(l.text)}</div>`).join('\n    ')}
</body>
</html>`;
            mimeType = 'text/html';
            break;
    }
    
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    
    closeExportModal();
    showToast(`Exported as ${format.toUpperCase()}`, 'success');
    updateLastAction(`Exported as ${format}`);
}

// ============================================
// FOCUS MODE
// ============================================

function toggleFocusMode() {
    AppState.focusMode = !AppState.focusMode;
    document.body.classList.toggle('focus-mode', AppState.focusMode);
    
    if (AppState.focusMode) {
        showToast('Focus mode enabled - Press ESC to exit', 'info');
    } else {
        showToast('Focus mode disabled', 'info');
    }
}

// ============================================
// UI HELPERS
// ============================================

function showToast(message, type = 'info') {
    const toastContainer = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    
    toastContainer.appendChild(toast);
    
    setTimeout(() => {
        toast.remove();
    }, 3000);
}

function updateLastAction(action) {
    document.getElementById('lastAction').textContent = action;
}

function updateConnectionStatus(status, text) {
    const statusElement = document.getElementById('connectionStatus');
    const dot = statusElement.querySelector('.status-dot');
    const textElement = statusElement.querySelector('.status-text');
    
    dot.className = 'status-dot ' + status;
    textElement.textContent = text;
}

// Helper to close context menu
function closeContextMenu() {
    const contextMenu = document.getElementById('contextMenu');
    contextMenu.classList.remove('visible');
    document.removeEventListener('click', closeContextMenu);
}

function showContextMenu(event, noteId) {
    event.preventDefault();
    
    const contextMenu = document.getElementById('contextMenu');
    contextMenu.style.left = event.clientX + 'px';
    contextMenu.style.top = event.clientY + 'px';
    contextMenu.classList.add('visible');
    contextMenu.dataset.noteId = noteId;
    
    // Ensure we don't have duplicate listeners
    document.removeEventListener('click', closeContextMenu);
    
    setTimeout(() => {
        document.addEventListener('click', closeContextMenu);
    }, 10);
}

function openCommandPalette() {
    document.getElementById('commandPalette').classList.add('visible');
    document.getElementById('commandInput').focus();
}

function closeCommandPalette() {
    document.getElementById('commandPalette').classList.remove('visible');
    document.getElementById('commandInput').value = '';
}

function openExportModal() {
    document.getElementById('exportModal').classList.add('visible');
}

function closeExportModal() {
    document.getElementById('exportModal').classList.remove('visible');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;
    
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
    
    return date.toLocaleDateString();
}

function generateLineId() {
    return 'line_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// ============================================
// EVENT LISTENERS
// ============================================

document.addEventListener('DOMContentLoaded', () => {
    console.log('=== APP.JS DOMContentLoaded FIRED ===');
    
    // Check backend connection periodically
    backend.checkConnection();
    setInterval(() => backend.checkConnection(), 5000);
    
    // Sidebar toggle
    const toggleSidebar = document.getElementById('toggleSidebar');
    if (toggleSidebar) {
        toggleSidebar.addEventListener('click', () => {
            document.getElementById('sidebar').classList.toggle('collapsed');
        });
    }
    
    // New note buttons
    const newNoteBtn = document.getElementById('newNoteBtn');
    const createFirstNote = document.getElementById('createFirstNote');
    if (newNoteBtn) newNoteBtn.addEventListener('click', createNewNote);
    if (createFirstNote) createFirstNote.addEventListener('click', createNewNote);
    
    // Note title
    const noteTitleInput = document.getElementById('noteTitleInput');
    if (noteTitleInput) {
        noteTitleInput.addEventListener('input', (e) => {
            updateNoteTitle(e.target.value);
        });
    }
    
    // Text operations
    const addBtn = document.getElementById('addBtn');
    const insertBtn = document.getElementById('insertBtn');
    const deleteBtn = document.getElementById('deleteBtn');
    if (addBtn) addBtn.addEventListener('click', addLine);
    if (insertBtn) insertBtn.addEventListener('click', insertAfterSelected);
    if (deleteBtn) deleteBtn.addEventListener('click', () => deleteLine());
    
    // Undo/Redo
    const undoBtn = document.getElementById('undoBtn');
    const redoBtn = document.getElementById('redoBtn');
    const timelineUndo = document.getElementById('timelineUndo');
    const timelineRedo = document.getElementById('timelineRedo');
    if (undoBtn) undoBtn.addEventListener('click', performUndo);
    if (redoBtn) redoBtn.addEventListener('click', performRedo);
    if (timelineUndo) timelineUndo.addEventListener('click', performUndo);
    if (timelineRedo) timelineRedo.addEventListener('click', performRedo);
    
    // Refresh
    const refreshBtn = document.getElementById('refreshBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', refreshDocument);
    
    // Search
    const searchInput = document.getElementById('searchInput');
    const clearSearch = document.getElementById('clearSearch');
    if (searchInput) searchInput.addEventListener('input', performSearch);
    if (clearSearch) clearSearch.addEventListener('click', () => clearSearch());
    
    // Tags
    document.querySelectorAll('.tag-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tag = btn.dataset.tag;
            setLineTag(tag);
        });
    });
    
    // Focus mode
    const focusModeBtn = document.getElementById('focusModeBtn');
    const exitFocusBtn = document.getElementById('exitFocusBtn');
    if (focusModeBtn) focusModeBtn.addEventListener('click', toggleFocusMode);
    if (exitFocusBtn) exitFocusBtn.addEventListener('click', toggleFocusMode);
    
    // Export
    const exportBtn = document.getElementById('exportBtn');
    const closeExport = document.getElementById('closeExport');
    if (exportBtn) exportBtn.addEventListener('click', openExportModal);
    if (closeExport) closeExport.addEventListener('click', closeExportModal);
    document.querySelectorAll('.export-option').forEach(option => {
        option.addEventListener('click', () => {
            const format = option.dataset.format;
            exportDocument(format);
        });
    });
    
    // Command palette
    const commandPaletteBtn = document.getElementById('commandPaletteBtn');
    const commandPalette = document.getElementById('commandPalette');
    if (commandPaletteBtn) commandPaletteBtn.addEventListener('click', openCommandPalette);
    if (commandPalette) {
        commandPalette.addEventListener('click', (e) => {
            if (e.target.id === 'commandPalette') closeCommandPalette();
        });
    }
    
    document.querySelectorAll('.command-item').forEach(item => {
        item.addEventListener('click', () => {
            const command = item.dataset.command;
            executeCommand(command);
            closeCommandPalette();
        });
    });
    
    // Context menu
    console.log('Setting up context menu listeners...');
    const menuItems = document.querySelectorAll('.context-menu-item');
    console.log('Found menu items:', menuItems.length);
    
    menuItems.forEach((item, index) => {
        console.log(`Attaching listener to item ${index}:`, item.dataset.action);
        item.addEventListener('click', (e) => {
            console.log('CLICK EVENT FIRED on', item.dataset.action);
            e.stopPropagation(); // Prevent document click from firing immediately
            const action = item.dataset.action;
            
            // CRITICAL: Capture noteId BEFORE closing menu
            const contextMenu = document.getElementById('contextMenu');
            const noteId = contextMenu.dataset.noteId;
            
            // Now close the menu
            closeContextMenu();
            
            if (action === 'delete') {
                if (noteId) {
                    try {
                        // VERIFICATION LOGIC
                        const initialCount = AppState.notes.length;
                        noteManager.deleteNote(noteId);
                        const newCount = AppState.notes.length;
                        
                        if (newCount < initialCount) {
                            if (AppState.currentNote?.id === noteId) {
                                AppState.currentNote = null;
                                document.getElementById('editorContainer').style.display = 'none';
                                document.getElementById('noNoteState').style.display = 'flex';
                            }
                            renderNotesList();
                            showToast('Note deleted successfully', 'success');
                        } else {
                            // If count didn't decrease, deletion failed (ID mismatch?)
                            showToast(`Error: Delete failed. ID ${noteId} not found in store.`, 'error');
                            console.error('Delete failed for ID:', noteId, 'Current Notes:', AppState.notes);
                        }
                    } catch (err) {
                        showToast(`Error: ${err.message}`, 'error');
                        console.error(err);
                    }
                } else {
                    showToast('Error: No note selected', 'error');
                }
            } else if (action === 'rename') {
                const note = AppState.notes.find(n => n.id === noteId);
                if (note) {
                    const newTitle = prompt('Enter new title:', note.title);
                    if (newTitle) {
                        noteManager.updateNote(noteId, { title: newTitle });
                        renderNotesList();
                        if (AppState.currentNote?.id === noteId) {
                            document.getElementById('noteTitleInput').value = newTitle;
                        }
                        showToast('Note renamed', 'success');
                    }
                }
            }
        });
    });
    
    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Ctrl/Cmd + Enter to add line
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            addLine();
        }
        
        // Ctrl/Cmd + Z to undo
        if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
            e.preventDefault();
            performUndo();
        }
        
        // Ctrl/Cmd + Y or Ctrl/Cmd + Shift + Z to redo
        if (((e.ctrlKey || e.metaKey) && e.key === 'y') || 
            ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'z')) {
            e.preventDefault();
            performRedo();
        }
        
        // Ctrl/Cmd + P for command palette
        if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
            e.preventDefault();
            openCommandPalette();
        }
        
        // Ctrl/Cmd + F for search
        if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
            e.preventDefault();
            const searchInput = document.getElementById('searchInput');
            if (searchInput) searchInput.focus();
        }
        
        // F11 for focus mode
        if (e.key === 'F11') {
            e.preventDefault();
            toggleFocusMode();
        }
        
        // ESC to exit focus mode or close modals
        if (e.key === 'Escape') {
            if (AppState.focusMode) {
                toggleFocusMode();
            } else {
                closeCommandPalette();
                closeExportModal();
            }
        }
        
        // Delete key to delete selected line
        if (e.key === 'Delete' && AppState.selectedLineId && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
            deleteLine();
        }
    });
    
    // Word cloud toggle
    const toggleCloud = document.getElementById('toggleCloud');
    if (toggleCloud) {
        toggleCloud.addEventListener('click', () => {
            const cloudContent = document.querySelector('.word-cloud');
            const toggle = document.getElementById('toggleCloud');
        
        if (cloudContent.style.display === 'none') {
            cloudContent.style.display = 'flex';
            toggle.textContent = '−';
        } else {
            cloudContent.style.display = 'none';
            toggle.textContent = '+';
            }
        });
    }
    
    // Export modal close on outside click
    const exportModal = document.getElementById('exportModal');
    if (exportModal) {
        exportModal.addEventListener('click', (e) => {
            if (e.target.id === 'exportModal') closeExportModal();
        });
    }
    
    // Initial render
    renderNotesList();
    
    if (AppState.notes.length === 0) {
        document.getElementById('noNoteState').style.display = 'flex';
        document.getElementById('editorContainer').style.display = 'none';
    }
});

// Command execution
function executeCommand(command) {
    switch (command) {
        case 'add':
            addLine();
            break;
        case 'undo':
            performUndo();
            break;
        case 'redo':
            performRedo();
            break;
        case 'search':
            document.getElementById('searchInput').focus();
            break;
        case 'export-txt':
            exportDocument('txt');
            break;
        case 'export-md':
            exportDocument('md');
            break;
        case 'export-json':
            exportDocument('json');
            break;
        case 'focus':
            toggleFocusMode();
            break;
        case 'new-note':
            createNewNote();
            break;
        case 'stats':
            showToast(`Words: ${document.getElementById('statWords').textContent}, Chars: ${document.getElementById('statChars').textContent}`, 'info');
            break;
    }
}

// Autocomplete on text input
document.addEventListener('DOMContentLoaded', () => {
    const textInput = document.getElementById('textInput');
    let autocompleteTimeout;
    
    textInput?.addEventListener('input', (e) => {
        clearTimeout(autocompleteTimeout);
        
        const text = e.target.value;
        const words = text.split(/\s+/);
        const lastWord = words[words.length - 1];
        
        if (lastWord && lastWord.length >= 2) {
            autocompleteTimeout = setTimeout(() => {
                handleAutocomplete(lastWord);
            }, 300);
        }
    });
});
