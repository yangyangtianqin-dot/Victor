window.Home = function ({ onStart, topicProgress }) {
    // 1. Main Container
    const container = document.createElement('div');
    container.className = 'dashboard-container animate-fade-in';

    // 2. Header Section
    const header = document.createElement('div');
    header.className = 'dashboard-header';
    header.innerHTML = `
        <h1 class="brand-title">Circuitly</h1>
        <p class="brand-subtitle">Master the Circuit. Rule the Grid.</p>
    `;
    container.appendChild(header);

    // 3. Import / Admin Tools (Subtle, top right or bottom? Let's keep it at bottom for now, or maybe a small icon row)
    // For now, let's keep the main focus on content.

    // 4. Topics Grid
    const topics = window.DataService.getTopics();

    const grid = document.createElement('div');
    grid.className = 'topic-grid';

    topics.forEach(topic => {
        // Card
        const card = document.createElement('div');
        card.className = 'card-glass';

        // Header (Title)
        const title = document.createElement('h3');
        title.style.fontSize = '1.25rem';
        title.style.marginBottom = '8px';
        title.style.fontWeight = '700';
        title.textContent = topic.name;
        card.appendChild(title);

        // Subtitle / ID
        const sub = document.createElement('div');
        sub.style.fontSize = '0.85rem';
        sub.style.color = 'var(--text-muted)';
        sub.style.marginBottom = '16px';
        sub.textContent = `Module ${topic.id}`;
        card.appendChild(sub);

        // Progress Section (Bayesian Smoothing)
        const profile = window.ProfileService.getActiveProfile();
        const globalStats = profile ? profile.stats : null;
        const topicStats = (globalStats && globalStats[topic.id]) ? globalStats[topic.id] : { correctCount: 0, totalAttempts: 0 };

        const k = 5;
        const attempts = topicStats.totalAttempts || 0;
        const correct = topicStats.correctCount || 0;

        let progressPercentage = 0;
        if (attempts > 0) {
            const safeAttempts = Math.max(attempts, correct);
            const bayesianScore = (correct + k) / (safeAttempts + (2 * k));
            progressPercentage = Math.min(100, Math.round(bayesianScore * 100));
        }

        const progressInfo = document.createElement('div');
        progressInfo.style.display = 'flex';
        progressInfo.style.justifyContent = 'space-between';
        progressInfo.style.fontSize = '0.8rem';
        progressInfo.style.marginBottom = '6px';
        progressInfo.style.color = '#cbd5e1';
        progressInfo.innerHTML = `
            <span>Proficiency</span>
            <span style="color:var(--accent)">${progressPercentage}%</span>
        `;
        card.appendChild(progressInfo);

        const rail = document.createElement('div');
        rail.className = 'progress-rail';
        const fill = document.createElement('div');
        fill.className = 'progress-fill';
        fill.style.width = `${progressPercentage}%`;
        rail.appendChild(fill);
        card.appendChild(rail);

        // Action Button
        const btn = document.createElement('button');
        btn.className = 'btn-glass-action';
        btn.textContent = 'Play Now';
        btn.onclick = () => onStart(topic.id);
        card.appendChild(btn);

        grid.appendChild(card);
    });

    container.appendChild(grid);

    // 5. Admin / Footer Section (Restored functionality but styled)
    const footer = document.createElement('div');
    footer.style.marginTop = '60px';
    footer.style.textAlign = 'center';
    footer.style.borderTop = '1px solid var(--surface-border)';
    footer.style.paddingTop = '20px';

    const importInput = document.createElement('input');
    importInput.type = 'file';
    importInput.accept = '.csv';
    importInput.style.display = 'none';
    importInput.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            const result = window.DataService.importCSV(event.target.result);
            if (result.success) {
                window.UI.showModal({
                    title: 'Load Successful',
                    message: `Success! Loaded ${result.count} questions.`,
                    type: 'info'
                });
                location.reload();
            } else {
                window.UI.showModal({
                    title: 'Load Error',
                    message: `Error: ${result.error}`,
                    type: 'error'
                });
            }
        };
        reader.readAsText(file);
    };

    const importBtn = document.createElement('button');
    importBtn.className = 'btn btn-secondary';
    importBtn.style.fontSize = '0.85rem';
    importBtn.style.padding = '8px 16px';
    importBtn.style.marginRight = '8px';
    importBtn.textContent = 'Import CSV';
    importBtn.onclick = () => importInput.click();

    const resetBtn = document.createElement('button');
    resetBtn.className = 'btn btn-secondary';
    resetBtn.style.fontSize = '0.85rem';
    resetBtn.style.padding = '8px 16px';
    resetBtn.textContent = 'Reset Data';
    resetBtn.onclick = () => {
        window.UI.confirm({
            title: 'Factory Reset?',
            message: 'Are you sure you want to reset ALL data, including profiles, progress, and hearts? This action is permanent.',
            onConfirm: () => {
                console.log("User confirmed Factory Reset.");
                // 1. Clear Question Bank override (if any)
                window.DataService.resetToDefault();
                // 2. Clear all profiles, stats, and session data
                if (window.ProfileService && window.ProfileService.clearAllData) {
                    window.ProfileService.clearAllData();
                }

                // Short delay to ensure logs are processed before reload
                setTimeout(() => {
                    location.reload();
                }, 500);
            }
        });
    };

    footer.appendChild(importInput);
    footer.appendChild(importBtn);
    footer.appendChild(resetBtn);
    container.appendChild(footer);

    return container;
};
