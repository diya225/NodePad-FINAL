// ============================================
// ENHANCED FEATURES - SPELL & GRAMMAR CHECKING
// Integrates spell checking and grammar checking without breaking existing code
// ============================================

(function () {
  "use strict";

  // Wait for dependencies
  if (
    typeof SpellChecker === "undefined" ||
    typeof GrammarChecker === "undefined"
  ) {
    console.error("Spell/Grammar checkers not loaded");
    return;
  }

  // ============================================
  // INTEGRATED CHECKER MANAGER
  // ============================================

  class TextCheckerManager {
    constructor() {
      this.spellChecker = new SpellChecker();
      this.grammarChecker = new GrammarChecker();
      this.checkTimeout = null;
      this.checkDelay = 1500; // 1.5 seconds after typing stops
      this.isEnabled = true;
      this.currentErrors = {
        spelling: [],
        grammar: [],
      };
    }

    async initialize() {
      console.log("🚀 Initializing spell & grammar checkers...");
      await this.spellChecker.initialize();
      console.log("✅ Checkers initialized");
    }

    scheduleCheck() {
      clearTimeout(this.checkTimeout);
      this.checkTimeout = setTimeout(() => {
        this.checkDocument();
      }, this.checkDelay);
    }

    async checkDocument() {
      if (!this.isEnabled) return;

      console.log("📝 Checking document...");

      // Try multiple selectors to find the text
      let lines = document.querySelectorAll(".document-line");

      if (lines.length === 0) {
        // Try alternative selectors
        lines = document.querySelectorAll(".line-text");
      }

      if (lines.length === 0) {
        // Try bullet point items
        lines = document.querySelectorAll(".line-item");
      }

      console.log(`📄 Found ${lines.length} lines`);

      if (lines.length === 0) {
        console.log("📄 No lines in document, checking empty state");
        this.currentErrors = { spelling: [], grammar: [] };
        this.render();
        return;
      }

      const fullText = Array.from(lines)
        .map((line) => line.textContent)
        .join("\n")
        .trim();
      console.log(`📝 Text to check: "${fullText}"`);

      if (!fullText || fullText.length === 0) {
        console.log("📄 Document is empty");
        this.currentErrors = { spelling: [], grammar: [] };
        this.render();
        return;
      }

      try {
        console.log("🔍 Starting spell check...");
        // Check spelling
        const spellingErrors = await this._checkSpelling(fullText, lines);
        this.currentErrors.spelling = spellingErrors;
        console.log(`✅ Spell check complete: ${spellingErrors.length} errors`);

        console.log("📋 Starting grammar check...");
        // Check grammar
        const grammarErrors = await this.grammarChecker.checkText(fullText);
        this.currentErrors.grammar = grammarErrors;
        console.log(
          `✅ Grammar check complete: ${grammarErrors.length} errors`,
        );

        this.render();
      } catch (error) {
        console.error("❌ Error checking document:", error);
      }
    }

    async _checkSpelling(text, lines) {
      console.log("🔤 Spell checking text:", text.substring(0, 50) + "...");
      const errors = [];
      const words = text.match(/\b[a-zA-Z]+\b/g) || [];
      console.log(`📝 Extracted ${words.length} words`);

      const uniqueWords = [...new Set(words.map((w) => w.toLowerCase()))];
      console.log(`📝 Checking ${uniqueWords.length} unique words`);

      for (const word of uniqueWords) {
        const result = this.spellChecker.checkWord(word);

        if (!result.valid) {
          console.log(`❌ Misspelled: "${word}"`);

          // Try API for additional suggestions
          let apiSuggestions = [];
          try {
            apiSuggestions =
              await this.spellChecker.getSuggestionsFromAPI(word);
          } catch (e) {
            // Silently fail
          }

          const allSuggestions = [
            ...result.suggestions,
            ...apiSuggestions.filter((s) => !result.suggestions.includes(s)),
          ].slice(0, 5);

          console.log(`💡 Suggestions for "${word}":`, allSuggestions);

          errors.push({
            word: word,
            suggestions: allSuggestions,
            occurrences: this._countOccurrences(text, word),
          });
        }
      }

      console.log(`✅ Spell check found ${errors.length} errors`);
      return errors;
    }

    _countOccurrences(text, word) {
      const regex = new RegExp(`\\b${word}\\b`, "gi");
      const matches = text.match(regex);
      return matches ? matches.length : 0;
    }

    render() {
      this._renderSpelling();
      this._renderGrammar();
    }

    _renderSpelling() {
      const list = document.getElementById("spellingList");
      const count = document.getElementById("spellingCount");

      if (!list || !count) return;

      const errors = this.currentErrors.spelling;
      count.textContent = errors.length;

      if (errors.length === 0) {
        list.innerHTML =
          '<div class="insight-empty">✓ No spelling errors</div>';
        return;
      }

      list.innerHTML = "";

      errors.forEach((error) => {
        const item = document.createElement("div");
        item.className = "insight-item";
        item.innerHTML = `
                    <div class="spelling-error">
                        <div class="error-header">
                            <span class="error-word">"${this._escapeHtml(error.word)}"</span>
                            <span class="error-count">${error.occurrences} occurrence${error.occurrences > 1 ? "s" : ""}</span>
                        </div>
                        ${error.suggestions && error.suggestions.length > 0 ? `
                            <div class="suggestions-container">
                                <span class="suggestions-label">Suggestions:</span>
                                <div class="suggestions-list">
                                    ${error.suggestions.map(s => 
                                        `<button class="suggestion-btn" data-word="${this._escapeHtml(error.word)}" data-suggestion="${this._escapeHtml(s)}">${this._escapeHtml(s)}</button>`
                                    ).join('')}
                                </div>
                            </div>
                        ` : `
                            <div class="suggestions-container">
                                <span class="no-suggestions">No suggestions available</span>
                            </div>
                        `}
                    </div>
                `;

        // Add click handlers for suggestions
        item.querySelectorAll(".suggestion-btn").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            const original = e.target.dataset.word;
            const suggestion = e.target.dataset.suggestion;
            this._showSuggestionToast(original, suggestion);
          });
        });

        list.appendChild(item);
      });
    }

    _renderGrammar() {
      const list = document.getElementById("grammarList");
      const count = document.getElementById("grammarCount");

      if (!list || !count) return;

      const errors = this.currentErrors.grammar;
      count.textContent = errors.length;

      if (errors.length === 0) {
        list.innerHTML = '<div class="insight-empty">✓ No grammar errors</div>';
        return;
      }

      list.innerHTML = "";
      
      errors.forEach((error) => {
        const item = document.createElement("div");
        item.className = "insight-item";

        const icon = this.grammarChecker.getCategoryIcon(error.category);

        item.innerHTML = `
                    <div class="grammar-error">
                        <div class="error-header">
                            <span class="error-icon">${icon}</span>
                            <span class="error-text">"${this._escapeHtml(error.text)}"</span>
                        </div>
                        <div class="error-message">${this._escapeHtml(error.message)}</div>
                        ${
                          error.suggestions && error.suggestions.length > 0
                            ? `
                            <div class="suggestions-container">
                                <span class="suggestions-label">Suggestions:</span>
                                <div class="suggestions-list">
                                    ${error.suggestions
                                      .map(
                                        (s) =>
                                          `<button class="suggestion-btn" data-original="${this._escapeHtml(error.text)}" data-suggestion="${this._escapeHtml(s)}">${this._escapeHtml(s)}</button>`,
                                      )
                                      .join("")}
                                </div>
                            </div>
                        `
                            : ""
                        }
                    </div>
                `;

        // Add click handlers
        item.querySelectorAll(".suggestion-btn").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            const original = e.target.dataset.original;
            const suggestion = e.target.dataset.suggestion;
            this._showSuggestionToast(original, suggestion);
          });
        });

        list.appendChild(item);
      });
    }

    _escapeHtml(text) {
      const div = document.createElement("div");
      div.textContent = text;
      return div.innerHTML;
    }

    _showSuggestionToast(original, suggestion) {
      if (typeof showToast === "function") {
        showToast(`Replace "${original}" with "${suggestion}"`, "info");
      } else {
        alert(`Suggestion: Replace "${original}" with "${suggestion}"`);
      }
    }
  }

  // Create global instance
  const textCheckerManager = new TextCheckerManager();
  window.textCheckerManager = textCheckerManager;

  // ============================================
  // HOOK INTO EXISTING FUNCTIONS
  // ============================================

  // Store original functions
  const originalAddLine = window.addLine;
  const originalDeleteLine = window.deleteLine;
  const originalPerformUndo = window.performUndo;
  const originalPerformRedo = window.performRedo;
  const originalRefreshDocument = window.refreshDocument;

  // Enhanced functions with spell/grammar checking
  if (originalAddLine) {
    window.addLine = async function (...args) {
      const result = await originalAddLine.apply(this, args);
      textCheckerManager.scheduleCheck();
      return result;
    };
  }

  if (originalDeleteLine) {
    window.deleteLine = async function (...args) {
      const result = await originalDeleteLine.apply(this, args);
      textCheckerManager.scheduleCheck();
      return result;
    };
  }

  if (originalPerformUndo) {
    window.performUndo = async function (...args) {
      const result = await originalPerformUndo.apply(this, args);
      textCheckerManager.scheduleCheck();
      return result;
    };
  }

  if (originalPerformRedo) {
    window.performRedo = async function (...args) {
      const result = await originalPerformRedo.apply(this, args);
      textCheckerManager.scheduleCheck();
      return result;
    };
  }

  if (originalRefreshDocument) {
    window.refreshDocument = async function (...args) {
      const result = await originalRefreshDocument.apply(this, args);
      textCheckerManager.scheduleCheck();
      return result;
    };
  }

  // ============================================
  // UI INITIALIZATION
  // ============================================

  function initializeUI() {
    // Toggle insights panel
    const toggleBtn = document.getElementById("toggleInsights");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        const content = document.getElementById("insightsPanelContent");
        if (content) {
          const isHidden = content.style.display === "none";
          content.style.display = isHidden ? "block" : "none";
          toggleBtn.textContent = isHidden ? "−" : "+";
        }
      });
    }

    // Add manual check button to header (for testing)
    const insightsHeader = document.querySelector(".insights-panel-header");
    if (insightsHeader) {
      const checkBtn = document.createElement("button");
      checkBtn.textContent = "🔍 Check Now";
      checkBtn.style.cssText =
        "padding: 4px 8px; margin-left: 10px; background: var(--accent-primary); color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 11px;";
      checkBtn.addEventListener("click", () => {
        console.log("🔍 Manual check triggered");
        textCheckerManager.checkDocument();
      });
      insightsHeader.appendChild(checkBtn);
    }

    // Initialize checker after a delay
    setTimeout(() => {
      textCheckerManager.initialize();
    }, 1000);
  }

  // ============================================
  // DOCUMENT CHANGE OBSERVER
  // ============================================

  function setupDocumentObserver() {
    const documentContent = document.getElementById("documentContent");
    if (!documentContent) return;

    const observer = new MutationObserver(() => {
      textCheckerManager.scheduleCheck();
    });

    observer.observe(documentContent, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  // ============================================
  // INITIALIZATION
  // ============================================

  function init() {
    console.log("🔧 Initializing Spell & Grammar Checker...");
    initializeUI();
    setupDocumentObserver();

    // Force initial check after 3 seconds
    setTimeout(() => {
      console.log("🔍 Running initial check...");
      textCheckerManager.checkDocument();
    }, 3000);

    console.log("✨ Spell & Grammar checking enabled");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
