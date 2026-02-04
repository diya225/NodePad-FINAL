#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <ctype.h>

// Platform-specific includes
#ifdef _WIN32
    #include <winsock2.h>
    #include <ws2tcpip.h>
    #pragma comment(lib, "ws2_32.lib")
    #define close closesocket
#else
    #include <sys/socket.h>
    #include <netinet/in.h>
    #include <unistd.h>
    #include <arpa/inet.h>
#endif

#define PORT 8080
#define BUFFER_SIZE 8192
#define MAX_DICT_WORDS 10000
#define MAX_GRAMMAR_ISSUES 100

// ============================================
// DATA STRUCTURES (from original)
// ============================================

typedef struct Node {
    char id[10];
    char* data;
    struct Node* prev;
    struct Node* next;
} Node;

typedef struct {
    Node* head;
    Node* tail;
    int size;
} DoublyLinkedList;

typedef struct {
    char type[10];
    char nodeId[10];
    char prevId[10];
    char* textData;
} Action;

typedef struct StackNode {
    Action action;
    struct StackNode* next;
} StackNode;

typedef struct {
    StackNode* top;
} Stack;

#define ALPHABET_SIZE 128

typedef struct TrieNode {
    struct TrieNode* children[ALPHABET_SIZE];
    int isEndOfWord;
    int wordCount;
    char* lineId;
} TrieNode;

typedef struct {
    TrieNode* root;
    int totalWords;
} Trie;

// ============================================
// NEW: SPELL CHECKER DATA STRUCTURES
// ============================================

typedef struct {
    Trie* dictionary;
    int totalDictWords;
} SpellChecker;

typedef struct {
    char word[100];
    char lineId[10];
    int position;
} SpellingIssue;

typedef struct {
    SpellingIssue issues[MAX_GRAMMAR_ISSUES];
    int count;
} SpellingReport;

// ============================================
// NEW: GRAMMAR CHECKER DATA STRUCTURES
// ============================================

typedef struct {
    char issueType[50];  // "repeated_word", "long_sentence", "missing_punctuation", "passive_voice"
    char lineId[10];
    char description[200];
    int position;
} GrammarIssue;

typedef struct {
    GrammarIssue issues[MAX_GRAMMAR_ISSUES];
    int count;
} GrammarReport;

// ============================================
// NEW: FOCUS MODE ANALYTICS
// ============================================

typedef struct {
    int wordsWritten;
    int linesAdded;
    int editsMode;
    int deletions;
    int startTime;
    int endTime;
    int spellingIssuesFound;
    int grammarIssuesFound;
} FocusModeAnalytics;

// Global instances
DoublyLinkedList document;
Stack undoStack;
Stack redoStack;
Trie wordTrie;

// NEW: Global instances for new features
SpellChecker spellChecker;
GrammarReport latestGrammarReport;
SpellingReport latestSpellingReport;
FocusModeAnalytics focusAnalytics;
int focusModeActive = 0;

// ============================================
// UTILITY FUNCTIONS
// ============================================

void generate_id(char* buffer) {
    const char charset[] = "abcdefghijklmnopqrstuvwxyz0123456789";
    for (int i = 0; i < 9; i++) {
        int key = rand() % (int)(sizeof(charset) - 1);
        buffer[i] = charset[key];
    }
    buffer[9] = '\0';
}

char* url_decode(const char* src) {
    char* dst = malloc(strlen(src) + 1);
    char* ptr = dst;
    char a, b;
    
    while (*src) {
        if (*src == '%' && ((a = src[1]) && (b = src[2])) && (isxdigit(a) && isxdigit(b))) {
            if (a >= 'a') a -= 'a'-'A';
            if (a >= 'A') a -= ('A' - 10);
            else a -= '0';
            if (b >= 'a') b -= 'a'-'A';
            if (b >= 'A') b -= ('A' - 10);
            else b -= '0';
            *ptr++ = 16*a+b;
            src+=3;
        } else if (*src == '+') {
            *ptr++ = ' ';
            src++;
        } else {
            *ptr++ = *src++;
        }
    }
    *ptr = '\0';
    return dst;
}

// JSON helpers
void escape_json_string(const char* src, char* dst, int max_len) {
    int j = 0;
    for (int i = 0; src[i] != '\0' && j < max_len - 2; i++) {
        if (src[i] == '"' || src[i] == '\\') {
            dst[j++] = '\\';
        }
        if (src[i] == '\n') {
            dst[j++] = '\\';
            dst[j++] = 'n';
        } else if (src[i] == '\r') {
            dst[j++] = '\\';
            dst[j++] = 'r';
        } else if (src[i] == '\t') {
            dst[j++] = '\\';
            dst[j++] = 't';
        } else {
            dst[j++] = src[i];
        }
    }
    dst[j] = '\0';
}

char* extract_json_value(const char* json, const char* key) {
    char search[100];
    snprintf(search, sizeof(search), "\"%s\"", key);
    
    char* pos = strstr(json, search);
    if (!pos) return NULL;
    
    pos += strlen(search);
    while (*pos && (*pos == ' ' || *pos == ':')) pos++;
    
    if (*pos != '"') return NULL;
    pos++;
    
    char* end = strchr(pos, '"');
    if (!end) return NULL;
    
    int len = end - pos;
    char* value = malloc(len + 1);
    strncpy(value, pos, len);
    value[len] = '\0';
    
    return url_decode(value);
}

// ============================================
// TRIE FUNCTIONS (Original + Enhanced)
// ============================================

TrieNode* create_trie_node() {
    TrieNode* node = (TrieNode*)malloc(sizeof(TrieNode));
    node->isEndOfWord = 0;
    node->wordCount = 0;
    node->lineId = NULL;
    for (int i = 0; i < ALPHABET_SIZE; i++) {
        node->children[i] = NULL;
    }
    return node;
}

void init_trie(Trie* trie) {
    trie->root = create_trie_node();
    trie->totalWords = 0;
}

void trie_insert(Trie* trie, const char* word, const char* lineId) {
    TrieNode* current = trie->root;
    
    for (int i = 0; word[i] != '\0'; i++) {
        unsigned char index = (unsigned char)tolower(word[i]);
        if (index >= ALPHABET_SIZE) continue;
        
        if (current->children[index] == NULL) {
            current->children[index] = create_trie_node();
        }
        current = current->children[index];
    }
    
    current->isEndOfWord = 1;
    current->wordCount++;
    if (current->lineId) free(current->lineId);
    current->lineId = strdup(lineId);
    trie->totalWords++;
}

// NEW: Check if word exists in trie
int trie_search(Trie* trie, const char* word) {
    TrieNode* current = trie->root;
    
    for (int i = 0; word[i] != '\0'; i++) {
        unsigned char index = (unsigned char)tolower(word[i]);
        if (index >= ALPHABET_SIZE) return 0;
        
        if (current->children[index] == NULL) {
            return 0;
        }
        current = current->children[index];
    }
    
    return current != NULL && current->isEndOfWord;
}

void trie_index_line(Trie* trie, const char* text, const char* lineId) {
    char* copy = strdup(text);
    char* token = strtok(copy, " \t\n,.!?;:\"'()[]{}");
    
    while (token != NULL) {
        if (strlen(token) >= 2) {
            trie_insert(trie, token, lineId);
        }
        token = strtok(NULL, " \t\n,.!?;:\"'()[]{}");
    }
    free(copy);
}

void collect_words(TrieNode* node, char* prefix, int prefixLen, char results[][100], int* count, int maxResults) {
    if (*count >= maxResults) return;
    
    if (node->isEndOfWord) {
        prefix[prefixLen] = '\0';
        strcpy(results[*count], prefix);
        (*count)++;
    }
    
    for (int i = 0; i < ALPHABET_SIZE; i++) {
        if (node->children[i] != NULL) {
            prefix[prefixLen] = (char)i;
            collect_words(node->children[i], prefix, prefixLen + 1, results, count, maxResults);
        }
    }
}

int trie_autocomplete(Trie* trie, const char* prefix, char results[][100], int maxResults) {
    TrieNode* current = trie->root;
    
    for (int i = 0; prefix[i] != '\0'; i++) {
        unsigned char index = (unsigned char)tolower(prefix[i]);
        if (index >= ALPHABET_SIZE) return 0;
        
        if (current->children[index] == NULL) {
            return 0;
        }
        current = current->children[index];
    }
    
    char buffer[100];
    strcpy(buffer, prefix);
    int count = 0;
    collect_words(current, buffer, strlen(prefix), results, &count, maxResults);
    
    return count;
}

// ============================================
// NEW: SPELL CHECKER FUNCTIONS
// ============================================

void init_spell_checker(SpellChecker* checker) {
    checker->dictionary = (Trie*)malloc(sizeof(Trie));
    init_trie(checker->dictionary);
    checker->totalDictWords = 0;
    
    // Comprehensive English dictionary - articles, pronouns, prepositions, conjunctions, verbs, adverbs
    const char* commonWords[] = {
        // Articles and demonstratives
        "a", "an", "the", "this", "that", "these", "those",
        
        // Quantifiers and determiners
        "each", "every", "either", "neither", "some", "any", "no", "much", "many", 
        "few", "several", "all", "both", "such", "what", "which", "whose",
        
        // Personal pronouns (subject)
        "i", "you", "he", "she", "it", "we", "they",
        
        // Personal pronouns (object)
        "me", "him", "her", "us", "them",
        
        // Possessive pronouns and adjectives
        "my", "mine", "your", "yours", "his", "hers", "its", "our", "ours", "their", "theirs",
        
        // Reflexive pronouns
        "myself", "yourself", "himself", "herself", "itself", "ourselves", "themselves",
        
        // Interrogative and relative pronouns
        "who", "whom", "whose", "which", "what",
        
        // Indefinite pronouns
        "someone", "something", "anyone", "anything", "everyone", "everything", 
        "nothing", "nobody",
        
        // Prepositions
        "of", "to", "in", "on", "at", "by", "for", "with", "from", "about",
        "into", "onto", "over", "under", "above", "below", "between", "among",
        "through", "during", "before", "after", "against", "without", "within",
        "along", "around", "across", "towards", "upon", "off", "near", "behind",
        "beside", "beyond",
        
        // Coordinating conjunctions
        "and", "or", "but", "nor", "so", "yet",
        
        // Subordinating conjunctions
        "because", "although", "though", "while", "whereas", "if", "unless",
        "until", "since", "when", "whenever", "once", "whether",
        
        // Common verbs (to be)
        "be", "am", "is", "are", "was", "were", "been", "being",
        
        // Common verbs (to do)
        "do", "does", "did",
        
        // Common verbs (to have)
        "have", "has", "had", "having",
        
        // Modal verbs
        "will", "would", "shall", "should", "can", "could", "may", "might", "must", "ought",
        
        // Negation
        "not",
        
        // Adverbs of degree
        "very", "too", "just", "only", "even", "also", "still", "already", "again",
        
        // Adverbs of place
        "here", "there",
        
        // Adverbs of time
        "now", "then",
        
        // Adverbs of manner and other
        "where", "why", "how", "thus", "hence", "therefore", "otherwise", "instead",
        
        // Comparative and superlative
        "more", "most", "less", "least", "enough", "quite", "rather", "almost", "nearly",
        
        // Conjunctive adverbs
        "however", "moreover", "furthermore", "meanwhile", "likewise", "similarly",
        "nonetheless", "accordingly",
        
        // Additional common words for text editing context
        "hello", "world", "text", "document", "write", "edit", "save", "delete", 
        "undo", "redo", "search", "find", "replace", "node", "list", "data", 
        "structure", "algorithm", "code", "program", "function", "class", "object",
        "string", "number", "boolean", "array", "variable", "constant", "method",
        "return", "null", "true", "false", "new", "this", "super", "static"
    };
    
    int dictSize = sizeof(commonWords) / sizeof(commonWords[0]);
    for (int i = 0; i < dictSize; i++) {
        trie_insert(checker->dictionary, commonWords[i], "dict");
        checker->totalDictWords++;
    }
}

void check_spelling(const char* text, const char* lineId, SpellingReport* report) {
    char* copy = strdup(text);
    char* token = strtok(copy, " \t\n,.!?;:\"'()[]{}");
    int position = 0;
    
    while (token != NULL && report->count < MAX_GRAMMAR_ISSUES) {
        // Skip very short words and numbers
        if (strlen(token) >= 3) {
            int isNumber = 1;
            for (int i = 0; token[i]; i++) {
                if (!isdigit(token[i])) {
                    isNumber = 0;
                    break;
                }
            }
            
            if (!isNumber) {
                // Check in dictionary and in document words
                if (!trie_search(spellChecker.dictionary, token) && 
                    !trie_search(&wordTrie, token)) {
                    strcpy(report->issues[report->count].word, token);
                    strcpy(report->issues[report->count].lineId, lineId);
                    report->issues[report->count].position = position;
                    report->count++;
                }
            }
        }
        token = strtok(NULL, " \t\n,.!?;:\"'()[]{}");
        position++;
    }
    free(copy);
}

// ============================================
// NEW: GRAMMAR CHECKER FUNCTIONS
// ============================================

void check_grammar_line(const char* text, const char* lineId, GrammarReport* report) {
    if (report->count >= MAX_GRAMMAR_ISSUES) return;
    
    // Rule 1: Detect repeated words (e.g., "this is is a test")
    char* copy = strdup(text);
    char* words[100];
    int wordCount = 0;
    
    char* token = strtok(copy, " \t\n");
    while (token != NULL && wordCount < 100) {
        words[wordCount++] = strdup(token);
        token = strtok(NULL, " \t\n");
    }
    
    for (int i = 0; i < wordCount - 1 && report->count < MAX_GRAMMAR_ISSUES; i++) {
        if (strcasecmp(words[i], words[i+1]) == 0) {
            strcpy(report->issues[report->count].issueType, "repeated_word");
            strcpy(report->issues[report->count].lineId, lineId);
            snprintf(report->issues[report->count].description, 200, 
                     "Repeated word detected: '%s'", words[i]);
            report->issues[report->count].position = i;
            report->count++;
        }
    }
    
    // Clean up word copies
    for (int i = 0; i < wordCount; i++) {
        free(words[i]);
    }
    free(copy);
    
    // Rule 2: Very long sentences (more than 30 words)
    if (wordCount > 30 && report->count < MAX_GRAMMAR_ISSUES) {
        strcpy(report->issues[report->count].issueType, "long_sentence");
        strcpy(report->issues[report->count].lineId, lineId);
        snprintf(report->issues[report->count].description, 200,
                 "Very long sentence (%d words). Consider breaking it up.", wordCount);
        report->issues[report->count].position = 0;
        report->count++;
    }
    
    // Rule 3: Missing punctuation at end
    int len = strlen(text);
    if (len > 10 && report->count < MAX_GRAMMAR_ISSUES) {
        char lastChar = text[len - 1];
        if (lastChar != '.' && lastChar != '!' && lastChar != '?' && lastChar != ':') {
            strcpy(report->issues[report->count].issueType, "missing_punctuation");
            strcpy(report->issues[report->count].lineId, lineId);
            snprintf(report->issues[report->count].description, 200,
                     "Line may be missing ending punctuation");
            report->issues[report->count].position = len - 1;
            report->count++;
        }
    }
    
    // Rule 4: Excessive passive voice patterns (basic check for "was/were/been" + verb)
    const char* passiveIndicators[] = {"was", "were", "been", "is", "are"};
    int passiveCount = 0;
    
    char* copy2 = strdup(text);
    char* tok = strtok(copy2, " \t\n,.!?;:\"'()[]{}");
    while (tok != NULL) {
        for (int i = 0; i < 5; i++) {
            if (strcasecmp(tok, passiveIndicators[i]) == 0) {
                passiveCount++;
                break;
            }
        }
        tok = strtok(NULL, " \t\n,.!?;:\"'()[]{}");
    }
    free(copy2);
    
    if (passiveCount >= 3 && report->count < MAX_GRAMMAR_ISSUES) {
        strcpy(report->issues[report->count].issueType, "passive_voice");
        strcpy(report->issues[report->count].lineId, lineId);
        snprintf(report->issues[report->count].description, 200,
                 "Consider using active voice for clearer writing");
        report->issues[report->count].position = 0;
        report->count++;
    }
}

void analyze_document_grammar(GrammarReport* report) {
    report->count = 0;
    
    Node* current = document.head;
    while (current != NULL) {
        check_grammar_line(current->data, current->id, report);
        current = current->next;
    }
}

void analyze_document_spelling(SpellingReport* report) {
    report->count = 0;
    
    Node* current = document.head;
    while (current != NULL) {
        check_spelling(current->data, current->id, report);
        current = current->next;
    }
}

// ============================================
// LINKED LIST FUNCTIONS (Original)
// ============================================

Node* create_node(const char* data) {
    Node* newNode = (Node*)malloc(sizeof(Node));
    generate_id(newNode->id);
    newNode->data = (char*)malloc(strlen(data) + 1);
    strcpy(newNode->data, data);
    newNode->prev = NULL;
    newNode->next = NULL;
    return newNode;
}

void init_list(DoublyLinkedList* list) {
    list->head = NULL;
    list->tail = NULL;
    list->size = 0;
}

Node* append(DoublyLinkedList* list, const char* data) {
    Node* newNode = create_node(data);
    if (list->head == NULL) {
        list->head = newNode;
        list->tail = newNode;
    } else {
        list->tail->next = newNode;
        newNode->prev = list->tail;
        list->tail = newNode;
    }
    list->size++;
    
    // Index for autocomplete
    trie_index_line(&wordTrie, data, newNode->id);
    
    // Track focus mode analytics
    if (focusModeActive) {
        focusAnalytics.linesAdded++;
    }
    
    return newNode;
}

Node* insert_after(DoublyLinkedList* list, const char* id, const char* data) {
    Node* current = list->head;
    while (current != NULL) {
        if (strcmp(current->id, id) == 0) {
            Node* newNode = create_node(data);
            newNode->next = current->next;
            newNode->prev = current;
            
            if (current->next != NULL) {
                current->next->prev = newNode;
            } else {
                list->tail = newNode;
            }
            current->next = newNode;
            list->size++;
            
            // Index for autocomplete
            trie_index_line(&wordTrie, data, newNode->id);
            
            // Track focus mode analytics
            if (focusModeActive) {
                focusAnalytics.linesAdded++;
            }
            
            return newNode;
        }
        current = current->next;
    }
    return NULL;
}

Node* delete_node(DoublyLinkedList* list, const char* id) {
    Node* current = list->head;
    while (current != NULL) {
        if (strcmp(current->id, id) == 0) {
            if (current->prev != NULL) {
                current->prev->next = current->next;
            } else {
                list->head = current->next;
            }
            
            if (current->next != NULL) {
                current->next->prev = current->prev;
            } else {
                list->tail = current->prev;
            }
            
            list->size--;
            
            // Track focus mode analytics
            if (focusModeActive) {
                focusAnalytics.deletions++;
            }
            
            return current;
        }
        current = current->next;
    }
    return NULL;
}

// ============================================
// STACK FUNCTIONS (Original)
// ============================================

void init_stack(Stack* stack) {
    stack->top = NULL;
}

void push(Stack* stack, Action action) {
    StackNode* newNode = (StackNode*)malloc(sizeof(StackNode));
    newNode->action = action;
    newNode->action.textData = action.textData ? strdup(action.textData) : NULL;
    newNode->next = stack->top;
    stack->top = newNode;
}

int pop(Stack* stack, Action* action) {
    if (stack->top == NULL) return 0;
    
    StackNode* temp = stack->top;
    *action = temp->action;
    stack->top = temp->next;
    free(temp);
    
    return 1;
}

void clear_stack(Stack* stack) {
    Action action;
    while (pop(stack, &action)) {
        if (action.textData) free(action.textData);
    }
}

// ============================================
// UNDO/REDO FUNCTIONS (Original + Enhanced)
// ============================================

void record_action(const char* type, const char* nodeId, const char* prevId, const char* textData) {
    Action action;
    strcpy(action.type, type);
    strcpy(action.nodeId, nodeId);
    strcpy(action.prevId, prevId ? prevId : "");
    action.textData = textData ? strdup(textData) : NULL;
    
    push(&undoStack, action);
    clear_stack(&redoStack);
}

int perform_undo() {
    Action action;
    if (!pop(&undoStack, &action)) return 0;
    
    if (strcmp(action.type, "add") == 0 || strcmp(action.type, "insert") == 0) {
        Node* deleted = delete_node(&document, action.nodeId);
        if (deleted) {
            push(&redoStack, action);
            free(deleted->data);
            free(deleted);
            
            // Re-analyze after undo (undo-aware intelligence)
            analyze_document_spelling(&latestSpellingReport);
            analyze_document_grammar(&latestGrammarReport);
            
            return 1;
        }
    } else if (strcmp(action.type, "delete") == 0) {
        Node* restored;
        if (strlen(action.prevId) == 0) {
            restored = append(&document, action.textData);
        } else {
            restored = insert_after(&document, action.prevId, action.textData);
        }
        if (restored) {
            strcpy(restored->id, action.nodeId);
            push(&redoStack, action);
            
            // Re-analyze after undo (undo-aware intelligence)
            analyze_document_spelling(&latestSpellingReport);
            analyze_document_grammar(&latestGrammarReport);
            
            return 1;
        }
    }
    
    if (action.textData) free(action.textData);
    return 0;
}

int perform_redo() {
    Action action;
    if (!pop(&redoStack, &action)) return 0;
    
    if (strcmp(action.type, "add") == 0) {
        append(&document, action.textData);
        push(&undoStack, action);
        
        // Re-analyze after redo (undo-aware intelligence)
        analyze_document_spelling(&latestSpellingReport);
        analyze_document_grammar(&latestGrammarReport);
        
        return 1;
    } else if (strcmp(action.type, "insert") == 0) {
        insert_after(&document, action.prevId, action.textData);
        push(&undoStack, action);
        
        // Re-analyze after redo (undo-aware intelligence)
        analyze_document_spelling(&latestSpellingReport);
        analyze_document_grammar(&latestGrammarReport);
        
        return 1;
    } else if (strcmp(action.type, "delete") == 0) {
        delete_node(&document, action.nodeId);
        push(&undoStack, action);
        
        // Re-analyze after redo (undo-aware intelligence)
        analyze_document_spelling(&latestSpellingReport);
        analyze_document_grammar(&latestGrammarReport);
        
        return 1;
    }
    
    if (action.textData) free(action.textData);
    return 0;
}

// ============================================
// SEARCH FUNCTION (Original)
// ============================================

char* search_text(const char* query) {
    static char results[BUFFER_SIZE];
    results[0] = '\0';
    
    strcat(results, "{\"matches\":[");
    
    Node* current = document.head;
    int firstMatch = 1;
    
    while (current != NULL) {
        if (strstr(current->data, query) != NULL) {
            if (!firstMatch) strcat(results, ",");
            
            char escapedData[1024];
            escape_json_string(current->data, escapedData, sizeof(escapedData));
            
            char item[1200];
            snprintf(item, sizeof(item), 
                     "{\"id\":\"%s\",\"text\":\"%s\"}", 
                     current->id, escapedData);
            strcat(results, item);
            firstMatch = 0;
        }
        current = current->next;
    }
    
    strcat(results, "]}");
    return results;
}

// ============================================
// NEW: FOCUS MODE ANALYTICS FUNCTIONS
// ============================================

void start_focus_mode() {
    focusModeActive = 1;
    focusAnalytics.wordsWritten = 0;
    focusAnalytics.linesAdded = 0;
    focusAnalytics.editsMode = 0;
    focusAnalytics.deletions = 0;
    focusAnalytics.spellingIssuesFound = 0;
    focusAnalytics.grammarIssuesFound = 0;
    focusAnalytics.startTime = time(NULL);
}

char* end_focus_mode() {
    static char report[2048];
    focusModeActive = 0;
    focusAnalytics.endTime = time(NULL);
    
    // Analyze issues found during session
    analyze_document_spelling(&latestSpellingReport);
    analyze_document_grammar(&latestGrammarReport);
    
    focusAnalytics.spellingIssuesFound = latestSpellingReport.count;
    focusAnalytics.grammarIssuesFound = latestGrammarReport.count;
    
    int duration = focusAnalytics.endTime - focusAnalytics.startTime;
    
    snprintf(report, sizeof(report),
             "{\"success\":true,"
             "\"analytics\":{"
             "\"duration\":%d,"
             "\"linesAdded\":%d,"
             "\"deletions\":%d,"
             "\"spellingIssues\":%d,"
             "\"grammarIssues\":%d"
             "}}",
             duration,
             focusAnalytics.linesAdded,
             focusAnalytics.deletions,
             focusAnalytics.spellingIssuesFound,
             focusAnalytics.grammarIssuesFound);
    
    return report;
}

// ============================================
// HTTP SERVER FUNCTIONS
// ============================================

void send_response(int client_socket, const char* status, const char* content_type, const char* body) {
    char response[BUFFER_SIZE];
    int content_length = strlen(body);
    
    snprintf(response, sizeof(response),
             "HTTP/1.1 %s\r\n"
             "Content-Type: %s\r\n"
             "Content-Length: %d\r\n"
             "Access-Control-Allow-Origin: *\r\n"
             "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
             "Access-Control-Allow-Headers: Content-Type\r\n"
             "\r\n"
             "%s",
             status, content_type, content_length, body);
    
    send(client_socket, response, strlen(response), 0);
}

void handle_request(int client_socket, const char* method, const char* path, const char* body) {
    char response[BUFFER_SIZE];
    
    // Health check
    if (strcmp(path, "/health") == 0) {
        send_response(client_socket, "200 OK", "application/json", "{\"status\":\"ok\"}");
        return;
    }
    
    // NEW: Start focus mode
    if (strcmp(path, "/focus/start") == 0) {
        start_focus_mode();
        send_response(client_socket, "200 OK", "application/json", "{\"success\":true}");
        return;
    }
    
    // NEW: End focus mode
    if (strcmp(path, "/focus/end") == 0) {
        char* report = end_focus_mode();
        send_response(client_socket, "200 OK", "application/json", report);
        return;
    }
    
    // NEW: Get spelling issues
    if (strcmp(path, "/spelling/check") == 0) {
        analyze_document_spelling(&latestSpellingReport);
        
        strcpy(response, "{\"issues\":[");
        for (int i = 0; i < latestSpellingReport.count; i++) {
            char item[256];
            snprintf(item, sizeof(item),
                     "%s{\"word\":\"%s\",\"lineId\":\"%s\",\"position\":%d}",
                     i > 0 ? "," : "",
                     latestSpellingReport.issues[i].word,
                     latestSpellingReport.issues[i].lineId,
                     latestSpellingReport.issues[i].position);
            strcat(response, item);
        }
        strcat(response, "]}");
        
        send_response(client_socket, "200 OK", "application/json", response);
        return;
    }
    
    // NEW: Get grammar issues
    if (strcmp(path, "/grammar/check") == 0) {
        analyze_document_grammar(&latestGrammarReport);
        
        strcpy(response, "{\"issues\":[");
        for (int i = 0; i < latestGrammarReport.count; i++) {
            char escapedDesc[256];
            escape_json_string(latestGrammarReport.issues[i].description, escapedDesc, sizeof(escapedDesc));
            
            char item[512];
            snprintf(item, sizeof(item),
                     "%s{\"type\":\"%s\",\"lineId\":\"%s\",\"description\":\"%s\",\"position\":%d}",
                     i > 0 ? "," : "",
                     latestGrammarReport.issues[i].issueType,
                     latestGrammarReport.issues[i].lineId,
                     escapedDesc,
                     latestGrammarReport.issues[i].position);
            strcat(response, item);
        }
        strcat(response, "]}");
        
        send_response(client_socket, "200 OK", "application/json", response);
        return;
    }
    
    // NEW: Get spelling suggestions for a word
    if (strcmp(path, "/spelling/suggest") == 0) {
        char* word = extract_json_value(body, "word");
        if (word) {
            char suggestions[10][100];
            int count = trie_autocomplete(spellChecker.dictionary, word, suggestions, 5);
            
            strcpy(response, "{\"suggestions\":[");
            for (int i = 0; i < count; i++) {
                char item[150];
                snprintf(item, sizeof(item), "%s\"%s\"", i > 0 ? "," : "", suggestions[i]);
                strcat(response, item);
            }
            strcat(response, "]}");
            
            free(word);
            send_response(client_socket, "200 OK", "application/json", response);
        } else {
            send_response(client_socket, "400 Bad Request", "application/json", 
                         "{\"error\":\"Missing word parameter\"}");
        }
        return;
    }
    
    // Add line
    if (strcmp(path, "/add") == 0) {
        char* text = extract_json_value(body, "text");
        if (text) {
            Node* newNode = append(&document, text);
            record_action("add", newNode->id, "", text);
            
            // Index words in Trie for autocomplete and word cloud
            trie_index_line(&wordTrie, text, newNode->id);
            
            // Re-analyze after adding line
            analyze_document_spelling(&latestSpellingReport);
            analyze_document_grammar(&latestGrammarReport);
            
            snprintf(response, sizeof(response), 
                     "{\"success\":true,\"id\":\"%s\"}", newNode->id);
            send_response(client_socket, "200 OK", "application/json", response);
            free(text);
        } else {
            send_response(client_socket, "400 Bad Request", "application/json", 
                         "{\"error\":\"Missing text parameter\"}");
        }
        return;
    }
    
    // Insert after
    if (strcmp(path, "/insert") == 0) {
        char* nodeId = extract_json_value(body, "nodeId");
        char* text = extract_json_value(body, "text");
        
        if (nodeId && text) {
            Node* newNode = insert_after(&document, nodeId, text);
            if (newNode) {
                record_action("insert", newNode->id, nodeId, text);
                
                // Index words in Trie for autocomplete and word cloud
                trie_index_line(&wordTrie, text, newNode->id);
                
                // Re-analyze after inserting line
                analyze_document_spelling(&latestSpellingReport);
                analyze_document_grammar(&latestGrammarReport);
                
                snprintf(response, sizeof(response), 
                         "{\"success\":true,\"id\":\"%s\"}", newNode->id);
                send_response(client_socket, "200 OK", "application/json", response);
            } else {
                send_response(client_socket, "404 Not Found", "application/json", 
                             "{\"error\":\"Node not found\"}");
            }
            
            free(nodeId);
            free(text);
        } else {
            send_response(client_socket, "400 Bad Request", "application/json", 
                         "{\"error\":\"Missing parameters\"}");
        }
        return;
    }
    
    // Delete line
    if (strcmp(path, "/delete") == 0) {
        char* nodeId = extract_json_value(body, "nodeId");
        
        if (nodeId) {
            Node* deleted = delete_node(&document, nodeId);
            if (deleted) {
                Node* prev = deleted->prev;
                record_action("delete", deleted->id, 
                             prev ? prev->id : "", deleted->data);
                
                free(deleted->data);
                free(deleted);
                
                // Re-analyze after deletion - CRITICAL FIX
                analyze_document_spelling(&latestSpellingReport);
                analyze_document_grammar(&latestGrammarReport);
                
                send_response(client_socket, "200 OK", "application/json", 
                             "{\"success\":true}");
            } else {
                send_response(client_socket, "404 Not Found", "application/json", 
                             "{\"error\":\"Node not found\"}");
            }
            free(nodeId);
        } else {
            send_response(client_socket, "400 Bad Request", "application/json", 
                         "{\"error\":\"Missing nodeId parameter\"}");
        }
        return;
    }
    
    // Undo
    if (strcmp(path, "/undo") == 0) {
        if (perform_undo()) {
            send_response(client_socket, "200 OK", "application/json", 
                         "{\"success\":true}");
        } else {
            send_response(client_socket, "200 OK", "application/json", 
                         "{\"success\":false,\"message\":\"Nothing to undo\"}");
        }
        return;
    }
    
    // Redo
    if (strcmp(path, "/redo") == 0) {
        if (perform_redo()) {
            send_response(client_socket, "200 OK", "application/json", 
                         "{\"success\":true}");
        } else {
            send_response(client_socket, "200 OK", "application/json", 
                         "{\"success\":false,\"message\":\"Nothing to redo\"}");
        }
        return;
    }
    
    // Get document
    if (strcmp(path, "/document") == 0) {
        strcpy(response, "{\"lines\":[");
        
        Node* current = document.head;
        int first = 1;
        
        while (current != NULL) {
            if (!first) strcat(response, ",");
            
            char escapedData[1024];
            escape_json_string(current->data, escapedData, sizeof(escapedData));
            
            char item[1200];
            snprintf(item, sizeof(item), 
                     "{\"id\":\"%s\",\"text\":\"%s\"}", 
                     current->id, escapedData);
            strcat(response, item);
            
            first = 0;
            current = current->next;
        }
        
        strcat(response, "]}");
        send_response(client_socket, "200 OK", "application/json", response);
        return;
    }
    
    // Search
    if (strcmp(path, "/search") == 0) {
        char* query = extract_json_value(body, "query");
        if (query) {
            char* results = search_text(query);
            send_response(client_socket, "200 OK", "application/json", results);
            free(query);
        } else {
            send_response(client_socket, "400 Bad Request", "application/json", 
                         "{\"error\":\"Missing query parameter\"}");
        }
        return;
    }
    
    // Autocomplete
    if (strcmp(path, "/autocomplete") == 0) {
        char* prefix = extract_json_value(body, "prefix");
        if (prefix) {
            char suggestions[10][100];
            int count = trie_autocomplete(&wordTrie, prefix, suggestions, 10);
            
            strcpy(response, "{\"suggestions\":[");
            for (int i = 0; i < count; i++) {
                char item[150];
                snprintf(item, sizeof(item), "%s\"%s\"", i > 0 ? "," : "", suggestions[i]);
                strcat(response, item);
            }
            strcat(response, "]}");
            
            free(prefix);
            send_response(client_socket, "200 OK", "application/json", response);
        } else {
            send_response(client_socket, "400 Bad Request", "application/json", 
                         "{\"error\":\"Missing prefix parameter\"}");
        }
        return;
    }
    
    send_response(client_socket, "404 Not Found", "application/json", 
                 "{\"error\":\"Endpoint not found\"}");
}

void parse_request(int client_socket) {
    char buffer[BUFFER_SIZE];
    int bytes_received = recv(client_socket, buffer, sizeof(buffer) - 1, 0);
    
    if (bytes_received <= 0) return;
    
    buffer[bytes_received] = '\0';
    
    char method[10], path[256];
    sscanf(buffer, "%s %s", method, path);
    
    if (strcmp(method, "OPTIONS") == 0) {
        send_response(client_socket, "200 OK", "text/plain", "");
        return;
    }
    
    char* body = strstr(buffer, "\r\n\r\n");
    if (body) body += 4;
    else body = "";
    
    handle_request(client_socket, method, path, body);
}

// ============================================
// MAIN SERVER
// ============================================

int main() {
    srand(time(NULL));
    
    // Initialize data structures
    init_list(&document);
    init_stack(&undoStack);
    init_stack(&redoStack);
    init_trie(&wordTrie);
    init_spell_checker(&spellChecker);
    
    latestGrammarReport.count = 0;
    latestSpellingReport.count = 0;
    
#ifdef _WIN32
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) {
        printf("Failed to initialize Winsock\n");
        return 1;
    }
#endif
    
    int server_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (server_fd < 0) {
        printf("Failed to create socket\n");
        return 1;
    }
    
    int opt = 1;
    setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, (const char*)&opt, sizeof(opt));
    
    struct sockaddr_in address;
    address.sin_family = AF_INET;
    address.sin_addr.s_addr = INADDR_ANY;
    address.sin_port = htons(PORT);
    
    if (bind(server_fd, (struct sockaddr*)&address, sizeof(address)) < 0) {
        printf("Bind failed\n");
        return 1;
    }
    
    if (listen(server_fd, 10) < 0) {
        printf("Listen failed\n");
        return 1;
    }
    
    printf("=== NodePad Enhanced Backend Server ===\n");
    printf("Server running on http://localhost:%d\n", PORT);
    printf("New Features: Spell Check, Grammar Check, Focus Analytics\n");
    printf("Press Ctrl+C to stop\n\n");
    
    while (1) {
        int client_socket = accept(server_fd, NULL, NULL);
        if (client_socket < 0) continue;
        
        parse_request(client_socket);
        close(client_socket);
    }
    
#ifdef _WIN32
    WSACleanup();
#endif
    
    return 0;
}
