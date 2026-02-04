// ============================================
// SPELL CHECKER MODULE
// Uses Trie + Levenshtein Distance + Free Dictionary API
// ============================================

class TrieNode {
    constructor() {
        this.children = new Map();
        this.isEndOfWord = false;
    }
}

class Trie {
    constructor() {
        this.root = new TrieNode();
    }

    insert(word) {
        let node = this.root;
        for (const char of word.toLowerCase()) {
            if (!node.children.has(char)) {
                node.children.set(char, new TrieNode());
            }
            node = node.children.get(char);
        }
        node.isEndOfWord = true;
    }

    search(word) {
        let node = this.root;
        for (const char of word.toLowerCase()) {
            if (!node.children.has(char)) {
                return false;
            }
            node = node.children.get(char);
        }
        return node.isEndOfWord;
    }

    getWordsWithPrefix(prefix) {
        const words = [];
        let node = this.root;
        
        for (const char of prefix.toLowerCase()) {
            if (!node.children.has(char)) {
                return words;
            }
            node = node.children.get(char);
        }
        
        this._collectWords(node, prefix.toLowerCase(), words, 50);
        return words;
    }

    _collectWords(node, prefix, words, limit) {
        if (words.length >= limit) return;
        
        if (node.isEndOfWord) {
            words.push(prefix);
        }
        
        for (const [char, childNode] of node.children) {
            this._collectWords(childNode, prefix + char, words, limit);
        }
    }
}

class SpellChecker {
    constructor() {
        this.trie = new Trie();
        this.dictionary = new Set();
        this.cache = new Map();
        this.maxDistance = 2;
        this.initialized = false;
        this.keyboardMap = this._buildKeyboardMap();
    }

    _buildKeyboardMap() {
        return {
            'a': ['q', 's', 'z', 'w'], 'b': ['v', 'g', 'h', 'n'],
            'c': ['x', 'd', 'f', 'v'], 'd': ['s', 'e', 'r', 'f', 'c', 'x'],
            'e': ['w', 'r', 'd', 's'], 'f': ['d', 'r', 't', 'g', 'v', 'c'],
            'g': ['f', 't', 'y', 'h', 'b', 'v'], 'h': ['g', 'y', 'u', 'j', 'n', 'b'],
            'i': ['u', 'o', 'k', 'j'], 'j': ['h', 'u', 'i', 'k', 'm', 'n'],
            'k': ['j', 'i', 'o', 'l', 'm'], 'l': ['k', 'o', 'p'],
            'm': ['n', 'j', 'k'], 'n': ['b', 'h', 'j', 'm'],
            'o': ['i', 'p', 'l', 'k'], 'p': ['o', 'l'],
            'q': ['w', 'a'], 'r': ['e', 't', 'f', 'd'],
            's': ['a', 'w', 'e', 'd', 'x', 'z'], 't': ['r', 'y', 'g', 'f'],
            'u': ['y', 'i', 'j', 'h'], 'v': ['c', 'f', 'g', 'b'],
            'w': ['q', 'e', 's', 'a'], 'x': ['z', 's', 'd', 'c'],
            'y': ['t', 'u', 'h', 'g'], 'z': ['a', 's', 'x']
        };
    }

    async initialize() {
        if (this.initialized) return;
        
        try {
            console.log('📖 Loading dictionary...');
            const response = await fetch('https://raw.githubusercontent.com/dwyl/english-words/master/words_alpha.txt');
            const text = await response.text();
            const words = text.split('\n').map(w => w.trim().toLowerCase()).filter(w => w.length > 0);
            
            words.forEach(word => {
                this.dictionary.add(word);
                this.trie.insert(word);
            });
            
            console.log(`✅ Dictionary loaded: ${words.length} words`);
            this.initialized = true;
        } catch (error) {
            console.error('⚠️ Failed to load full dictionary:', error);
            this._loadBasicDictionary();
        }
    }

    _loadBasicDictionary() {
        const basicWords = [
            'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i',
            'it', 'for', 'not', 'on', 'with', 'he', 'as', 'you', 'do', 'at',
            'this', 'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her', 'she',
            'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what',
            'so', 'up', 'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me'
        ];
        
        basicWords.forEach(word => {
            this.dictionary.add(word);
            this.trie.insert(word);
        });
        
        this.initialized = true;
    }

    checkWord(word) {
        const wordLower = word.toLowerCase();
        
        if (word.length <= 1 || /^\d+$/.test(word) || /^[^a-zA-Z]+$/.test(word)) {
            return { valid: true };
        }
        
        if (this.dictionary.has(wordLower)) {
            return { valid: true };
        }
        
        return {
            valid: false,
            suggestions: this.getSuggestions(word)
        };
    }

    getSuggestions(word) {
        const cacheKey = `suggestions_${word}`;
        if (this.cache.has(cacheKey)) {
            return this.cache.get(cacheKey);
        }
        
        const candidates = this._getCandidates(word);
        const suggestions = this._rankSuggestions(word, candidates);
        
        this.cache.set(cacheKey, suggestions);
        return suggestions;
    }

    _getCandidates(word) {
        const candidates = new Set();
        
        const prefixWords = this.trie.getWordsWithPrefix(word[0]);
        prefixWords.forEach(w => candidates.add(w));
        
        const proximityWords = this._getKeyboardProximityVariants(word);
        proximityWords.forEach(w => {
            if (this.dictionary.has(w)) candidates.add(w);
        });
        
        const minLen = Math.max(1, word.length - 2);
        const maxLen = word.length + 2;
        
        const allWords = Array.from(this.dictionary);
        const similarLengthWords = allWords.filter(w => 
            w.length >= minLen && w.length <= maxLen && w[0] === word[0]
        ).slice(0, 200);
        
        similarLengthWords.forEach(w => candidates.add(w));
        
        return Array.from(candidates);
    }

    _getKeyboardProximityVariants(word) {
        const variants = new Set();
        
        for (let i = 0; i < word.length; i++) {
            const char = word[i].toLowerCase();
            const nearby = this.keyboardMap[char] || [];
            
            for (const replacement of nearby) {
                const variant = word.slice(0, i) + replacement + word.slice(i + 1);
                variants.add(variant.toLowerCase());
            }
        }
        
        return Array.from(variants);
    }

    _rankSuggestions(original, candidates) {
        const scored = candidates.map(candidate => ({
            word: candidate,
            distance: this.levenshteinDistance(original, candidate)
        }));
        
        return scored
            .filter(s => s.distance <= this.maxDistance)
            .sort((a, b) => {
                if (a.distance !== b.distance) {
                    return a.distance - b.distance;
                }
                const lenDiff = Math.abs(a.word.length - original.length) - 
                               Math.abs(b.word.length - original.length);
                return lenDiff;
            })
            .slice(0, 5)
            .map(s => s.word);
    }

    levenshteinDistance(str1, str2) {
        const len1 = str1.length;
        const len2 = str2.length;
        
        if (Math.abs(len1 - len2) > this.maxDistance) {
            return Infinity;
        }
        
        if (len1 === 0) return len2;
        if (len2 === 0) return len1;
        
        const dp = Array(len1 + 1).fill(null).map(() => Array(len2 + 1).fill(0));
        
        for (let i = 0; i <= len1; i++) dp[i][0] = i;
        for (let j = 0; j <= len2; j++) dp[0][j] = j;
        
        for (let i = 1; i <= len1; i++) {
            for (let j = 1; j <= len2; j++) {
                if (str1[i - 1] === str2[j - 1]) {
                    dp[i][j] = dp[i - 1][j - 1];
                } else {
                    dp[i][j] = 1 + Math.min(
                        dp[i - 1][j],
                        dp[i][j - 1],
                        dp[i - 1][j - 1]
                    );
                }
            }
        }
        
        return dp[len1][len2];
    }

    async getSuggestionsFromAPI(word) {
        try {
            const params = new URLSearchParams({ sp: word, max: 5 });
            const response = await fetch(`https://api.datamuse.com/words?${params}`);
            const data = await response.json();
            return data.map(item => item.word);
        } catch (error) {
            return [];
        }
    }
}
