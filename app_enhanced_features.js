// ============================================
// GRAMMARLY-LIKE INSIGHTS - MINIMAL ADDITIONS
// Adds spell and grammar checking without modifying original code
// ============================================

(function() {
    'use strict';

    // Wait for backend to be available
    if (typeof backend === 'undefined') {
        console.error('Backend not available - enhanced features disabled');
        return;
    }

    // Add new methods to existing backend object
    backend.checkSpelling = async function() {
        try {
            const response = await fetch(`${this.baseUrl}/spelling/check`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
            return await response.json();
        } catch (error) {
            console.error('Error checking spelling:', error);
            return { issues: [] };
        }
    };

    backend.getSuggestions = async function(word) {
        try {
            const response = await fetch(`${this.baseUrl}/spelling/suggest`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ word })
            });
            return await response.json();
        } catch (error) {
            console.error('Error getting suggestions:', error);
            return { suggestions: [] };
        }
    };

    backend.checkGrammar = async function() {
        try {
            const response = await fetch(`${this.baseUrl}/grammar/check`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
            return await response.json();
        } catch (error) {
            console.error('Error checking grammar:', error);
            return { issues: [] };
        }
    };

    // ============================================
    // INSIGHTS MANAGER
    // ============================================

    class InsightsManager {
        constructor() {
            this.spellingIssues = [];
            this.grammarIssues = [];
            this.isEnabled = true;
            this.checkTimeout = null;
            this.checkDelay = 2000; // 2 seconds after typing stops
        }

        async checkAll() {
            if (!this.isEnabled || !backend.isConnected) return;

            try {
                const [spellingResult, grammarResult] = await Promise.all([
                    backend.checkSpelling(),
                    backend.checkGrammar()
                ]);

                if (spellingResult && spellingResult.issues) {
                    this.spellingIssues = spellingResult.issues;
                }

                if (grammarResult && grammarResult.issues) {
                    this.grammarIssues = grammarResult.issues;
                }

                this.render();
            } catch (error) {
                console.error('Error checking insights:', error);
            }
        }

        scheduleCheck() {
            clearTimeout(this.checkTimeout);
            this.checkTimeout = setTimeout(() => {
                this.checkAll();
            }, this.checkDelay);
        }

        render() {
            this.renderSpelling();
            this.renderGrammar();
        }

        renderSpelling() {
            const list = document.getElementById('spellingList');
            const count = document.getElementById('spellingCount');

            if (!list || !count) return;

            count.textContent = this.spellingIssues.length;

            if (this.spellingIssues.length === 0) {
                list.innerHTML = '<div class="insight-empty">✓ No spelling issues</div>';
                return;
            }

            list.innerHTML = '';

            this.spellingIssues.forEach(issue => {
                const item = document.createElement('div');
                item.className = 'insight-item spelling-item';
                item.innerHTML = `
                    <span class="spelling-word">${this.escapeHtml(issue.word)}</span>
                    <button class="btn-suggestions" data-word="${this.escapeHtml(issue.word)}">
                        Suggestions
                    </button>
                `;

                const btn = item.querySelector('.btn-suggestions');
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.showSuggestions(issue.word, btn);
                });

                list.appendChild(item);
            });
        }

        renderGrammar() {
            const list = document.getElementById('grammarList');
            const count = document.getElementById('grammarCount');

            if (!list || !count) return;

            count.textContent = this.grammarIssues.length;

            if (this.grammarIssues.length === 0) {
                list.innerHTML = '<div class="insight-empty">✓ No grammar issues</div>';
                return;
            }

            list.innerHTML = '';

            this.grammarIssues.forEach(issue => {
                const item = document.createElement('div');
                item.className = 'insight-item grammar-item';
                
                const typeLabel = this.getGrammarTypeLabel(issue.type);
                const icon = this.getGrammarIcon(issue.type);
                
                item.innerHTML = `
                    <span class="grammar-type">${icon} ${typeLabel}</span>
                    <span class="grammar-description">${this.escapeHtml(issue.description)}</span>
                `;

                item.addEventListener('click', () => {
                    this.highlightLine(issue.lineId);
                });

                list.appendChild(item);
            });
        }

        getGrammarTypeLabel(type) {
            const labels = {
                'repeated_word': 'Repeated Words',
                'long_sentence': 'Long Sentence',
                'missing_punctuation': 'Missing Punctuation',
                'passive_voice': 'Passive Voice'
            };
            return labels[type] || type;
        }

        getGrammarIcon(type) {
            const icons = {
                'repeated_word': '🔁',
                'long_sentence': '📏',
                'missing_punctuation': '📍',
                'passive_voice': '🎯'
            };
            return icons[type] || '⚠️';
        }

        async showSuggestions(word, buttonElement) {
            const result = await backend.getSuggestions(word);

            if (!result || !result.suggestions || result.suggestions.length === 0) {
                if (typeof showToast === 'function') {
                    showToast('No suggestions found', 'info');
                }
                return;
            }

            // Remove any existing dropdown
            const existing = document.querySelector('.suggestions-dropdown');
            if (existing) existing.remove();

            // Create dropdown
            const dropdown = document.createElement('div');
            dropdown.className = 'suggestions-dropdown';
            dropdown.innerHTML = result.suggestions.map(suggestion => 
                `<div class="suggestion-item">${this.escapeHtml(suggestion)}</div>`
            ).join('');

            // Position near button
            const rect = buttonElement.getBoundingClientRect();
            dropdown.style.top = (rect.bottom + 5) + 'px';
            dropdown.style.left = rect.left + 'px';

            document.body.appendChild(dropdown);

            // Handle click outside
            const closeDropdown = (e) => {
                if (!dropdown.contains(e.target)) {
                    dropdown.remove();
                    document.removeEventListener('click', closeDropdown);
                }
            };

            setTimeout(() => {
                document.addEventListener('click', closeDropdown);
            }, 100);

            // Handle suggestion click
            dropdown.querySelectorAll('.suggestion-item').forEach(item => {
                item.addEventListener('click', () => {
                    if (typeof showToast === 'function') {
                        showToast(`Suggestion: ${item.textContent}`, 'success');
                    }
                    dropdown.remove();
                });
            });
        }

        highlightLine(lineId) {
            const lineElement = document.querySelector(`[data-line-id="${lineId}"]`);
            if (lineElement) {
                lineElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                lineElement.classList.add('grammar-highlighted');
                setTimeout(() => lineElement.classList.remove('grammar-highlighted'), 1000);
            }
        }

        escapeHtml(text) {
            const div = document.createElement('div');
            div.textContent = text;
            return div.innerHTML;
        }
    }

    // Create global insights manager
    const insightsManager = new InsightsManager();
    window.insightsManager = insightsManager;

    // ============================================
    // HOOK INTO ORIGINAL FUNCTIONS
    // ============================================

    // Store original functions
    const originalAddLine = window.addLine || (() => {});
    const originalDeleteLine = window.deleteLine || (() => {});
    const originalPerformUndo = window.performUndo || (() => {});
    const originalPerformRedo = window.performRedo || (() => {});

    // Enhanced addLine that re-checks insights
    window.addLine = async function() {
        await originalAddLine();
        // Schedule check with delay to allow backend to process
        insightsManager.scheduleCheck();
    };

    // Enhanced deleteLine that re-checks insights - CRITICAL FIX
    window.deleteLine = async function(lineId) {
        await originalDeleteLine(lineId);
        // Schedule check with delay to allow backend to process
        insightsManager.scheduleCheck();
    };

    // Enhanced undo that re-checks insights
    window.performUndo = async function() {
        await originalPerformUndo();
        insightsManager.scheduleCheck();
    };

    // Enhanced redo that re-checks insights
    window.performRedo = async function() {
        await originalPerformRedo();
        insightsManager.scheduleCheck();
    };

    // Hook into document refresh
    const originalRefreshDocument = window.refreshDocument;
    if (originalRefreshDocument) {
        window.refreshDocument = async function() {
            await originalRefreshDocument();
            insightsManager.scheduleCheck();
        };
    }

    // ============================================
    // UI INITIALIZATION
    // ============================================

    function initializeInsightsPanel() {
        // Toggle button functionality
        const toggleBtn = document.getElementById('toggleInsights');
        const container = document.getElementById('insightsPanelContainer');

        if (toggleBtn && container) {
            toggleBtn.addEventListener('click', () => {
                container.classList.toggle('collapsed');
                toggleBtn.textContent = container.classList.contains('collapsed') ? '+' : '−';
            });
        }

        // Initial check after connection
        setTimeout(() => {
            if (backend.isConnected) {
                insightsManager.checkAll();
            }
        }, 1500);

        // Re-check on connection
        const checkConnection = setInterval(() => {
            if (backend.isConnected) {
                insightsManager.checkAll();
                clearInterval(checkConnection);
            }
        }, 2000);
    }

    // ============================================
    // MONITOR DOCUMENT CHANGES
    // ============================================

    // Watch for document changes via MutationObserver
    const documentContent = document.getElementById('documentContent');
    if (documentContent) {
        const observer = new MutationObserver(() => {
            insightsManager.scheduleCheck();
        });

        observer.observe(documentContent, {
            childList: true,
            subtree: true
        });
    }

    // ============================================
    // INITIALIZE ON DOM READY
    // ============================================

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeInsightsPanel);
    } else {
        initializeInsightsPanel();
    }

    console.log('✨ Grammarly-like Insights loaded successfully');

})();
