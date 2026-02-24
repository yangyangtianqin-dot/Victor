// ==========================================
// HOW TO ADD NEW QUESTIONS
// ==========================================
// 1. Scroll down to "RAW_DATA".
// 2. Copy an existing line (everything between { and },).
// 3. Paste it on a new line.
// 4. Update the "topicId" to match the topic you want (see TOPICS list below).
//    - 1: Fundamentals
//    - 2: Energy Storage
//    - ... etc
// 5. Change the "question", "optionA", "optionB", "optionC", and "answer".
// 6. Save this file and reload index.html.

// MASTER DATA "SHEET"
// topicId must match the TOPICS list below.

const TOPICS = [
    { id: 1, name: "Fundamentals & Theorems" },
    { id: 2, name: "Energy Storage Elements" },
    { id: 3, name: "Transient & Steady-State" },
    { id: 4, name: "Ideal Op-Amps" },
    { id: 5, name: "Laplace Transforms" },
    { id: 6, name: "Network Functions" },
    { id: 7, name: "DC vs. AC" },
    { id: 8, name: "Three-Phase Circuits" }
];

const STORAGE_KEY = 'circuitly_data';

// Data Service
window.DataService = {
    questions: [], // In-memory store

    getTopics: () => TOPICS,

    // Initialize: Fetch CSV
    init: async () => {
        try {
            const response = await fetch('questions/QuestionBank.csv');
            if (!response.ok) throw new Error('Failed to load Question Bank CSV');
            const text = await response.text();
            window.DataService.questions = window.DataService.parseCSV(text);
            console.log(`Loaded ${window.DataService.questions.length} questions from CSV.`);
        } catch (e) {
            console.log("CSV load failed (likely local file:// protocol). Switching to embedded data fallback.");
            if (window.QuestionBankData) {
                window.DataService.questions = window.DataService.parseCSV(window.QuestionBankData);
                console.log(`Loaded ${window.DataService.questions.length} questions from Embedded Data.`);
            } else {
                // Fallback if even embedded data is missing
                window.DataService.questions = [
                    { id: 991, topicId: 1, question: "Critical Error: Data Missing.", optionA: "OK", optionB: "Retry", optionC: "Help", answer: "OK", explanation: "Please check QuestionBankData.js." }
                ];
            }
        }
    },

    // Simple CSV Parser
    parseCSV: (text) => {
        const lines = text.split('\n').filter(l => l.trim());
        if (lines.length < 2) return [];
        const headers = lines[0].split(',').map(h => h.trim());

        return lines.slice(1).map(line => {
            const values = [];
            let inQuote = false;
            let current = '';
            for (let i = 0; i < line.length; i++) {
                const char = line[i];
                if (char === '"' && line[i + 1] === '"') { // Handle escaped double quotes ""
                    current += '"';
                    i++;
                } else if (char === '"') { // Toggle inQuote state
                    inQuote = !inQuote;
                } else if (char === ',' && !inQuote) { // Split on comma outside quotes
                    values.push(current.trim());
                    current = '';
                } else { // Add character to current value
                    current += char;
                }
            }
            values.push(current.trim()); // Add the last value

            const row = {};
            headers.forEach((h, i) => {
                let val = values[i] || '';
                // Remove leading/trailing quotes if present
                if (val.startsWith('"') && val.endsWith('"')) {
                    val = val.slice(1, -1);
                }
                row[h] = val;
            });

            // Map types and structure
            return {
                id: Number(row.id),
                topicId: Number(row.topicId),
                difficulty: Number(row.difficulty) || 1, // Default to 1 (Easy)
                question: row.question,
                optionA: row.optionA,
                optionB: row.optionB,
                optionC: row.optionC,
                answer: row.answer,
                image: row.image || null,
                explanation: row.explanation || null
            };
        });
    },

    getQuestions: (topicId) => {
        // Helper to shuffle array (Fisher-Yates)
        const shuffle = (array) => {
            for (let i = array.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [array[i], array[j]] = [array[j], array[i]];
            }
            return array;
        };

        let qs = window.DataService.questions;

        // Filter by topic
        let questions = qs.filter(q => q.topicId === Number(topicId));

        const MAX_QUESTIONS = 15;

        // NEW: Difficulty Progression Logic
        // 1. Group questions by difficulty
        const easy = shuffle(questions.filter(q => q.difficulty === 1));
        const medium = shuffle(questions.filter(q => q.difficulty === 2));
        const hard = shuffle(questions.filter(q => q.difficulty === 3));

        // 2. Select a balanced subset (e.g. 5 of each if available)
        // If not enough Hard/Medium, fill with Easy
        let selected = [];
        const perTier = Math.ceil(MAX_QUESTIONS / 3);

        selected = selected.concat(easy.slice(0, perTier));
        selected = selected.concat(medium.slice(0, perTier));
        selected = selected.concat(hard.slice(0, perTier));

        // If we need more (unlikely with theory questions), fill from what's left
        if (selected.length < MAX_QUESTIONS) {
            const allRemaining = shuffle(questions.filter(q => !selected.includes(q)));
            selected = selected.concat(allRemaining.slice(0, MAX_QUESTIONS - selected.length));
        }

        // 3. SORT by difficulty to ensure Easy -> Difficult progression
        selected.sort((a, b) => a.difficulty - b.difficulty);

        // Map to standard format
        const finalQs = selected.map(row => ({
            id: row.id,
            prompt: row.question,
            options: [row.optionA, row.optionB, row.optionC],
            correctAnswer: row.answer,
            image: row.image || null,
            explanation: row.explanation || null,
            difficulty: row.difficulty // Keep for UI if needed
        }));

        // Special handling for Topic 8 (Three Phase) which uses a generator
        if (Number(topicId) === 8 && window.ThreePhaseCircuitGenerator) {
            // Topic 8 currently has its own mixed logic which we've mostly superseded here.
            // But let's keep it somewhat similar for that specific topic if needed.
            // For now, the new logic above is more robust for ALL topics.
        }

        return finalQs;
    },

    // Adaptive Helpers
    getTheoryQuestion: (topicId) => {
        let theoryQs = [];
        if (window.DataService.questions) {
            theoryQs = window.DataService.questions.filter(d => d.topicId === Number(topicId));
        }

        if (theoryQs.length === 0) return null;

        const row = theoryQs[Math.floor(Math.random() * theoryQs.length)];
        return {
            id: row.id,
            prompt: row.question,
            options: [row.optionA, row.optionB, row.optionC],
            correctAnswer: row.answer,
            image: null,
            explanation: row.explanation
        };
    },

    getCircuitQuestion: (topicId) => {
        if (Number(topicId) === 8 && window.ThreePhaseCircuitGenerator) {
            return window.ThreePhaseCircuitGenerator.generate();
        }
        return null;
    },

    importCSV: (csvText) => {
        try {
            const lines = csvText.split('\n');
            const headers = lines[0].split(',').map(h => h.trim());

            const results = [];

            for (let i = 1; i < lines.length; i++) {
                if (!lines[i].trim()) continue;

                // Simple regex to handle commas inside quotes would be better, 
                // but for simple Excel CSV export this split is standard for browser-based simple tools.
                // Assuming standard CSV without escaped commas for this MVP.
                const currentline = lines[i].split(',');

                if (currentline.length < 9) continue; // Updated to expect 9 columns (0-8)

                const obj = {};
                obj.id = currentline[0].trim();
                obj.topicId = Number(currentline[1].trim());
                obj.question = currentline[2].trim();
                obj.optionA = currentline[3].trim();
                obj.optionB = currentline[4].trim();
                obj.optionC = currentline[5].trim();
                obj.answer = currentline[6].trim();
                // Column 8 is image (index 7)
                if (currentline[7] && currentline[7].trim() !== '') {
                    obj.image = currentline[7].trim();
                } else {
                    obj.image = null;
                }
                // Column 9 is explanation (index 8)
                if (currentline[8] && currentline[8].trim() !== '') {
                    obj.explanation = currentline[8].trim();
                } else {
                    obj.explanation = null;
                }

                results.push(obj);
            }

            if (results.length > 0) {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(results));
                return { success: true, count: results.length };
            } else {
                return { success: false, error: "No valid rows found" };
            }
        } catch (e) {
            return { success: false, error: e.message };
        }
    },

    resetToDefault: () => {
        localStorage.removeItem(STORAGE_KEY);
    }
};
