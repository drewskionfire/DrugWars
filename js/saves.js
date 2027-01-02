function getSaveSnapshot() {
    return {
        version: SAVE_VERSION,
        savedAt: Date.now(),
        mode: state.mode,
        dailyDate: state.dailyDate,
        dailyRngState: state.dailyRngState,
        day: state.day,
        maxDays: state.maxDays,
        location: state.location,
        cash: state.cash,
        debt: state.debt,
        loanLimit: state.loanLimit,
        bank: state.bank,
        health: state.health,
        maxHealth: state.maxHealth,
        hasArmor: state.hasArmor,
        weapon: state.weapon,
        coatMax: state.coatMax,
        inventory: { ...state.inventory },
        purchasedInventory: { ...state.purchasedInventory },
        cityInventory: state.cityInventory,
        locationPrices: state.locationPrices,
        priceNotebook: Object.fromEntries(Object.entries(state.priceNotebook).map(([loc, entry]) => [loc, { day: entry.day, prices: { ...entry.prices }, sellPrices: { ...entry.sellPrices }, sellPricesBase: entry.sellPricesBase === true }])),
        priceWatch: (state.priceWatch || []).map(watch => ({ drugId: watch.drugId, city: watch.city, target: watch.target, metDay: watch.metDay ?? null })),
        heat: createHeatSnapshot(),
        reputation: { ...state.reputation },
        favors: { ...state.favors },
        high: state.high ? { ...state.high } : null,
        sellHighLockedCities: Array.isArray(state.sellHighLockedCities) ? [...state.sellHighLockedCities] : [],
        comeDown: state.comeDown,
        addictiveStreak: state.addictiveStreak ? { ...state.addictiveStreak } : null,
        addiction: state.addiction ? { ...state.addiction } : null,
        shotWound: state.shotWound === true,
        dangerSaleUsed: state.dangerSaleUsed === true,
        respect: state.respect,
        scentSpray: state.scentSpray,
        costBasis: { ...state.costBasis },
        guide: state.guide ? { ...state.guide } : null,
        tutorial: state.tutorial ? { ...state.tutorial } : null,
        job: state.job ? {
            index: state.job.index,
            ...(state.job.favor ? { favor: state.job.factionState } : {}),
            progress: state.job.progress,
            deadlineDay: state.job.deadlineDay,
            destination: state.job.type === 'deliver' ? state.job.destination : null,
            amount: state.job.type === 'pay' ? state.job.amount : null
        } : null,
        jobIndex: state.jobIndex,
        eventIndex: state.currentEvent ? EVENTS.indexOf(state.currentEvent) : null,
        coal: state.coal === true,
        santaClaim: state.santaClaim || null,
        newYearClaim: state.newYearClaim || null,
        newYearClaimed: state.newYearClaimed === true,
        newYearPrize: state.newYearPrize || null,
        rumors: (state.rumors || []).map(rumor => ({ drugId: rumor.drugId, city: rumor.city, kind: rumor.kind })),
        eventLog: (state.eventLog || []).map(entry => ({ day: entry.day, msg: entry.msg, drug: entry.drug, factor: entry.factor })),
        pendingArrival: state.pendingArrival ? { ...state.pendingArrival } : null,
        runStats: state.runStats ? {
            bestSale: state.runStats.bestSale,
            salesProfit: state.runStats.salesProfit,
            finesPaid: state.runStats.finesPaid,
            cities: [...state.runStats.cities],
            policeWins: state.runStats.policeWins,
            factionWins: state.runStats.factionWins
        } : null
    };
}

const SAVE_FAILED_MESSAGE = 'SAVE FAILED - browser storage is full or blocked. Progress is not being saved. Free up space or allow site data.';
// Repeat the warning at most once a minute while saves keep failing, so a
// heartbeat save does not show the message every few seconds.
const SAVE_FAILED_WARNING_REPEAT_MS = 60000;
let saveFailedWarnedAt = null;

function warnSaveFailed() {
    const now = Date.now();
    if (saveFailedWarnedAt !== null && now - saveFailedWarnedAt < SAVE_FAILED_WARNING_REPEAT_MS) return;
    saveFailedWarnedAt = now;
    showGameMessage(SAVE_FAILED_MESSAGE, 'danger');
}

function saveGame({ skipBackup = false } = {}) {
    let saved = false;
    try {
        const newSave = JSON.stringify(getSaveSnapshot());
        const currentSave = localStorage.getItem(SAVE_STORAGE_KEY);
        // Keep one automatic backup of the last saved run. Only update it when
        // the save really changes, so an unchanged save does not wipe the older
        // backup. The backup is the previous good save. A background heartbeat
        // save passes skipBackup so it does not replace the backup. Never copy
        // an unreadable save into the backup, or the last good backup is lost.
        if (!skipBackup && currentSave !== null && currentSave !== newSave) {
            if (parseSavedGame(currentSave)) {
                try {
                    localStorage.setItem(SAVE_BACKUP_STORAGE_KEY, currentSave);
                } catch {}
            }
            // Before a save format change, keep the old raw save as a restore point.
            try {
                const parsedSave = JSON.parse(currentSave);
                if (parsedSave && parsedSave.version !== SAVE_VERSION) {
                    localStorage.setItem(SAVE_RESTORE_POINT_STORAGE_KEY, currentSave);
                }
            } catch {}
        }
        localStorage.setItem(SAVE_STORAGE_KEY, newSave);
        saved = true;
    } catch {}
    if (saved) {
        // A good save clears the warning streak, so the next failure warns again.
        saveFailedWarnedAt = null;
    } else {
        warnSaveFailed();
    }
}

function clearSavedGame() {
    try {
        localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {}
}

function getScoreRank(totalScore) {
    if (totalScore < 0) return "IN DEBT TO THE MOB";
    if (totalScore > 1000000) return "FLORIDA KINGPIN 👑";
    if (totalScore > 250000) return "MAJOR DISTRIBUTOR 💰";
    if (totalScore > 50000) return "SYNDICATE BOSS";
    if (totalScore > 10000) return "CORNER BOSS";
    return "STREET HUSTLER";
}

function getRunResultLabel(result) {
    if (result === 'survived') return 'Survived 30 days';
    if (result === 'retired') return 'Retired';
    if (result === 'faction') return 'Killed by faction';
    if (result === 'addiction') return 'Died of addiction';
    return 'Killed by police';
}

function isValidRunRecord(run) {
    if (!run || typeof run !== 'object' || Array.isArray(run)) return false;
    if (!Number.isInteger(run.score)) return false;
    if (!Number.isInteger(run.day) || run.day < 1) return false;
    if (run.mode !== undefined && !RUN_MODES[run.mode]) return false;
    if (!Number.isInteger(run.respect) || run.respect < 0) return false;
    if (!['survived', 'police', 'faction', 'retired', 'addiction'].includes(run.result)) return false;
    if (!LOCATION_NAMES.includes(run.location)) return false;
    if (typeof run.playedAt !== 'number' || !Number.isFinite(run.playedAt) || run.playedAt <= 0) return false;
    return true;
}

function createEmptyBestScores() {
    return Object.fromEntries(Object.keys(RUN_MODES).map(modeId => [modeId, null]));
}

function normalizeRunHistory(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const isLegacy = data.version === 1;
    if (!isLegacy && data.version !== RUN_HISTORY_VERSION) return null;
    const runs = Array.isArray(data.runs)
        ? data.runs.filter(isValidRunRecord).slice(0, RUN_HISTORY_LIMIT).map(run => ({ ...run, mode: run.mode || DEFAULT_RUN_MODE }))
        : [];
    const bestScores = createEmptyBestScores();
    if (!isLegacy && data.bestScores && typeof data.bestScores === 'object' && !Array.isArray(data.bestScores)) {
        for (const modeId of Object.keys(bestScores)) {
            if (Number.isInteger(data.bestScores[modeId])) bestScores[modeId] = data.bestScores[modeId];
        }
    }
    // A run only counts toward the best of its own mode, so Free Play never changes a 30-day best.
    for (const run of runs) {
        const best = bestScores[run.mode];
        if (best === null || run.score > best) bestScores[run.mode] = run.score;
    }
    if (isLegacy && Number.isInteger(data.bestScore)) {
        // The old shared best belongs to a 30-day mode unless a recorded Free Play run reached it.
        const freePlayReachedIt = runs.some(run => run.mode === 'freeplay' && run.score >= data.bestScore);
        if (!freePlayReachedIt) {
            const modesWithRuns = new Set(runs.map(run => run.mode));
            const target = NEW_RUN_MODES.find(modeId => modesWithRuns.has(modeId)) || DEFAULT_RUN_MODE;
            if (bestScores[target] === null || data.bestScore > bestScores[target]) bestScores[target] = data.bestScore;
        }
    }
    return { bestScores, runs };
}

function loadRunHistory() {
    const empty = { bestScores: createEmptyBestScores(), runs: [] };
    let raw = null;
    try {
        raw = localStorage.getItem(RUN_HISTORY_STORAGE_KEY);
    } catch {
        return empty;
    }
    if (!raw) return empty;
    let data;
    try {
        data = JSON.parse(raw);
    } catch {
        return empty;
    }
    return normalizeRunHistory(data) || empty;
}

function saveRunHistory(history) {
    try {
        localStorage.setItem(RUN_HISTORY_STORAGE_KEY, JSON.stringify({
            version: RUN_HISTORY_VERSION,
            bestScores: history.bestScores,
            runs: history.runs
        }));
    } catch {}
}

function recordRun(score, result) {
    const history = loadRunHistory();
    const modeId = getRunMode().id;
    const bestScores = { ...history.bestScores };
    const previousBest = bestScores[modeId] ?? null;
    const isNewBest = previousBest === null || score > previousBest;
    if (isNewBest) bestScores[modeId] = score;
    const run = {
        score,
        mode: modeId,
        day: hasDayLimit() ? Math.min(state.day, state.maxDays) : state.day,
        respect: state.respect,
        result,
        location: state.location,
        playedAt: Date.now()
    };
    const next = {
        bestScores,
        runs: [run, ...history.runs].slice(0, RUN_HISTORY_LIMIT)
    };
    saveRunHistory(next);
    recordCareerRun(run);
    return { ...next, mode: modeId, bestScore: bestScores[modeId], isNewBest };
}

function createEmptyCareerData() {
    return {
        version: CAREER_VERSION,
        stats: {
            runsPlayed: 0,
            totalProfit: 0,
            bestSale: 0,
            biggestFine: 0,
            citiesVisited: []
        },
        badges: {}
    };
}

function normalizeCareerData(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    if (data.version !== CAREER_VERSION) return null;
    const stats = data.stats && typeof data.stats === 'object' && !Array.isArray(data.stats) ? data.stats : {};
    const isCount = value => Number.isInteger(value) && value >= 0;
    const career = createEmptyCareerData();
    if (isCount(stats.runsPlayed)) career.stats.runsPlayed = stats.runsPlayed;
    if (isCount(stats.totalProfit)) career.stats.totalProfit = stats.totalProfit;
    if (isCount(stats.bestSale)) career.stats.bestSale = stats.bestSale;
    if (isCount(stats.biggestFine)) career.stats.biggestFine = stats.biggestFine;
    if (Array.isArray(stats.citiesVisited)) {
        career.stats.citiesVisited = [...new Set(stats.citiesVisited.filter(loc => LOCATION_NAMES.includes(loc)))];
    }
    if (data.badges && typeof data.badges === 'object' && !Array.isArray(data.badges)) {
        CAREER_BADGES.forEach(badge => {
            if (data.badges[badge.id] === true) career.badges[badge.id] = true;
        });
    }
    return career;
}

function loadCareerData() {
    const empty = createEmptyCareerData();
    let raw = null;
    try {
        raw = localStorage.getItem(CAREER_STORAGE_KEY);
    } catch {
        return empty;
    }
    if (!raw) return empty;
    let data;
    try {
        data = JSON.parse(raw);
    } catch {
        return empty;
    }
    return normalizeCareerData(data) || empty;
}

function saveCareerData(data) {
    try {
        localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify({
            version: CAREER_VERSION,
            stats: data.stats,
            badges: data.badges
        }));
    } catch {}
}

function getCareerBadge(id) {
    return CAREER_BADGES.find(badge => badge.id === id) || null;
}

function getUnlockedBadgeCount(data = loadCareerData()) {
    return CAREER_BADGES.filter(badge => data.badges[badge.id]).length;
}

function awardCareerBadge(data, id) {
    if (!getCareerBadge(id) || data.badges[id]) return false;
    data.badges[id] = true;
    return true;
}

function unlockCareerBadge(id) {
    const data = loadCareerData();
    if (!awardCareerBadge(data, id)) return false;
    saveCareerData(data);
    return true;
}

function checkCareerBadges(context = {}) {
    const data = loadCareerData();
    const stats = data.stats;
    const earned = [];
    if (stats.runsPlayed >= 1) earned.push('first_run');
    if (context.runEnded && context.debt === 0) earned.push('debt_free');
    if (context.runEnded && context.score >= CAREER_CORNER_BOSS_SCORE) earned.push('corner_boss');
    if (context.runEnded && context.score >= CAREER_MILLIONAIRE_SCORE) earned.push('millionaire');
    if (context.runEnded && context.result === 'survived' && context.mode === 'hard') earned.push('hard_survivor');
    if (stats.bestSale >= CAREER_BEST_SALE_GOAL) earned.push('big_payday');
    if (stats.biggestFine >= CAREER_BIG_FINE_GOAL) earned.push('deep_pockets');
    if (stats.citiesVisited.length >= LOCATION_NAMES.length) earned.push('road_trip');
    if (FACTIONS.every(faction => getFactionReputation(faction) >= FACTION_FRIENDLY_THRESHOLD)) earned.push('three_friends');
    if (state.respect >= CAREER_KINGPIN_RESPECT) earned.push('kingpin');
    if (state.coal) earned.push('bad_bad_man');
    let changed = false;
    earned.forEach(id => {
        if (awardCareerBadge(data, id)) changed = true;
    });
    if (changed) saveCareerData(data);
}

function createRunStats(city = START_LOCATION) {
    return { bestSale: 0, salesProfit: 0, finesPaid: 0, cities: [city], policeWins: 0, factionWins: 0 };
}

function recordCareerCity(loc) {
    if (!LOCATION_NAMES.includes(loc)) return;
    if (state.runStats && !state.runStats.cities.includes(loc)) state.runStats.cities.push(loc);
    const data = loadCareerData();
    if (data.stats.citiesVisited.includes(loc)) return;
    data.stats.citiesVisited.push(loc);
    saveCareerData(data);
    checkCareerBadges();
}

function recordCareerSale(profit) {
    if (!Number.isFinite(profit) || profit <= 0) return;
    const gained = Math.round(profit);
    if (state.runStats) {
        state.runStats.salesProfit += gained;
        state.runStats.bestSale = Math.max(state.runStats.bestSale, gained);
    }
    const data = loadCareerData();
    data.stats.totalProfit += gained;
    data.stats.bestSale = Math.max(data.stats.bestSale, gained);
    saveCareerData(data);
    checkCareerBadges();
}

function recordCareerFine(fine) {
    if (!Number.isFinite(fine) || fine <= 0) return;
    const amount = Math.round(fine);
    if (state.runStats) state.runStats.finesPaid += amount;
    const data = loadCareerData();
    data.stats.biggestFine = Math.max(data.stats.biggestFine, amount);
    saveCareerData(data);
    checkCareerBadges();
}

function recordCareerRun(run) {
    const data = loadCareerData();
    data.stats.runsPlayed += 1;
    saveCareerData(data);
    checkCareerBadges({
        runEnded: true,
        debt: state.debt,
        score: run.score,
        result: run.result,
        mode: run.mode
    });
}

function renderCareerBadges(container, options = {}) {
    if (!container) return;
    const data = loadCareerData();
    container.replaceChildren();
    if (options.compact) {
        const unlocked = CAREER_BADGES.filter(badge => data.badges[badge.id]);
        if (unlocked.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'text-[10px] text-slate-400 leading-snug';
            empty.textContent = 'No badges yet. Finish a run to earn your first.';
            container.appendChild(empty);
            return;
        }
        unlocked.forEach(badge => {
            const chip = document.createElement('span');
            chip.dataset.badge = badge.id;
            chip.className = 'text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded border bg-amber-500/15 text-amber-300 border-amber-500/40';
            chip.textContent = badge.name;
            container.appendChild(chip);
        });
        return;
    }
    CAREER_BADGES.forEach(badge => {
        const unlocked = Boolean(data.badges[badge.id]);
        const row = document.createElement('div');
        row.dataset.badge = badge.id;
        row.className = `rounded-lg border px-2.5 py-2 ${unlocked ? 'bg-amber-950/30 border-amber-700/60' : 'bg-slate-950/50 border-slate-800'}`;
        const top = document.createElement('div');
        top.className = 'flex items-center justify-between gap-2';
        const name = document.createElement('span');
        name.className = `text-[11px] font-extrabold uppercase tracking-wide ${unlocked ? 'text-amber-300' : 'text-slate-500'}`;
        name.textContent = badge.name;
        const status = document.createElement('span');
        status.className = `shrink-0 text-[9px] font-black uppercase px-1.5 py-0.5 rounded border ${unlocked ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' : 'bg-slate-800/60 text-slate-500 border-slate-700'}`;
        status.textContent = unlocked ? 'UNLOCKED' : 'LOCKED';
        top.append(name, status);
        const desc = document.createElement('p');
        desc.className = 'text-[10px] text-slate-400 mt-0.5 leading-snug';
        desc.textContent = badge.desc;
        row.append(top, desc);
        container.appendChild(row);
    });
}

function renderCareer() {
    const data = loadCareerData();
    const stats = data.stats;
    const unlockedCount = getUnlockedBadgeCount(data);
    const cityCount = Math.min(stats.citiesVisited.length, LOCATION_NAMES.length);
    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };
    const summary = `Runs: ${stats.runsPlayed} • Total profit: ${formatMoney(stats.totalProfit)} • Cities: ${cityCount} / ${LOCATION_NAMES.length}`;
    setText('trap-career-summary', summary);
    setText('trap-career-badges', `${unlockedCount} / ${CAREER_BADGES.length} BADGES`);
    setText('career-runs', String(stats.runsPlayed));
    setText('career-profit', formatMoney(stats.totalProfit));
    setText('career-best-sale', formatMoney(stats.bestSale));
    setText('career-biggest-fine', formatMoney(stats.biggestFine));
    setText('career-cities', `${cityCount} / ${LOCATION_NAMES.length}`);
    setText('career-badge-count', `${unlockedCount} / ${CAREER_BADGES.length}`);
    renderCareerBadges(document.getElementById('career-badge-list'));
    setText('gameover-career-line', summary);
    setText('gameover-career-badges', `${unlockedCount} / ${CAREER_BADGES.length} BADGES`);
    renderCareerBadges(document.getElementById('gameover-badge-list'), { compact: true });
}

function encodeBackupCode(payload) {
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return `${BACKUP_CODE_PREFIX}${btoa(binary)}`;
}

// Returns null for an invalid code, an { error } object for a valid code that
// cannot be restored, or the normalized save data from a good code.
function decodeBackupCode(code) {
    const compact = String(code ?? '').replace(/\s+/g, '');
    if (!compact.startsWith(BACKUP_CODE_PREFIX)) return null;
    const body = compact.slice(BACKUP_CODE_PREFIX.length);
    if (!body) return null;
    let data;
    try {
        const binary = atob(body);
        const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
        data = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
        return null;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    if (data.app !== BACKUP_APP || data.version !== BACKUP_VERSION) return null;
    const backup = { save: null, history: null, career: null };
    if (data.save !== null && data.save !== undefined) {
        const savedGame = parseSavedGame(JSON.stringify(data.save));
        if (!savedGame) return null;
        if (savedGame.mode === DAILY_MODE_ID && hasCompletedDailyChallenge(savedGame.dailyDate)) {
            return { error: 'This backup is a completed Daily Challenge run. It cannot be restored.' };
        }
        backup.save = data.save;
    }
    if (data.history !== null && data.history !== undefined) {
        const history = normalizeRunHistory(data.history);
        if (!history) return null;
        backup.history = history;
    }
    if (data.career !== null && data.career !== undefined) {
        const career = normalizeCareerData(data.career);
        if (!career) return null;
        backup.career = career;
    }
    if (!backup.save && !backup.history && !backup.career) return null;
    return backup;
}

function getBackupSavedGame() {
    try {
        const raw = localStorage.getItem(SAVE_STORAGE_KEY);
        if (!raw) return null;
        const data = JSON.parse(raw);
        return parseSavedGame(JSON.stringify(data)) ? data : null;
    } catch {
        return null;
    }
}

function buildBackupCode() {
    const history = loadRunHistory();
    const career = loadCareerData();
    return encodeBackupCode({
        app: BACKUP_APP,
        version: BACKUP_VERSION,
        exportedAt: Date.now(),
        save: getBackupSavedGame(),
        history: { version: RUN_HISTORY_VERSION, bestScores: history.bestScores, runs: history.runs },
        career: { version: CAREER_VERSION, stats: career.stats, badges: career.badges }
    });
}

function buildCareerBackupCode() {
    const career = loadCareerData();
    return encodeBackupCode({
        app: BACKUP_APP,
        version: BACKUP_VERSION,
        exportedAt: Date.now(),
        save: null,
        history: null,
        career: { version: CAREER_VERSION, stats: career.stats, badges: career.badges }
    });
}

function getCareerBackupSummaryText() {
    const career = loadCareerData();
    const runs = career.stats.runsPlayed;
    return `Career only: ${runs} ${runs === 1 ? 'run' : 'runs'} played • ${getUnlockedBadgeCount(career)} / ${CAREER_BADGES.length} badges. Import keeps your run and run history.`;
}

function getBackupSummaryText(save) {
    const career = loadCareerData();
    const history = loadRunHistory();
    const badgeCount = getUnlockedBadgeCount(career);
    const parts = [];
    if (save) {
        const isFreePlay = save.mode === RUN_MODES.freeplay.id;
        const dayText = isFreePlay || !Number.isInteger(save.maxDays) ? `Day ${save.day}` : `Day ${save.day} of ${save.maxDays}`;
        parts.push(`Active run: ${getRunMode(save.mode || DEFAULT_RUN_MODE).name}, ${dayText}, ${save.location}`);
    } else {
        parts.push('No active run');
    }
    parts.push(`career stats (${badgeCount} / ${CAREER_BADGES.length} badges)`);
    parts.push(`run history (${history.runs.length} ${history.runs.length === 1 ? 'run' : 'runs'})`);
    return `Includes: ${parts.join(' • ')}`;
}

function isValidDailyResult(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
    if (!Number.isInteger(record.score)) return false;
    if (!Number.isInteger(record.day) || record.day < 1) return false;
    if (!Number.isInteger(record.respect) || record.respect < 0) return false;
    if (!['survived', 'police', 'faction', 'addiction'].includes(record.result)) return false;
    if (!LOCATION_NAMES.includes(record.location)) return false;
    if (typeof record.playedAt !== 'number' || !Number.isFinite(record.playedAt) || record.playedAt <= 0) return false;
    return true;
}

function createEmptyDailyChallengeData() {
    return { version: DAILY_CHALLENGE_VERSION, results: {} };
}

function loadDailyChallengeData() {
    const empty = createEmptyDailyChallengeData();
    let raw = null;
    try {
        raw = localStorage.getItem(DAILY_CHALLENGE_STORAGE_KEY);
    } catch {
        return empty;
    }
    if (!raw) return empty;
    let data;
    try {
        data = JSON.parse(raw);
    } catch {
        return empty;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return empty;
    if (data.version !== DAILY_CHALLENGE_VERSION) return empty;
    if (!data.results || typeof data.results !== 'object' || Array.isArray(data.results)) return empty;
    const results = {};
    const keys = Object.keys(data.results).filter(isValidDailyDateKey).sort().reverse().slice(0, DAILY_RESULT_LIMIT);
    for (const key of keys) {
        const record = data.results[key];
        if (isValidDailyResult(record)) results[key] = { ...record };
    }
    return { version: DAILY_CHALLENGE_VERSION, results };
}

function saveDailyChallengeData(data) {
    const keys = Object.keys(data.results).sort().reverse().slice(0, DAILY_RESULT_LIMIT);
    const results = {};
    for (const key of keys) results[key] = data.results[key];
    try {
        localStorage.setItem(DAILY_CHALLENGE_STORAGE_KEY, JSON.stringify({ version: DAILY_CHALLENGE_VERSION, results }));
    } catch {}
}

function getDailyResult(dateKey = getDailyDateKey()) {
    if (!isValidDailyDateKey(dateKey)) return null;
    const record = loadDailyChallengeData().results[dateKey];
    return record ? { ...record, date: dateKey } : null;
}

function hasCompletedDailyChallenge(dateKey = getDailyDateKey()) {
    return Boolean(getDailyResult(dateKey));
}

function recordDailyResult(dateKey, run) {
    if (!isValidDailyDateKey(dateKey)) return null;
    const data = loadDailyChallengeData();
    data.results[dateKey] = { ...run };
    saveDailyChallengeData(data);
    return { ...run, date: dateKey };
}

function shiftDailyDateKey(dateKey, dayDelta) {
    if (!isValidDailyDateKey(dateKey)) return '';
    const [year, month, day] = dateKey.split('-').map(Number);
    const shifted = new Date(Date.UTC(year, month - 1, day + dayDelta));
    return Number.isNaN(shifted.getTime()) ? '' : shifted.toISOString().slice(0, 10);
}

// A play streak stays alive until the current UTC day ends.
function getDailyPlayStreak(dateKeys, todayKey = getDailyDateKey()) {
    if (!isValidDailyDateKey(todayKey)) return 0;
    const played = new Set((Array.isArray(dateKeys) ? dateKeys : []).filter(isValidDailyDateKey));
    let cursor = played.has(todayKey) ? todayKey : shiftDailyDateKey(todayKey, -1);
    let streak = 0;
    while (cursor && played.has(cursor)) {
        streak += 1;
        cursor = shiftDailyDateKey(cursor, -1);
    }
    return streak;
}

// Daily history and stats come only from the saved Daily Challenge results.
function getDailyHistorySummary(data = loadDailyChallengeData()) {
    const entries = Object.keys(data.results)
        .filter(isValidDailyDateKey)
        .sort()
        .reverse()
        .map(dateKey => ({ ...data.results[dateKey], date: dateKey }));
    let bestScore = null;
    let bestDate = null;
    for (const entry of entries) {
        if (bestScore === null || entry.score > bestScore) {
            bestScore = entry.score;
            bestDate = entry.date;
        }
    }
    return {
        entries,
        bestScore,
        bestDate,
        streak: getDailyPlayStreak(entries.map(entry => entry.date))
    };
}

function getRunModeDescription(modeId = selectedRunMode) {
    const mode = getRunMode(modeId);
    if (mode.id !== DAILY_MODE_ID) return mode.description;
    const dateKey = getDailyDateKey();
    const result = getDailyResult(dateKey);
    if (result) {
        return `Daily challenge complete for ${formatDailyDate(dateKey, true)}. Today's score: ${formatMoney(result.score)}. A new challenge starts tomorrow (UTC).`;
    }
    return `One scored run per day. Everyone gets the same start, and the same choices give the same results on ${formatDailyDate(dateKey, true)} (UTC).`;
}

function buildDailyShareLine(record) {
    const dateKey = record.date || getDailyDateKey();
    return `Drug Wars Daily ${dateKey} | ${formatMoney(record.score)} | Day ${record.day} | ${getRunResultLabel(record.result)} | ${getScoreRank(record.score)}`;
}

async function copyTextToClipboard(text) {
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {}
    let copied = false;
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.opacity = '0';
    document.body.appendChild(helper);
    helper.select();
    try {
        copied = document.execCommand('copy');
    } catch {}
    helper.remove();
    return copied;
}

async function copyDailyResult() {
    const line = document.getElementById('daily-share-line')?.textContent || '';
    const button = document.getElementById('daily-share-btn');
    const status = document.getElementById('daily-share-status');
    if (!line) return;
    const copied = await copyTextToClipboard(line);
    if (button) button.textContent = copied ? 'COPIED!' : 'COPY RESULT';
    if (status) {
        status.classList.remove('hidden');
        status.className = `text-[10px] mt-1.5 ${copied ? 'text-emerald-400' : 'text-rose-300'}`;
        status.textContent = copied ? 'Copied to clipboard.' : 'Could not copy. Select the result line to copy it.';
    }
}

function buildRunRecapLine(totalScore, endedDay, runResult, rankText) {
    const mode = getRunMode();
    const dayPart = hasDayLimit() ? `Day ${Math.min(endedDay, state.maxDays)} of ${state.maxDays}` : `Day ${endedDay}`;
    return `Drug Wars | ${mode.name} | ${formatMoney(totalScore)} | ${dayPart} | ${getRunResultLabel(runResult)} | ${rankText}`;
}

function renderRunRecap({ totalScore, endedDay, runResult, rankText }) {
    const stats = state.runStats || createRunStats(state.location);
    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };
    const modeLabel = state.mode === DAILY_MODE_ID && isValidDailyDateKey(state.dailyDate)
        ? `${getRunMode().name} • ${formatDailyDate(state.dailyDate, true)}`
        : getRunMode().name;
    setText('run-recap-mode', modeLabel);
    setText('run-recap-line', buildRunRecapLine(totalScore, endedDay, runResult, rankText));
    setText('run-recap-outcome', getRunResultLabel(runResult));
    setText('run-recap-days', hasDayLimit() ? `${Math.min(endedDay, state.maxDays)} of ${state.maxDays}` : `${endedDay} (no limit)`);
    setText('run-recap-profit', formatMoney(stats.salesProfit));
    setText('run-recap-best-sale', formatMoney(stats.bestSale));
    setText('run-recap-fines', formatMoney(stats.finesPaid));
    setText('run-recap-cities', `${stats.cities.length} / ${LOCATION_NAMES.length}`);
    setText('run-recap-fights', `${stats.policeWins + stats.factionWins} (${stats.policeWins} police • ${stats.factionWins} faction)`);
    const button = document.getElementById('run-recap-copy-btn');
    if (button) button.textContent = 'COPY RECAP';
    const status = document.getElementById('run-recap-copy-status');
    if (status) {
        status.classList.add('hidden');
        status.textContent = '';
    }
}

async function copyRunRecap() {
    const line = document.getElementById('run-recap-line')?.textContent || '';
    const button = document.getElementById('run-recap-copy-btn');
    const status = document.getElementById('run-recap-copy-status');
    if (!line) return;
    const copied = await copyTextToClipboard(line);
    if (button) button.textContent = copied ? 'COPIED!' : 'COPY RECAP';
    if (status) {
        status.classList.remove('hidden');
        status.className = `text-[10px] mt-1.5 ${copied ? 'text-emerald-400' : 'text-rose-300'}`;
        status.textContent = copied ? 'Copied to clipboard.' : 'Could not copy. Select the recap line to copy it.';
    }
}

function renderRunHistory(history) {
    const bestEl = document.getElementById('end-best');
    if (bestEl) bestEl.textContent = formatMoney(history.bestScore ?? 0);
    const bestLabelEl = document.getElementById('end-best-label');
    if (bestLabelEl) bestLabelEl.textContent = `PERSONAL BEST (${getRunMode(history.mode || state.mode).name}):`;
    const newBestEl = document.getElementById('end-new-best');
    if (newBestEl) newBestEl.classList.toggle('hidden', !history.isNewBest);

    const list = document.getElementById('run-history-list');
    if (list) {
        list.replaceChildren(...history.runs.map((run, index) => {
            const row = document.createElement('div');
            const isCurrent = index === 0;
            row.className = `flex justify-between items-center gap-2 rounded-lg border px-2.5 py-2 bg-slate-950/50 ${isCurrent ? 'border-accentCyan/30' : 'border-slate-800'}`;

            const info = document.createElement('div');
            info.className = 'min-w-0';
            const scoreEl = document.createElement('p');
            scoreEl.className = 'font-black text-sm text-slate-100';
            scoreEl.textContent = formatMoney(run.score);
            const metaEl = document.createElement('p');
            metaEl.className = 'text-[10px] text-slate-400 leading-snug';
            const modeLabel = run.mode && run.mode !== DEFAULT_RUN_MODE ? `${getRunMode(run.mode).name} • ` : '';
            metaEl.textContent = `${getScoreRank(run.score)} • ${modeLabel}Day ${run.day} • ${getRunResultLabel(run.result)}`;
            info.append(scoreEl, metaEl);
            row.append(info);

            if (isCurrent) {
                const badge = document.createElement('span');
                badge.className = 'text-[9px] font-black text-accentCyan bg-accentCyan/10 border border-accentCyan/30 px-1.5 py-0.5 rounded shrink-0';
                badge.textContent = 'THIS RUN';
                row.append(badge);
            }
            return row;
        }));
    }
    const countEl = document.getElementById('run-history-count');
    if (countEl) countEl.textContent = `${history.runs.length} ${history.runs.length === 1 ? 'RUN' : 'RUNS'}`;
}

function renderDailyHistory() {
    const wrap = document.getElementById('daily-history-wrap');
    if (!wrap) return;
    const { entries, bestScore, bestDate, streak } = getDailyHistorySummary();
    wrap.classList.toggle('hidden', entries.length === 0);
    if (entries.length === 0) return;

    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };
    setText('daily-history-count', `${entries.length} ${entries.length === 1 ? 'RESULT' : 'RESULTS'}`);
    setText('daily-history-best', formatMoney(bestScore ?? 0));
    setText('daily-history-best-date', bestDate ? formatDailyDate(bestDate, true) : '');
    setText('daily-history-streak', `${streak} ${streak === 1 ? 'day' : 'days'}`);

    const list = document.getElementById('daily-history-list');
    if (!list) return;
    const todayKey = getDailyDateKey();
    list.replaceChildren(...entries.map(entry => {
        const row = document.createElement('div');
        const isToday = entry.date === todayKey;
        row.dataset.date = entry.date;
        row.className = `flex justify-between items-center gap-2 rounded-lg border px-2.5 py-2 bg-slate-950/50 ${isToday ? 'border-accentCyan/30' : 'border-slate-800'}`;

        const info = document.createElement('div');
        info.className = 'min-w-0';
        const dateEl = document.createElement('p');
        dateEl.className = 'text-[11px] font-bold text-slate-100';
        dateEl.textContent = formatDailyDate(entry.date, true);
        const metaEl = document.createElement('p');
        metaEl.className = 'text-[10px] text-slate-400 leading-snug';
        metaEl.textContent = `${getScoreRank(entry.score)} • Day ${entry.day} • ${getRunResultLabel(entry.result)}`;
        info.append(dateEl, metaEl);

        const scoreBox = document.createElement('div');
        scoreBox.className = 'text-right shrink-0';
        const scoreEl = document.createElement('p');
        scoreEl.className = 'font-black text-sm text-amber-300';
        scoreEl.textContent = formatMoney(entry.score);
        scoreBox.append(scoreEl);
        if (isToday) {
            const badge = document.createElement('span');
            badge.className = 'inline-block mt-0.5 text-[9px] font-black text-accentCyan bg-accentCyan/10 border border-accentCyan/30 px-1.5 py-0.5 rounded';
            badge.textContent = 'TODAY';
            scoreBox.append(badge);
        }
        row.append(info, scoreBox);
        return row;
    }));
}

function hasSeenHowToPlay() {
    try {
        return localStorage.getItem(HOW_TO_SEEN_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function renderRunModePicker() {
    if (selectedRunMode === DAILY_MODE_ID && hasCompletedDailyChallenge()) {
        selectedRunMode = DEFAULT_RUN_MODE;
    }
    for (const prefix of ['howto', 'gameover']) {
        const list = document.getElementById(`${prefix}-mode-list`);
        if (!list) continue;
        list.replaceChildren(...SELECTABLE_RUN_MODES.map(modeId => {
            const mode = RUN_MODES[modeId];
            const dailyLocked = modeId === DAILY_MODE_ID && hasCompletedDailyChallenge();
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.mode = modeId;
            const selected = selectedRunMode === modeId;
            button.setAttribute('aria-pressed', String(selected));
            button.disabled = dailyLocked;
            button.textContent = dailyLocked ? 'DAILY DONE' : mode.name;
            if (dailyLocked) button.title = 'Daily challenge complete for today. A new challenge starts tomorrow (UTC).';
            button.className = selected
                ? 'btn-3d btn-3d-amber py-2 text-[10px] font-black rounded-lg text-slate-950 tracking-wide'
                : `btn-3d btn-3d-slate py-2 text-[10px] font-extrabold rounded-lg tracking-wide ${dailyLocked ? 'text-slate-500 opacity-60 cursor-not-allowed' : 'text-slate-300'}`;
            button.addEventListener('click', () => selectRunMode(modeId));
            return button;
        }));
        const desc = document.getElementById(`${prefix}-mode-desc`);
        if (desc) desc.textContent = getRunModeDescription(selectedRunMode);
    }
}

function selectRunMode(modeId) {
    if (!SELECTABLE_RUN_MODES.includes(modeId)) return;
    if (modeId === DAILY_MODE_ID && hasCompletedDailyChallenge()) return;
    selectedRunMode = modeId;
    renderRunModePicker();
}

// Only the active modal receives taps. The other overlays stay inert.
function setModalInertState(activeModal) {
    if (!activeModal?.parentElement) return;
    for (const el of activeModal.parentElement.children) {
        el.inert = el !== activeModal;
    }
}

function clearModalInertState(modal) {
    if (!modal?.parentElement) return;
    for (const el of modal.parentElement.children) {
        el.inert = false;
    }
}

function openHowToPlay(forHelp = false) {
    const modal = document.getElementById('howto-modal');
    if (!modal) return;
    applyLargeTextPreference();
    howToPlayForHelp = forHelp;
    if (!forHelp && !hasSeenHowToPlay()) firstRunGuidePending = true;
    if (!forHelp) renderRunModePicker();
    const subtitle = document.getElementById('howto-subtitle');
    if (subtitle) subtitle.textContent = forHelp
        ? 'The basics of trading on the streets of Miami.'
        : 'Your first day on the streets of Miami.';
    const modeSection = document.getElementById('howto-run-mode-section');
    if (modeSection) modeSection.classList.toggle('hidden', forHelp);
    const startBtn = document.getElementById('howto-start-btn');
    if (startBtn) startBtn.textContent = forHelp ? 'BACK TO GAME' : 'Start Playing';
    const availabilityText = document.getElementById('howto-availability-text');
    if (availabilityText) availabilityText.textContent = getDrugAvailabilityHelpText();
    const list = document.getElementById('howto-respect-list');
    if (list) {
        list.replaceChildren(...RESPECT_RANKS.slice(1).map(rank => {
            const item = document.createElement('li');
            const name = document.createElement('span');
            name.className = 'font-bold text-slate-100';
            name.textContent = `${rank.name} (${rank.threshold} respect):`;
            item.append(name, ` ${rank.perk}`);
            return item;
        }));
    }
    setModalInertState(modal);
    modal.classList.remove('hidden');
    document.getElementById('howto-start-btn')?.focus({ preventScroll: true });
}

function dismissHowToPlay() {
    const modal = document.getElementById('howto-modal');
    if (!modal) return;
    howToPlayForHelp = false;
    modal.classList.add('hidden');
    clearModalInertState(modal);
    try {
        localStorage.setItem(HOW_TO_SEEN_STORAGE_KEY, '1');
    } catch {}
    saveGame();
}

function parseSavedGame(raw) {
    if (!raw) return null;
    let data;
    try {
        data = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!data || typeof data !== 'object' || ![1, 2, SAVE_VERSION].includes(data.version)) return null;
    const isLegacySave = data.version === 1;
    const modeId = data.mode === undefined ? DEFAULT_RUN_MODE : data.mode;
    if (typeof modeId !== 'string' || !RUN_MODES[modeId]) return null;
    const mode = RUN_MODES[modeId];
    let dailyDate = null;
    let dailyRngState = 0;
    if (mode.id === DAILY_MODE_ID) {
        if (!isValidDailyDateKey(data.dailyDate)) return null;
        if (!Number.isInteger(data.dailyRngState) || data.dailyRngState < 0 || data.dailyRngState > 0xffffffff) return null;
        dailyDate = data.dailyDate;
        dailyRngState = data.dailyRngState;
    }
    if (!Number.isInteger(data.day) || data.day < 1) return null;
    const maxAllowedDay = mode.dayLimit === null ? 9999 : mode.dayLimit;
    if (data.day > maxAllowedDay) return null;
    if (!LOCATION_NAMES.includes(data.location)) return null;
    if (![data.cash, data.debt, data.bank].every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0)) return null;
    if (typeof data.maxHealth !== 'number' || !Number.isFinite(data.maxHealth) || data.maxHealth < BASE_MAX_HEALTH) return null;
    if (typeof data.health !== 'number' || !Number.isFinite(data.health) || data.health <= 0 || data.health > data.maxHealth) return null;
    if (typeof data.hasArmor !== 'boolean') return null;
    // Older saves used old internal names for the 9mm and shotgun weapons.
    const savedWeapon = data.weapon === '9mm Pistol' ? '9mm Handgun' : data.weapon === 'Shotgun' ? '12 Gauge Shotgun' : data.weapon;
    if (!['No Weapon', ...WEAPONS.map(weapon => weapon.name)].includes(savedWeapon)) return null;
    if (typeof data.coatMax !== 'number' || !Number.isFinite(data.coatMax) || data.coatMax < START_COAT_CAPACITY || data.coatMax > MAX_COAT_CAPACITY) return null;
    if (!data.inventory || typeof data.inventory !== 'object') return null;
    const inventory = {};
    for (const drug of getAllDrugs()) {
        const amount = data.inventory[drug.id];
        // Older saves have no counts for drugs added later.
        if (amount === undefined) {
            inventory[drug.id] = 0;
            continue;
        }
        if (!Number.isInteger(amount) || amount < 0) return null;
        inventory[drug.id] = amount;
    }
    if (data.purchasedInventory !== undefined && (!data.purchasedInventory || typeof data.purchasedInventory !== 'object' || Array.isArray(data.purchasedInventory))) return null;
    const purchasedInventory = {};
    for (const drug of getAllDrugs()) {
        const amount = data.purchasedInventory?.[drug.id] ?? 0;
        if (!Number.isInteger(amount) || amount < 0) return null;
        purchasedInventory[drug.id] = amount;
    }
    const cityInventory = (data.cityInventory && typeof data.cityInventory === 'object' && !Array.isArray(data.cityInventory))
        ? data.cityInventory
        : {};
    if (!data.locationPrices || typeof data.locationPrices !== 'object') return null;
    const locationPrices = {};
    for (const loc of LOCATION_NAMES) {
        const prices = data.locationPrices[loc];
        // Older saves have no prices for cities added later.
        if (prices === undefined) {
            locationPrices[loc] = generateBaseLocationPrices(loc);
            continue;
        }
        if (!prices || typeof prices !== 'object') return null;
        locationPrices[loc] = {};
        for (const drug of DRUG_DATA) {
            const price = prices[drug.id];
            // Older saves have no prices for drugs added later. Use the city start price.
            if (price === undefined) {
                locationPrices[loc][drug.id] = getStartingPrice(loc, drug.id) || 1;
                continue;
            }
            if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return null;
            locationPrices[loc][drug.id] = Math.floor(price);
        }
    }
    const priceNotebook = {};
    if (!isLegacySave && data.priceNotebook !== undefined) {
        if (!data.priceNotebook || typeof data.priceNotebook !== 'object' || Array.isArray(data.priceNotebook)) return null;
        for (const [loc, entry] of Object.entries(data.priceNotebook)) {
            if (!LOCATION_NAMES.includes(loc)) continue;
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
            if (!Number.isInteger(entry.day) || entry.day < 1 || entry.day > maxAllowedDay) return null;
            if (!entry.prices || typeof entry.prices !== 'object' || Array.isArray(entry.prices)) return null;
            const prices = {};
            for (const drug of DRUG_DATA) {
                const price = entry.prices[drug.id];
                // Older notebook entries have no prices for drugs added later.
                if (price === undefined) continue;
                if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return null;
                prices[drug.id] = Math.floor(price);
            }
            // Older notebook saves have no sell prices. They still load; live
            // prices for Coat Deals and price watches do not use notebook values.
            if (entry.sellPricesBase !== undefined && typeof entry.sellPricesBase !== 'boolean') return null;
            const sellPricesBase = entry.sellPricesBase === true;
            const sellPrices = {};
            if (entry.sellPrices !== undefined) {
                if (!entry.sellPrices || typeof entry.sellPrices !== 'object' || Array.isArray(entry.sellPrices)) return null;
                for (const [drugId, value] of Object.entries(entry.sellPrices)) {
                    if (!findDrug(drugId)) continue;
                    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
                    // Saves from the first Coat Deals version baked old faction and
                    // high bonuses into sell prices. Drop those values and use the
                    // seen buy price fallback instead.
                    if (sellPricesBase) sellPrices[drugId] = Math.floor(value);
                }
            }
            priceNotebook[loc] = { day: entry.day, prices, sellPrices, sellPricesBase: true };
        }
    }
    // Older version 3 saves have no price watches. They load with none.
    const priceWatch = [];
    if (data.version >= 3 && data.priceWatch !== undefined && data.priceWatch !== null) {
        if (!Array.isArray(data.priceWatch) || data.priceWatch.length > 100) return null;
        for (const watch of data.priceWatch) {
            if (!watch || typeof watch !== 'object' || Array.isArray(watch)) return null;
            if (!DRUG_DATA.some(drug => drug.id === watch.drugId)) return null;
            if (!LOCATION_NAMES.includes(watch.city) || !isDrugAvailableInLocation(watch.drugId, watch.city)) return null;
            if (typeof watch.target !== 'number' || !Number.isFinite(watch.target) || watch.target < 1) return null;
            let metDay = null;
            if (watch.metDay !== undefined && watch.metDay !== null) {
                if (!Number.isInteger(watch.metDay) || watch.metDay < 1 || watch.metDay > maxAllowedDay) return null;
                metDay = watch.metDay;
            }
            if (priceWatch.some(entry => entry.drugId === watch.drugId && entry.city === watch.city)) return null;
            priceWatch.push({ drugId: watch.drugId, city: watch.city, target: Math.floor(watch.target), metDay });
        }
    }
    // Older version 3 saves have no police heat. They load with zero heat.
    const heat = createEmptyHeat();
    if (data.version >= 3 && data.heat !== undefined && data.heat !== null) {
        if (typeof data.heat !== 'object' || Array.isArray(data.heat)) return null;
        for (const faction of FACTIONS) {
            const value = data.heat[faction.state];
            if (value === undefined) continue;
            if (!Number.isInteger(value) || value < 0 || value > HEAT_MAX) return null;
            heat[faction.state] = value;
        }
    }
    if (!data.reputation || typeof data.reputation !== 'object') return null;
    const reputation = {};
    for (const faction of FACTIONS) {
        const rep = data.reputation[faction.state];
        // Older saves have no reputation for factions added later.
        if (rep === undefined) {
            reputation[faction.state] = 0;
            continue;
        }
        if (typeof rep !== 'number' || !Number.isFinite(rep)) return null;
        // Saves from the older -100 to +100 scale clamp into the new range.
        reputation[faction.state] = clamp(Math.round(rep), FACTION_MIN_REPUTATION, FACTION_MAX_REPUTATION);
    }
    const respect = isLegacySave ? 0 : data.respect;
    if (!Number.isInteger(respect) || respect < 0) return null;
    const savedLoanLimit = typeof data.loanLimit === 'number' && Number.isFinite(data.loanLimit) && data.loanLimit >= BASE_LOAN_LIMIT
        ? data.loanLimit
        : getLoanLimitForAssets(data.cash + data.bank);
    if (!isLegacySave && (!data.costBasis || typeof data.costBasis !== 'object' || Array.isArray(data.costBasis))) return null;
    const costBasis = {};
    for (const drug of getAllDrugs()) {
        const basis = isLegacySave ? 0 : (data.costBasis[drug.id] ?? 0);
        if (typeof basis !== 'number' || !Number.isFinite(basis) || basis < 0) return null;
        costBasis[drug.id] = Math.floor(basis);
    }
    let high = null;
    if (!isLegacySave && data.high !== null && data.high !== undefined) {
        if (typeof data.high !== 'object' || Array.isArray(data.high)) return null;
        const highDrug = findDrug(data.high.drugId);
        if (!highDrug || !highDrug.high) return null;
        if (!Number.isInteger(data.high.remaining) || data.high.remaining < 1 || data.high.remaining > highDrug.high.days) return null;
        const dose = data.version < 3 ? 1 : data.high.dose;
        if (!Number.isInteger(dose) || dose < 1 || dose > HIGH_MAX_DOSE) return null;
        // Older saves have no high city. Use the saved city so old highs cannot
        // make a same-city resale loop.
        let city = data.location;
        if (data.high.city !== undefined && data.high.city !== null) {
            if (!LOCATION_NAMES.includes(data.high.city)) return null;
            city = data.high.city;
        }
        high = { drugId: highDrug.id, remaining: data.high.remaining, dose, city };
    }
    // Older saves have no sale-high buy locks. They load with none.
    const sellHighLockedCities = [];
    if (data.version >= 3 && data.sellHighLockedCities !== undefined && data.sellHighLockedCities !== null) {
        if (!Array.isArray(data.sellHighLockedCities)) return null;
        for (const loc of data.sellHighLockedCities) {
            if (!LOCATION_NAMES.includes(loc)) return null;
            if (!sellHighLockedCities.includes(loc)) sellHighLockedCities.push(loc);
        }
    }
    let comeDown = 0;
    if (data.version >= 3) {
        if (!Number.isInteger(data.comeDown) || data.comeDown < 0 || data.comeDown > getMaxComeDownDays()) return null;
        comeDown = data.comeDown;
    }
    // Older version 3 saves have no addictive use streak or addiction.
    let addictiveStreak = null;
    if (data.version >= 3 && data.addictiveStreak !== undefined && data.addictiveStreak !== null) {
        if (typeof data.addictiveStreak !== 'object' || Array.isArray(data.addictiveStreak)) return null;
        const streakDrug = findDrug(data.addictiveStreak.drugId);
        if (!streakDrug || !isHighlyAddictiveDrug(streakDrug)) return null;
        if (!Number.isInteger(data.addictiveStreak.day) || data.addictiveStreak.day < 1 || data.addictiveStreak.day > maxAllowedDay) return null;
        if (!Number.isInteger(data.addictiveStreak.streak) || data.addictiveStreak.streak < 1 || data.addictiveStreak.streak > 999) return null;
        addictiveStreak = { drugId: streakDrug.id, day: data.addictiveStreak.day, streak: data.addictiveStreak.streak };
    }
    let addiction = null;
    if (data.version >= 3 && data.addiction !== undefined && data.addiction !== null) {
        if (typeof data.addiction !== 'object' || Array.isArray(data.addiction)) return null;
        const addictionDrug = findDrug(data.addiction.drugId);
        if (!addictionDrug || !isHighlyAddictiveDrug(addictionDrug)) return null;
        if (typeof data.addiction.lastReminderAt !== 'number' || !Number.isFinite(data.addiction.lastReminderAt) || data.addiction.lastReminderAt < 0) return null;
        let outOfStockSince = null;
        if (data.addiction.outOfStockSince !== undefined && data.addiction.outOfStockSince !== null) {
            if (typeof data.addiction.outOfStockSince !== 'number' || !Number.isFinite(data.addiction.outOfStockSince) || data.addiction.outOfStockSince < 0) return null;
            outOfStockSince = data.addiction.outOfStockSince;
        }
        const lastSeenAt = data.addiction.lastSeenAt ?? null;
        if (lastSeenAt !== null && (typeof lastSeenAt !== 'number' || !Number.isFinite(lastSeenAt) || lastSeenAt < 0)) return null;
        const lastAliveAt = data.addiction.lastAliveAt ?? null;
        if (lastAliveAt !== null && (typeof lastAliveAt !== 'number' || !Number.isFinite(lastAliveAt) || lastAliveAt < 0)) return null;
        addiction = { drugId: addictionDrug.id, lastReminderAt: data.addiction.lastReminderAt, outOfStockSince, lastSeenAt, lastAliveAt };
    }
    // Older version 3 saves have no shot wound flag. They load without one.
    let shotWound = false;
    if (data.version >= 3 && data.shotWound !== undefined && data.shotWound !== null) {
        if (typeof data.shotWound !== 'boolean') return null;
        shotWound = data.shotWound;
    }
    // Older saves have no daily danger bonus flag. They load with the bonus ready.
    let dangerSaleUsed = false;
    if (data.version >= 3 && data.dangerSaleUsed !== undefined && data.dangerSaleUsed !== null) {
        if (typeof data.dangerSaleUsed !== 'boolean') return null;
        dangerSaleUsed = data.dangerSaleUsed;
    }
    let currentEvent = null;
    if (data.eventIndex !== null && data.eventIndex !== undefined && data.eventIndex !== -1) {
        if (!Number.isInteger(data.eventIndex) || data.eventIndex < 0 || data.eventIndex >= EVENTS.length) return null;
        currentEvent = EVENTS[data.eventIndex];
    }
    // Older version 3 saves have no Christmas event items. They load without them.
    let coal = false;
    let santaClaim = null;
    let newYearClaim = null;
    let newYearClaimed = false;
    let newYearPrize = null;
    if (data.version >= 3) {
        if (data.coal !== undefined) {
            if (typeof data.coal !== 'boolean') return null;
            coal = data.coal;
        }
        if (data.santaClaim !== undefined && data.santaClaim !== null) {
            if (!['coal', 'gift'].includes(data.santaClaim)) return null;
            santaClaim = data.santaClaim;
        }
        if (data.newYearClaim !== undefined && data.newYearClaim !== null) {
            if (data.newYearClaim !== 'gift') return null;
            newYearClaim = data.newYearClaim;
        } else if (data.newYearsClaim !== undefined && data.newYearsClaim !== null) {
            if (data.newYearsClaim !== 'gift') return null;
            newYearClaim = data.newYearsClaim;
        }
        if (data.newYearClaimed !== undefined) {
            if (typeof data.newYearClaimed !== 'boolean') return null;
            newYearClaimed = data.newYearClaimed;
        }
        if (data.newYearPrize !== undefined && data.newYearPrize !== null) {
            if (!['cocaine', 'heroin', 'restart', 'rare'].includes(data.newYearPrize)) return null;
            newYearPrize = data.newYearPrize;
        } else if (data.newYearsPrize !== undefined && data.newYearsPrize !== null) {
            if (!['cocaine', 'heroin', 'restart', 'rare'].includes(data.newYearsPrize)) return null;
            newYearPrize = data.newYearsPrize;
        }
    }
    if (newYearClaim) newYearClaimed = true;
    // A save that owns Coal already has the Coal bonus. Mark it claimed so it
    // cannot be granted again.
    if (coal) santaClaim = santaClaim || 'coal';
    // Older version 3 saves have no rumors. They load with no rumors until the
    // next new day.
    const rumors = [];
    if (data.version >= 3 && data.rumors !== undefined && data.rumors !== null) {
        if (!Array.isArray(data.rumors) || data.rumors.length > RUMOR_MAX_PER_DAY) return null;
        for (const rumor of data.rumors) {
            if (!rumor || typeof rumor !== 'object' || Array.isArray(rumor)) return null;
            if (!DRUG_DATA.some(drug => drug.id === rumor.drugId)) return null;
            if (!RUMOR_KINDS.includes(rumor.kind)) return null;
            if (!LOCATION_NAMES.includes(rumor.city) || !isDrugAvailableInLocation(rumor.drugId, rumor.city)) return null;
            rumors.push({ drugId: rumor.drugId, city: rumor.city, kind: rumor.kind });
        }
    }
    // Older version 3 saves have no event log. They load with an empty log.
    const eventLog = [];
    if (data.version >= 3 && data.eventLog !== undefined && data.eventLog !== null) {
        if (!Array.isArray(data.eventLog) || data.eventLog.length > 8) return null;
        for (const entry of data.eventLog) {
            if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
            if (!Number.isInteger(entry.day) || entry.day < 1) return null;
            if (typeof entry.msg !== 'string' || !entry.msg) return null;
            if (typeof entry.drug !== 'string' || !DRUG_DATA.some(drug => drug.id === entry.drug)) return null;
            if (typeof entry.factor !== 'number' || !Number.isFinite(entry.factor) || entry.factor <= 0) return null;
            eventLog.push({ day: entry.day, msg: entry.msg, drug: entry.drug, factor: entry.factor });
        }
    }
    // Older saves have no first-run goals. They load without the guide.
    let guide = null;
    if (data.version >= 3 && data.guide !== undefined && data.guide !== null) {
        if (typeof data.guide !== 'object' || Array.isArray(data.guide)) return null;
        if (!Number.isInteger(data.guide.bought) || data.guide.bought < 0) return null;
        if (typeof data.guide.bestSaleProfit !== 'number' || !Number.isFinite(data.guide.bestSaleProfit) || data.guide.bestSaleProfit < 0) return null;
        if (typeof data.guide.debtPaid !== 'number' || !Number.isFinite(data.guide.debtPaid) || data.guide.debtPaid < 0) return null;
        if (typeof data.guide.done !== 'boolean') return null;
        // Older saves may have a tributePaid value. It is ignored now that tribute is not a goal.
        guide = {
            bought: data.guide.bought,
            bestSaleProfit: Math.floor(data.guide.bestSaleProfit),
            debtPaid: Math.floor(data.guide.debtPaid),
            done: data.guide.done
        };
    }
    // Older saves have no first-day tutorial. They load without it.
    let tutorial = null;
    if (data.version >= 3 && data.tutorial !== undefined && data.tutorial !== null) {
        if (typeof data.tutorial !== 'object' || Array.isArray(data.tutorial)) return null;
        for (const field of ['bought', 'traveled', 'sold', 'skipped']) {
            if (typeof data.tutorial[field] !== 'boolean') return null;
        }
        if (typeof data.tutorial.profit !== 'number' || !Number.isFinite(data.tutorial.profit)) return null;
        tutorial = {
            bought: data.tutorial.bought,
            traveled: data.tutorial.traveled,
            sold: data.tutorial.sold,
            skipped: data.tutorial.skipped,
            profit: Math.floor(data.tutorial.profit)
        };
    }
    // Older version 3 saves have no job data. They start without a job and
    // get one on the next new day after day 4.
    let job = null;
    let jobIndex = 0;
    if (data.version >= 3) {
        if (data.jobIndex !== undefined && data.jobIndex !== null) {
            if (!Number.isInteger(data.jobIndex) || data.jobIndex < 0) return null;
            jobIndex = data.jobIndex % STREET_JOB_POOL.length;
        }
        if (data.job !== undefined && data.job !== null) {
            if (typeof data.job !== 'object' || Array.isArray(data.job)) return null;
            if (!Number.isInteger(data.job.deadlineDay) || data.job.deadlineDay < 1 || data.job.deadlineDay > maxAllowedDay) return null;
            if (!Number.isInteger(data.job.progress) || data.job.progress < 0) return null;
            if (data.job.favor !== undefined && data.job.favor !== null) {
                // Faction favor jobs keep their drug and reward data in code.
                const favorFaction = getFactionForState(data.job.favor);
                if (!favorFaction || !FACTION_FAVOR_POOL[favorFaction.state]) return null;
                if (data.job.progress !== 0) return null;
                if (!LOCATION_NAMES.includes(data.job.destination)) return null;
                job = buildFactionFavorJob(favorFaction, data.job.destination, data.job.deadlineDay);
            } else {
                const index = data.job.index;
                if (!Number.isInteger(index) || index < 0 || index >= STREET_JOB_POOL.length) return null;
                const template = STREET_JOB_POOL[index];
                if (template.type === 'pay') {
                    if (!Number.isInteger(data.job.amount) || data.job.amount < 1) return null;
                    if (data.job.progress > data.job.amount) return null;
                    job = buildJob(index, {
                        deadlineDay: data.job.deadlineDay,
                        progress: data.job.progress,
                        amount: data.job.amount
                    });
                } else {
                    if (data.job.progress !== 0) return null;
                    if (!LOCATION_NAMES.includes(data.job.destination)) return null;
                    job = buildJob(index, {
                        deadlineDay: data.job.deadlineDay,
                        progress: 0,
                        destination: data.job.destination
                    });
                }
            }
        }
    }
    // Older version 3 saves have no faction favors. They start with every favor unused.
    const favors = {};
    if (data.version >= 3 && data.favors !== undefined && data.favors !== null) {
        if (typeof data.favors !== 'object' || Array.isArray(data.favors)) return null;
        for (const faction of FACTIONS) {
            const given = data.favors[faction.state];
            if (given === undefined) continue;
            if (typeof given !== 'boolean') return null;
            favors[faction.state] = given;
        }
    }
    for (const faction of FACTIONS) {
        if (favors[faction.state] === undefined) favors[faction.state] = false;
    }
    // Older version 3 saves have no run stats. They rebuild them from the save.
    let runStats = null;
    if (data.version >= 3 && data.runStats !== undefined && data.runStats !== null) {
        if (typeof data.runStats !== 'object' || Array.isArray(data.runStats)) return null;
        const stats = data.runStats;
        for (const field of ['bestSale', 'salesProfit', 'finesPaid']) {
            if (typeof stats[field] !== 'number' || !Number.isFinite(stats[field]) || stats[field] < 0) return null;
        }
        if (!Number.isInteger(stats.policeWins) || stats.policeWins < 0) return null;
        if (!Number.isInteger(stats.factionWins) || stats.factionWins < 0) return null;
        if (!Array.isArray(stats.cities) || stats.cities.length < 1) return null;
        const cities = [];
        for (const city of stats.cities) {
            if (!LOCATION_NAMES.includes(city)) return null;
            if (!cities.includes(city)) cities.push(city);
        }
        runStats = {
            bestSale: Math.floor(stats.bestSale),
            salesProfit: Math.floor(stats.salesProfit),
            finesPaid: Math.floor(stats.finesPaid),
            cities,
            policeWins: stats.policeWins,
            factionWins: stats.factionWins
        };
    }
    // Older version 3 saves have no pending arrival popup. They load with none.
    let pendingArrival = null;
    if (data.version >= 3 && data.pendingArrival !== undefined && data.pendingArrival !== null) {
        const { type, cardId } = data.pendingArrival;
        if (type === 'police' || type === 'faction') {
            pendingArrival = { type };
        } else if (type === 'street-encounter' && STREET_ENCOUNTER_CARDS.some(item => item.id === cardId)) {
            pendingArrival = { type, cardId };
        } else {
            return null;
        }
    }
    return {
        mode: mode.id,
        dailyDate,
        dailyRngState,
        day: data.day,
        maxDays: mode.dayLimit,
        location: data.location,
        cash: data.cash,
        debt: data.debt,
        loanLimit: savedLoanLimit,
        bank: data.bank,
        health: data.health,
        maxHealth: data.maxHealth,
        hasArmor: data.hasArmor,
        weapon: savedWeapon,
        coatMax: data.coatMax,
        inventory,
        purchasedInventory,
        cityInventory,
        locationPrices,
        priceNotebook,
        priceWatch,
        heat,
        reputation,
        respect,
        costBasis,
        high,
        sellHighLockedCities,
        comeDown,
        addictiveStreak,
        addiction,
        shotWound,
        dangerSaleUsed,
        guide,
        tutorial,
        job,
        jobIndex,
        favors,
        currentEvent,
        coal,
        santaClaim,
        newYearClaim,
        newYearClaimed,
        newYearPrize,
        rumors,
        eventLog,
        pendingArrival,
        runStats
    };
}

function resumeSavedGame() {
    let raw = null;
    try {
        raw = localStorage.getItem(SAVE_STORAGE_KEY);
    } catch {
        return false;
    }
    // Keep the raw older save before a format change so it can be restored.
    if (raw) {
        try {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.version !== SAVE_VERSION) {
                localStorage.setItem(SAVE_RESTORE_POINT_STORAGE_KEY, raw);
            }
        } catch {}
    }
    let saved = parseSavedGame(raw);
    if (raw !== null && !saved) {
        // The main save is unreadable. Load the automatic backup and put it back
        // in the main slot, so a corrupt save does not lose the run.
        let backupRaw = null;
        try {
            backupRaw = localStorage.getItem(SAVE_BACKUP_STORAGE_KEY);
        } catch {
            backupRaw = null;
        }
        const backupSaved = parseSavedGame(backupRaw);
        if (backupSaved) {
            saved = backupSaved;
            try {
                localStorage.setItem(SAVE_STORAGE_KEY, backupRaw);
            } catch {}
        }
    }
    if (!saved) return false;
    if (saved.mode === DAILY_MODE_ID && hasCompletedDailyChallenge(saved.dailyDate)) return false;

    hideAllPopups();
    highlightNav('market');
    state.mode = saved.mode;
    state.dailyDate = saved.dailyDate;
    state.dailyRngState = saved.dailyRngState;
    state.day = saved.day;
    state.maxDays = saved.maxDays;
    state.location = saved.location;
    state.cash = saved.cash;
    state.debt = saved.debt;
    state.loanLimit = saved.loanLimit;
    state.bank = saved.bank;
    state.health = saved.health;
    state.maxHealth = saved.maxHealth;
    state.hasArmor = saved.hasArmor;
    state.weapon = saved.weapon;
    state.coatMax = saved.coatMax;
    state.inventory = saved.inventory;
    state.purchasedInventory = saved.purchasedInventory;
    state.cityInventory = saved.cityInventory;
    state.locationPrices = saved.locationPrices;
    state.priceNotebook = saved.priceNotebook;
    state.priceWatch = saved.priceWatch || [];
    state.heat = saved.heat || createEmptyHeat();
    state.reputation = saved.reputation;
    state.favors = saved.favors;
    state.respect = saved.respect;
    state.scentSpray = Number.isFinite(saved.scentSpray) ? saved.scentSpray : 0;
    state.costBasis = saved.costBasis;
    state.high = saved.high;
    state.sellHighLockedCities = saved.sellHighLockedCities || [];
    state.comeDown = saved.comeDown;
    state.addictiveStreak = saved.addictiveStreak;
    state.addiction = saved.addiction;
    state.shotWound = saved.shotWound === true;
    state.dangerSaleUsed = saved.dangerSaleUsed;
    state.guide = saved.guide;
    state.tutorial = saved.tutorial || null;
    state.job = saved.job && saved.job.deadlineDay >= saved.day ? saved.job : null;
    state.jobIndex = saved.jobIndex;
    state.currentEvent = saved.currentEvent;
    state.coal = saved.coal === true;
    state.santaClaim = saved.santaClaim || null;
    state.newYearClaim = saved.newYearClaim || null;
    state.newYearClaimed = saved.newYearClaimed === true || Boolean(state.newYearClaim);
    state.newYearPrize = saved.newYearPrize || null;
    if (state.coal || state.santaClaim === 'coal') markCoalBonusGranted();
    if (state.coal) unlockCareerBadge('bad_bad_man');
    state.rumors = saved.rumors;
    state.eventLog = Array.isArray(saved.eventLog) ? saved.eventLog : [];
    state.runStats = saved.runStats || createRunStats(state.location);
    state.prices = {};
    state.activeTradeDrug = null;
    state.tradeMode = 'BUY';
    state.tradeQty = 0;
    state.maxTrade = 0;
    state.pendingTravelDestination = null;
    state.transitScentApplied = false;
    state.seizedInventory = null;
    state.seizedCostBasis = null;
    state.pendingArrival = saved.pendingArrival || null;
    currentRunSummary = null;
    pendingJobMessage = null;
    recordCareerCity(state.location);
    resumeAddictionHiddenPause();

    updateUI();
    updateTicker(state.mode === DAILY_MODE_ID
        ? `Run restored — Daily Challenge ${state.dailyDate}, Day ${state.day} of ${state.maxDays} in ${state.location}. Progress saves automatically.`
        : hasDayLimit()
            ? `Run restored — Day ${state.day} of ${state.maxDays} in ${state.location}. Progress saves automatically.`
            : `Run restored — Free Play, Day ${state.day} in ${state.location}. Progress saves automatically.`);
    updateDeviceTime();
    checkAddictionTimers();
    reopenPendingArrival();
    return true;
}

function initGame(modeId = DEFAULT_RUN_MODE) {
    let mode = getRunMode(modeId);
    if (mode.id === DAILY_MODE_ID && hasCompletedDailyChallenge(getDailyDateKey())) {
        mode = getRunMode(DEFAULT_RUN_MODE);
    }
    // Only the first run a new player starts after How to Play gets the guide.
    const guidedFirstRun = firstRunGuidePending;
    firstRunGuidePending = false;
    clearSavedGame();
    hideAllPopups();
    dismissGameMessage();
    isPlayerDead = false;
    clearAvatarReaction();
    highlightNav('market');

    state.mode = mode.id;
    state.dailyDate = mode.id === DAILY_MODE_ID ? getDailyDateKey() : null;
    state.dailyRngState = mode.id === DAILY_MODE_ID ? getDailyInitialRandomState(state.dailyDate) : 0;
    state.day = 1;
    state.maxDays = mode.dayLimit;
    state.location = START_LOCATION;
    state.cash = mode.startCash;
    state.debt = mode.startDebt;
    state.loanLimit = BASE_LOAN_LIMIT;
    state.bank = 0;
    state.health = BASE_MAX_HEALTH;
    state.maxHealth = BASE_MAX_HEALTH;
    state.hasArmor = false;
    state.weapon = 'No Weapon';
    state.coatMax = START_COAT_CAPACITY;
    state.respect = 0;
    state.costBasis = Object.fromEntries(getAllDrugs().map(d => [d.id, 0]));
    state.inventory = Object.fromEntries(getAllDrugs().map(d => [d.id, 0]));
    state.purchasedInventory = Object.fromEntries(getAllDrugs().map(d => [d.id, 0]));
    state.cityInventory = {};
    state.prices = {};
    state.locationPrices = {};
    state.priceNotebook = {};
    state.priceWatch = [];
    state.heat = createEmptyHeat();
    state.reputation = Object.fromEntries(FACTIONS.map(faction => [faction.state, 0]));
    state.favors = Object.fromEntries(FACTIONS.map(faction => [faction.state, false]));
    state.high = null;
    state.sellHighLockedCities = [];
    state.comeDown = 0;
    state.addictiveStreak = null;
    state.addiction = null;
    state.shotWound = false;
    state.dangerSaleUsed = false;
    state.guide = guidedFirstRun ? createFirstRunGuide() : null;
    state.tutorial = guidedFirstRun ? createFirstDayTutorial() : null;
    state.job = null;
    state.jobIndex = 0;
    state.currentEvent = null;
    state.coal = false;
    state.santaClaim = null;
    state.newYearClaim = null;
    state.newYearClaimed = false;
    state.newYearPrize = null;
    state.rumors = [];
    state.eventLog = [];
    state.runStats = createRunStats();
    state.activeTradeDrug = null;
    state.tradeMode = 'BUY';
    state.tradeQty = 0;
    state.maxTrade = 0;
    state.scentSpray = 0;
    state.pendingTravelDestination = null;
    state.transitScentApplied = false;
    state.seizedInventory = null;
    state.seizedCostBasis = null;
    state.pendingArrival = null;
    currentRunSummary = null;
    pendingJobMessage = null;
    selectedRunMode = mode.id === 'hard' ? 'hard' : DEFAULT_RUN_MODE;
    recordCareerCity(state.location);

    generatePrices();
    updateUI();
    renderRunModePicker();
    updateDeviceTime();
    if (mode.id === DAILY_MODE_ID && hasSeenHowToPlay()) {
        updateTicker(`DAILY CHALLENGE ${state.dailyDate} — same setup for every player. One scored run today.`);
    }
    if (hasSeenHowToPlay()) {
        saveGame();
    } else {
        openHowToPlay();
    }
    scheduleNewYearAutoGreeting();
}

