window.ProfileService = {
    STORAGE_KEY: 'circuitly_profiles',
    ACTIVE_KEY: 'circuitly_active_profile',
    profiles: [],
    activeProfileId: null,

    init: function () {
        const stored = localStorage.getItem(this.STORAGE_KEY);
        if (stored) {
            try {
                this.profiles = JSON.parse(stored);
                // Multi-profile Migration/Validation
                let changed = false;
                this.profiles.forEach(p => {
                    if (this.validateAndMigrateProfile(p)) {
                        changed = true;
                    }
                });
                if (changed) this.save();
            } catch (e) {
                console.error("Failed to parse profiles", e);
                this.profiles = [];
            }
        }

        const active = localStorage.getItem(this.ACTIVE_KEY);
        if (active) {
            this.activeProfileId = active;
        }
    },

    // Global Integrity Fix: Ensures correctCount <= totalAttempts
    validateAndMigrateProfile: function (profile) {
        let modified = false;
        if (!profile.stats) return false;

        Object.keys(profile.stats).forEach(topicId => {
            const s = profile.stats[topicId];

            // 1. Initialize missing fields from legacy data
            if (s.correctCount === undefined) {
                s.correctCount = s.xp || 0;
                modified = true;
            }
            if (s.totalAttempts === undefined) {
                const legacyAttempts = s.attempts || 0;
                s.totalAttempts = Math.max(legacyAttempts, s.correctCount);
                modified = true;
            }

            // 2. Final Integrity Guard: Caps score at 100%
            if (s.correctCount > s.totalAttempts) {
                s.totalAttempts = s.correctCount;
                modified = true;
            }
        });

        return modified;
    },

    getProfiles: function () {
        return this.profiles;
    },

    getActiveProfile: function () {
        if (!this.activeProfileId) return null;
        return this.profiles.find(p => p.studentId === this.activeProfileId);
    },

    setActiveProfile: function (studentId) {
        this.activeProfileId = studentId;
        localStorage.setItem(this.ACTIVE_KEY, studentId);
    },

    addProfile: function (profile) {
        // Validation
        if (!profile.name || !profile.studentId || !profile.username || !profile.password) {
            return { success: false, error: "All fields are required (Name, ID, Username, Password)." };
        }

        // Check for duplicate ID
        if (this.profiles.some(p => p.studentId === profile.studentId)) {
            return { success: false, error: "Student ID already exists." };
        }

        // Check for duplicate Username
        if (this.profiles.some(p => p.username === profile.username)) {
            return { success: false, error: "Username already taken." };
        }

        const newProfile = {
            ...profile,
            createdAt: new Date().toISOString(),
            // Default App State
            xp: 0,
            hearts: 10,
            nextHeartRestoreTime: null,
            topicProgress: {},
            stats: {}
        };

        this.profiles.push(newProfile);
        this.save();
        return { success: true };
    },

    authenticate: function (username, password) {
        // Admin Backdoor
        if (username === 'admin' && password === 'admin') {
            return {
                success: true,
                profile: {
                    name: 'Administrator',
                    studentId: 'ADMIN',
                    role: 'admin',
                    xp: 0,
                    hearts: 999
                }
            };
        }

        const profile = this.profiles.find(p => p.username === username && p.password === password);
        if (profile) {
            this.setActiveProfile(profile.studentId);
            return { success: true, profile };
        }
        return { success: false, error: "Invalid username or password." };
    },

    deleteProfile: function (studentId) {
        this.profiles = this.profiles.filter(p => p.studentId !== studentId);
        if (this.activeProfileId === studentId) {
            this.activeProfileId = null;
            localStorage.removeItem(this.ACTIVE_KEY);
        }
        this.save();
    },

    resetProfile: function (studentId) {
        const profile = this.profiles.find(p => p.studentId === studentId);
        if (profile) {
            profile.xp = 0;
            profile.hearts = 10;
            profile.nextHeartRestoreTime = null;
            profile.lastActive = new Date().toISOString();
            this.save();
        }
    },

    // Generic Progress Update
    updateProgress: function (studentId, data) {
        const profile = this.profiles.find(p => p.studentId === studentId);
        if (profile) {
            // Merge data (xp, hearts, topicProgress)
            if (data.xp !== undefined) profile.xp = data.xp;
            if (data.hearts !== undefined) profile.hearts = data.hearts;
            if (data.nextHeartRestoreTime !== undefined) profile.nextHeartRestoreTime = data.nextHeartRestoreTime;
            if (data.topicProgress !== undefined) profile.topicProgress = data.topicProgress;

            profile.lastActive = new Date().toISOString();
            this.save();
        }
    },

    updateStats: function (studentId, topicId, correctAdded, totalAdded, timeAdded = 0, xpAdded = 0) {
        const profile = this.profiles.find(p => p.studentId === studentId);
        if (profile) {
            if (!profile.stats) profile.stats = {};
            if (!profile.stats[topicId]) {
                profile.stats[topicId] = { correctCount: 0, totalAttempts: 0, time: 0, xp: 0 };
            }

            // Migration/Initialization for new fields if they don't exist
            if (profile.stats[topicId].correctCount === undefined) {
                profile.stats[topicId].correctCount = profile.stats[topicId].xp || 0;
            }
            if (profile.stats[topicId].totalAttempts === undefined) {
                // Ensure attempts is at least equal to correct count for data integrity
                const legacyAttempts = profile.stats[topicId].attempts || 0;
                profile.stats[topicId].totalAttempts = Math.max(legacyAttempts, profile.stats[topicId].correctCount);
            }

            // Safeguard: Ensure we don't add more correct answers than total attempts
            const totalToAdd = Math.max(correctAdded, totalAdded);

            profile.stats[topicId].correctCount += correctAdded;
            profile.stats[topicId].totalAttempts += totalToAdd;

            if (timeAdded) {
                profile.stats[topicId].time = (profile.stats[topicId].time || 0) + timeAdded;
            }
            if (xpAdded) {
                profile.stats[topicId].xp = (profile.stats[topicId].xp || 0) + xpAdded;
            }

            // Final Integrity Check: correctCount should never exceed totalAttempts
            if (profile.stats[topicId].correctCount > profile.stats[topicId].totalAttempts) {
                profile.stats[topicId].totalAttempts = profile.stats[topicId].correctCount;
            }

            // Also update timestamp
            profile.lastActive = new Date().toISOString();
            this.save();
        }
    },

    save: function () {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.profiles));
    },

    exportToExcel: function () {
        if (!window.XLSX) {
            window.UI.showModal({
                title: 'Library Missing',
                message: 'Excel export library (SheetJS) is not loaded.',
                type: 'error'
            });
            return;
        }

        if (this.profiles.length === 0) {
            window.UI.showModal({
                title: 'Export Failed',
                message: 'No player profiles available to export.',
                type: 'info'
            });
            return;
        }

        // 1. Convert data to worksheet
        // Format data for nice columns
        const dataForSheet = this.profiles.map(p => ({
            "Student Name": p.name,
            "Student ID": p.studentId,
            "Class/Group": p.classGroup || "N/A",
            "Date Added": new Date(p.createdAt).toLocaleDateString() + ' ' + new Date(p.createdAt).toLocaleTimeString()
        }));

        const ws = XLSX.utils.json_to_sheet(dataForSheet);

        // 2. Create workbook and add the worksheet
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Profiles");

        // 3. Generate file and trigger download
        const dateStr = new Date().toISOString().slice(0, 10);
        XLSX.writeFile(wb, `PlayerProfiles_${dateStr}.xlsx`);
    },

    clearAllData: function () {
        console.log("--- FACTORY RESET INITIATED ---");

        // Log state BEFORE reset
        const keysBefore = Object.keys(localStorage).filter(k => k.startsWith('circuitly_'));
        console.log("BEFORE RESET - LocalStorage Keys:", keysBefore);
        keysBefore.forEach(k => {
            console.log(`Key: ${k}, Value Size: ${localStorage.getItem(k).length} bytes`);
        });

        // Precise removal of all circuitly_ related data
        keysBefore.forEach(k => localStorage.removeItem(k));

        // Reset internal state
        this.profiles = [];
        this.activeProfileId = null;

        // Log state AFTER reset
        const keysAfter = Object.keys(localStorage).filter(k => k.startsWith('circuitly_'));
        console.log("AFTER RESET - LocalStorage Keys:", keysAfter);
        console.log("--- RESET COMPLETE ---");
    }
};

// Auto-init on load
window.ProfileService.init();
