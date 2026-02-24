// Main App Entry
const app = document.getElementById('app');

const ROUTES = {
    LOGIN: 'login',
    HOME: 'home',
    QUIZ: 'quiz',
    RESULT: 'result',
    PROFILES: 'profiles',
    ADMIN: 'admin'
};

// Global State
let State = {
    view: ROUTES.LOGIN,
    username: null,
    xp: 0,
    hearts: 10,
    nextHeartRestoreTime: null,
    activeTopicId: null,
    topicProgress: {},
    isAdmin: false
};

// --- UI UTILS ---
window.UI = {
    showModal: ({ title, message, type = 'info', onConfirm }) => {
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';

        overlay.innerHTML = `
            <div class="modal-content animate-pop">
                <div class="modal-header">
                    <h3>${title || (type === 'error' ? 'Error' : 'Notification')}</h3>
                </div>
                <div class="modal-body">
                    <p>${message}</p>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-primary" id="modal-ok-btn">OK</button>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);

        // Trigger animation
        setTimeout(() => overlay.classList.add('active'), 10);

        const close = () => {
            overlay.classList.remove('active');
            setTimeout(() => overlay.remove(), 300);
            if (onConfirm) onConfirm();
        };

        overlay.querySelector('#modal-ok-btn').onclick = close;
        // Also close on background click
        overlay.onclick = (e) => {
            if (e.target === overlay) close();
        };
    },

    confirm: ({ title, message, onConfirm, onCancel }) => {
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';

        overlay.innerHTML = `
            <div class="modal-content animate-pop">
                <div class="modal-header">
                    <h3>${title || 'Confirm Action'}</h3>
                </div>
                <div class="modal-body">
                    <p>${message}</p>
                </div>
                <div class="modal-footer" style="gap: 12px;">
                    <button class="btn btn-secondary" id="modal-cancel-btn">CANCEL</button>
                    <button class="btn btn-primary" id="modal-confirm-btn">CONFIRM</button>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);
        setTimeout(() => overlay.classList.add('active'), 10);

        const close = () => {
            overlay.classList.remove('active');
            setTimeout(() => overlay.remove(), 300);
        };

        overlay.querySelector('#modal-confirm-btn').onclick = () => {
            close();
            if (onConfirm) onConfirm();
        };
        overlay.querySelector('#modal-cancel-btn').onclick = () => {
            close();
            if (onCancel) onCancel();
        };
    }
};

// --- INIT ---
const initApp = async () => {
    // Sync with server time
    await syncTime();

    // Always start at Profile Selection / Login
    // Check for existing session slightly differently: Maybe pre-load but don't auto-navigate?
    // User request: "login page is at the start whenever the app opens"

    // We can still get the active profile to highlight/select, but we don't call loadUser() immediately.
    State.view = ROUTES.LOGIN;
    render();

    // Hide Splash Screen after a delay to ensure branding is seen
    setTimeout(() => {
        const splash = document.getElementById('startup-screen');
        if (splash) {
            splash.classList.add('fade-out');
            // Remove from DOM after transition to avoid any clicks hitting it
            setTimeout(() => {
                if (splash.parentNode) splash.parentNode.removeChild(splash);
            }, 800);
        }
    }, 1500);
};

// --- SERVER TIME UTILS ---
let timeOffset = 0; // Local time - Server time

async function syncTime() {
    try {
        const start = Date.now();
        // Use a more reliable public time API
        const response = await fetch('https://worldtimeapi.org/api/timezone/Etc/UTC');
        const data = await response.json();
        const serverTime = new Date(data.datetime).getTime();
        const end = Date.now();
        const latency = (end - start) / 2;
        timeOffset = Date.now() - (serverTime + latency);
        console.log("Time synchronized. Offset:", timeOffset, "ms");
    } catch (e) {
        console.warn("Server time sync failed, falling back to local time.", e);
        timeOffset = 0;
    }
}

function getCurrentTime() {
    return Date.now() - timeOffset;
}

const HEART_REGEN_TIME = 20 * 60 * 1000; // 20 minutes

const loadUser = (profile) => {
    let currentHearts = profile.hearts;
    let nextHeartTime = profile.nextHeartRestoreTime ? new Date(profile.nextHeartRestoreTime).getTime() : null;

    // Check offline restoration
    if (currentHearts < 10 && nextHeartTime) {
        const now = getCurrentTime();
        while (now >= nextHeartTime && currentHearts < 10) {
            currentHearts++;
            if (currentHearts >= 10) {
                nextHeartTime = null;
                break;
            } else {
                nextHeartTime += HEART_REGEN_TIME;
            }
        }
    }

    State = {
        ...State,
        view: profile.role === 'admin' ? ROUTES.ADMIN : ROUTES.HOME,
        username: profile.name,
        studentId: profile.studentId,
        xp: profile.xp,
        hearts: currentHearts,
        nextHeartRestoreTime: nextHeartTime,
        topicProgress: profile.topicProgress || {},
        isAdmin: profile.role === 'admin'
    };

    if (currentHearts < 10) {
        startHeartTimer();
    }

    // Sync back if hearts were restored
    if (currentHearts !== profile.hearts) {
        syncState();
    }

    render();
};

const syncState = () => {
    if (State.studentId) {
        window.ProfileService.updateProgress(State.studentId, {
            xp: State.xp,
            hearts: State.hearts,
            nextHeartRestoreTime: State.nextHeartRestoreTime ? new Date(State.nextHeartRestoreTime).toISOString() : null,
            topicProgress: State.topicProgress
        });
    }
};

function render() {
    app.innerHTML = ''; // Clear

    // Header (Only show if logged in and NOT on login or profiles page)
    if (State.view !== ROUTES.LOGIN && State.view !== ROUTES.PROFILES) {
        const header = document.createElement('div');
        header.className = 'header-bar';

        if (State.isAdmin) {
            header.innerHTML = `
                <div class="stats-container">
                    <div class="stat-pill glass-pill accent-pill">ADMINISTRATOR</div>
                    <div class="stat-pill glass-pill" style="cursor:pointer; background:rgba(255, 50, 50, 0.2);" id="logout-btn">
                        🚪 Log Out
                    </div>
                </div>
            `;
        } else {
            header.innerHTML = `
                <div class="stats-container">
                    <div class="stat-pill glass-pill" id="heart-pill" style="cursor:pointer" title="Click to refill">
                        <span style="margin-right:8px">❤️</span> 
                        <span id="heart-count">${State.hearts}</span>
                        <span id="heart-timer" style="margin-left:8px; font-size:0.75rem; color:var(--text-muted); min-width: 40px;"></span>
                    </div>
                    <div class="stat-pill glass-pill accent-pill"><span style="margin-right:8px">⚡</span> ${State.xp} XP</div>
                    
                    <!-- Profile Menu -->
                    <div class="stat-pill glass-pill" style="cursor:pointer; margin-right: 8px;" id="profile-btn" title="Profile Details">
                         👤 ${State.username}
                    </div>

                    <!-- Logout Button -->
                    <div class="stat-pill glass-pill" style="cursor:pointer; background: rgba(255, 50, 50, 0.2); border: 1px solid rgba(255, 50, 50, 0.3);" id="logout-btn" title="Log Out">
                         🚪
                    </div>
                </div>
            `;
        }

        app.appendChild(header);

        // Bind Buttons
        setTimeout(() => {
            const logoutBtn = document.getElementById('logout-btn');
            if (logoutBtn) logoutBtn.onclick = () => {
                window.UI.confirm({
                    title: 'Log Out',
                    message: 'Are you sure you want to log out?',
                    onConfirm: () => {
                        State.username = null;
                        State.studentId = null;
                        State.xp = 0;
                        State.hearts = 10;
                        State.topicProgress = {};
                        State.isAdmin = false;
                        State.view = ROUTES.LOGIN;
                        render();
                    }
                });
            };

            if (!State.isAdmin) {
                // Profile Button -> Go to Stats Chart (Bypass Profile Manager)
                const profileBtn = document.getElementById('profile-btn');
                if (profileBtn) profileBtn.onclick = () => {
                    const profile = window.ProfileService.getActiveProfile();
                    if (profile && window.StatsChart) {
                        window.StatsChart({ stats: profile.stats });
                    } else {
                        window.UI.showModal({
                            title: 'No Stats',
                            message: 'Stats or activity data not available for this profile.',
                            type: 'error'
                        });
                    }
                };

                const heartPill = document.getElementById('heart-pill');
                if (heartPill) heartPill.onclick = () => {
                    window.UI.confirm({
                        title: 'Refill Hearts',
                        message: 'Refill hearts to MAX (10)?',
                        onConfirm: () => {
                            State.hearts = 10;
                            State.nextHeartRestoreTime = null;
                            syncState();
                            render();
                        }
                    });
                };
            }
        }, 0);
    }

    // View Content
    let component;
    switch (State.view) {
        case ROUTES.LOGIN:
            if (window.Login) {
                component = window.Login({
                    onLogin: (username, password) => {
                        const result = window.ProfileService.authenticate(username, password);
                        if (result.success) {
                            loadUser(result.profile);
                        } else {
                            window.UI.showModal({
                                title: 'Login Failed',
                                message: result.error,
                                type: 'error'
                            });
                        }
                    },
                    onRegister: (data) => {
                        const result = window.ProfileService.addProfile(data);
                        if (result.success) {
                            // Auto login after signup? Or ask to login?
                            // Let's auto-login for better UX
                            const auth = window.ProfileService.authenticate(data.username, data.password);
                            if (auth.success) loadUser(auth.profile);
                        } else {
                            window.UI.showModal({
                                title: 'Registration Failed',
                                message: result.error,
                                type: 'error'
                            });
                        }
                    }
                });
            }
            break;

        case ROUTES.HOME:
            if (window.Home) {
                component = window.Home({
                    topicProgress: State.topicProgress,
                    onStart: (topicId) => {
                        if (State.hearts <= 0) {
                            window.UI.showModal({
                                title: 'Out of Hearts',
                                message: 'You have no hearts left! Wait for them to restore or refill in the header.',
                                type: 'error'
                            });
                            return;
                        }
                        State.activeTopicId = topicId;
                        State.view = ROUTES.QUIZ;
                        render();
                    }
                });
            }
            break;

        case ROUTES.QUIZ:
            if (window.Quiz) {
                component = window.Quiz({
                    topicId: State.activeTopicId,
                    onComplete: (result) => {
                        // Result: { score, correctCount, totalQuestions, timeSpent }
                        let earnedScore = 0;
                        let passed = false;
                        let timeSpent = result.timeSpent || 0;

                        const percentage = (result.correctCount / result.totalQuestions) * 100;
                        if (percentage >= 80) {
                            passed = true;
                        }

                        // Always award XP for correct answers (1 XP per correct answer)
                        // This ensures XP reflects number of correctly answered questions even if failed
                        earnedScore = result.score;

                        // Update Global XP
                        State.xp += earnedScore;

                        // Update Local Topic Progress
                        if (!State.topicProgress[State.activeTopicId]) {
                            State.topicProgress[State.activeTopicId] = { xp: 0 };
                        }
                        State.topicProgress[State.activeTopicId].xp += earnedScore;

                        // Update Stats via Service (Correct + Total + Time + XP)
                        window.ProfileService.updateStats(
                            State.studentId,
                            State.activeTopicId,
                            result.correctCount,
                            result.totalQuestions,
                            timeSpent,
                            earnedScore
                        );

                        if (passed) {
                            // Logic for passing
                        } else {
                            // Failed: Deduct Heart
                            if (State.hearts > 0) {
                                State.hearts--;
                                // If this is the first heart lost, set the timer
                                if (!State.nextHeartRestoreTime) {
                                    State.nextHeartRestoreTime = getCurrentTime() + HEART_REGEN_TIME;
                                }
                                startHeartTimer();
                            }
                        }

                        syncState(); // Save basic state
                        State.view = ROUTES.HOME;
                        render();
                    },
                    onExit: () => {
                        State.view = ROUTES.HOME;
                        render();
                    }
                });
            }
            break;
        case ROUTES.PROFILES:
            if (window.ProfileManager) {
                component = window.ProfileManager({
                    onBack: () => {
                        if (State.studentId) {
                            State.view = ROUTES.HOME;
                            render();
                        } else {
                            window.UI.showModal({
                                title: 'No Profile',
                                message: 'Please select or create a profile first.',
                                type: 'error'
                            });
                        }
                    },
                    onProfileSwitched: () => {
                        const profile = window.ProfileService.getActiveProfile();
                        if (profile) {
                            loadUser(profile);
                        }
                    }
                });
            }
            break;

        case ROUTES.ADMIN:
            if (window.AdminDashboard) {
                component = window.AdminDashboard({});
            }
            break;
    }

    if (component) app.appendChild(component);
}

// Heart Timer Logic
let heartInterval = null;

function startHeartTimer() {
    if (heartInterval) clearInterval(heartInterval);

    const updateTimerDisplay = () => {
        const timerEl = document.getElementById('heart-timer');
        const countEl = document.getElementById('heart-count');

        if (State.hearts >= 10) {
            State.nextHeartRestoreTime = null;
            if (timerEl) timerEl.textContent = '';
            clearInterval(heartInterval);
            heartInterval = null;
            syncState();
            return;
        }

        if (!State.nextHeartRestoreTime) {
            State.nextHeartRestoreTime = getCurrentTime() + HEART_REGEN_TIME;
            syncState();
        }

        const now = getCurrentTime();
        const diff = State.nextHeartRestoreTime - now;

        if (diff <= 0) {
            // Restore Heart
            State.hearts++;
            if (countEl) countEl.textContent = State.hearts;

            if (State.hearts >= 10) {
                State.nextHeartRestoreTime = null;
                if (timerEl) timerEl.textContent = '';
                clearInterval(heartInterval);
                heartInterval = null;
            } else {
                // Sequential: Start next heart timer
                State.nextHeartRestoreTime += HEART_REGEN_TIME;
            }
            syncState();
        } else {
            // Update Countdown (MM:SS)
            if (timerEl) {
                const totalSeconds = Math.floor(diff / 1000);
                const m = Math.floor(totalSeconds / 60);
                const s = totalSeconds % 60;
                timerEl.textContent = `${m}:${s.toString().padStart(2, '0')}`;
            }
        }
    };

    heartInterval = setInterval(updateTimerDisplay, 1000);
    updateTimerDisplay(); // Immediate run
}

// Initial Boot
if (window.DataService && window.DataService.init) {
    window.DataService.init().then(() => {
        initApp();
    });
} else {
    initApp();
}
