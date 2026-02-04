// ============================================
// GRAMMAR CHECKER MODULE
// Uses LanguageTool API + Rule-Based Patterns
// ============================================

class GrammarChecker {
    constructor() {
        this.apiUrl = 'https://api.languagetool.org/v2/check';
        this.cache = new Map();
        this.localRules = this._initializeLocalRules();
    }

    _initializeLocalRules() {
        return [
            {
                name: 'subject_verb_agreement',
                pattern: /\b(he|she|it)\s+(are|were|have)\b/gi,
                message: 'Subject-verb agreement error',
                suggestion: (match) => {
                    if (match.includes('are')) return match.replace(/are/i, 'is');
                    if (match.includes('were')) return match.replace(/were/i, 'was');
                    if (match.includes('have')) return match.replace(/have/i, 'has');
                    return match;
                }
            },
            {
                name: 'article_before_vowel',
                pattern: /\ba\s+([aeiouAEIOU])/g,
                message: 'Use "an" before vowel sounds',
                suggestion: (match) => match.replace(/^a\s+/, 'an ')
            },
            {
                name: 'your_youre',
                pattern: /\byour\s+(going|being|doing|having|thinking)\b/gi,
                message: 'Did you mean "you\'re" (you are)?',
                suggestion: (match) => match.replace(/your/i, "you're")
            },
            {
                name: 'its_vs_its',
                pattern: /\bits\s+(a|the|been|going|not)\b/gi,
                message: 'Did you mean "it\'s" (it is)?',
                suggestion: (match) => match.replace(/its/i, "it's")
            },
            {
                name: 'there_their',
                pattern: /\btheir\s+(is|are|was|were)\b/gi,
                message: 'Did you mean "there"?',
                suggestion: (match) => match.replace(/their/i, 'there')
            },
            {
                name: 'duplicate_words',
                pattern: /\b(\w+)\s+\1\b/gi,
                message: 'Duplicate word detected',
                suggestion: (match) => match.split(/\s+/)[0]
            },
            {
                name: 'then_than_comparison',
                pattern: /\b(better|worse|more|less|greater|smaller|faster|slower)\s+then\b/gi,
                message: 'Use "than" for comparisons',
                suggestion: (match) => match.replace(/then/i, 'than')
            },
            {
                name: 'could_of',
                pattern: /\b(could|should|would|might|may|must)\s+of\b/gi,
                message: 'Did you mean "have" instead of "of"?',
                suggestion: (match) => match.replace(/\s+of/i, ' have')
            },
            {
                name: 'missing_period',
                pattern: /\b[a-z]+\s*$/gm, // Ends with lowercase letter, no punctuation (multiline)
                message: 'Missing punctuation at the end of the sentence.',
                suggestion: (match) => match + '.'
            }
        ];
    }

    async checkText(text) {
        if (!text || text.trim().length === 0) {
            return [];
        }

        const errors = [];
        
        // Check with local rules first (fast)
        const localErrors = this._checkLocalRules(text);
        errors.push(...localErrors);
        
        // Check with LanguageTool API
        try {
            const apiErrors = await this._checkWithAPI(text);
            errors.push(...apiErrors);
        } catch (error) {
            console.error('Grammar API error:', error);
        }
        
        // Remove duplicates
        return this._deduplicateErrors(errors);
    }

    _checkLocalRules(text) {
        const errors = [];
        
        for (const rule of this.localRules) {
            const matches = [...text.matchAll(rule.pattern)];
            
            for (const match of matches) {
                errors.push({
                    type: 'grammar',
                    rule: rule.name,
                    position: match.index,
                    length: match[0].length,
                    text: match[0],
                    message: rule.message,
                    suggestions: rule.suggestion ? [rule.suggestion(match[0])] : []
                });
            }
        }
        
        return errors;
    }

    async _checkWithAPI(text) {
        const cacheKey = `grammar_${text.substring(0, 100)}`;
        if (this.cache.has(cacheKey)) {
            return this.cache.get(cacheKey);
        }

        try {
            const formData = new URLSearchParams();
            formData.append('text', text);
            formData.append('language', 'en-US');
            formData.append('enabledOnly', 'false');

            const response = await fetch(this.apiUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Accept': 'application/json'
                },
                body: formData
            });

            if (!response.ok) {
                throw new Error(`API returned ${response.status}`);
            }

            const data = await response.json();
            
            const errors = data.matches.map(match => ({
                type: 'grammar',
                rule: match.rule.id,
                position: match.offset,
                length: match.length,
                text: text.substring(match.offset, match.offset + match.length),
                message: match.message,
                suggestions: match.replacements.slice(0, 3).map(r => r.value),
                category: match.rule.category.name
            })).filter(error => 
                // Filter out whitespace errors as requested
                error.rule !== 'WHITESPACE_RULE' && 
                // Filter out spelling errors (handled by spell checker)
                error.rule !== 'MORFOLOGIK_RULE_EN_US' &&
                error.rule !== 'GERMAN_SPELLER_RULE' // Safety check for other languages
            );

            this.cache.set(cacheKey, errors);
            return errors;
        } catch (error) {
            console.error('LanguageTool API error:', error);
            return [];
        }
    }

    _deduplicateErrors(errors) {
        const seen = new Set();
        const unique = [];
        
        for (const error of errors) {
            const key = `${error.position}_${error.text}`;
            if (!seen.has(key)) {
                seen.add(key);
                unique.push(error);
            }
        }
        
        return unique.sort((a, b) => a.position - b.position);
    }

    getCategoryIcon(category) {
        const icons = {
            'GRAMMAR': '📝',
            'TYPOS': '✏️',
            'STYLE': '🎨',
            'PUNCTUATION': '📍',
            'REDUNDANCY': '🔁',
            'SEMANTICS': '🧠'
        };
        return icons[category] || '⚠️';
    }
}
