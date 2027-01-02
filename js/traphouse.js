function openTrapHouseModal() {
    hideAllPopups();
    stashTesterOpen = false;
    santaGiftPositioned = false;
    document.getElementById('trap-house-modal').classList.remove('hidden');
    showFirstUseHintOnce('trap-house');
    highlightNav('market');
    updateUI();
}

function closeTrapHouseModal() {
    dismissFirstUseHint('trap-house');
    stashTesterOpen = false;
    santaGiftPositioned = false;
    document.getElementById('trap-house-modal').classList.add('hidden');
    document.getElementById('santa-gift-modal')?.classList.add('hidden');
    resetSantaEventOverlays();
    highlightNav('market');
    updateChristmasTheme();
}

function toggleStashTester() {
    stashTesterOpen = !stashTesterOpen;
    renderTrapHouse();
}

function closeStashTester() {
    stashTesterOpen = false;
    renderTrapHouse();
}

function consumeStashDrugUnit(drug) {
    const owned = state.inventory[drug.id] ?? 0;
    if (owned < 1) return false;
    const basisBefore = state.costBasis[drug.id] ?? 0;
    const costRemoved = Math.round(basisBefore / owned);
    state.inventory[drug.id] = owned - 1;
    state.costBasis[drug.id] = Math.max(0, basisBefore - costRemoved);
    return true;
}

function takeAddictionDose() {
    const info = getAddictionInfo();
    if (!info) return;
    document.getElementById('addiction-reminder-modal')?.classList.add('hidden');
    if (!consumeStashDrugUnit(info.drug)) {
        showAddictionWarning(info.drug);
        return;
    }
    startDrugHigh(info.drug);
    stashTesterOpen = false;
    clearAvatarReaction();
    updateUI();
    showGameMessage(`Took 1 ${info.drug.name}. High active for ${info.drug.high.days} ${info.drug.high.days === 1 ? 'day' : 'days'}.`, 'success');
    saveGame();
    checkAddictionTimers();
}

// RESTART is an event-only drug. Using it clears the player's drug state
// instead of starting a high.
function applyRestartDrugEffect() {
    state.high = null;
    state.sellHighLockedCities = [];
    state.comeDown = 0;
    state.addiction = null;
    state.addictiveStreak = null;
    addictionPauseSavePending = false;
    document.getElementById('addiction-reminder-modal')?.classList.add('hidden');
    document.getElementById('addiction-warning-modal')?.classList.add('hidden');
}

function useStashDrug(drugId) {
    const drug = findDrug(drugId);
    if (!drug || !drug.high) return;
    const isRestart = drug.id === 'restart';
    const wasAddicted = Boolean(state.addiction);
    if (!consumeStashDrugUnit(drug)) {
        showGameMessage(`You have no ${drug.name} to use.`, 'danger');
        renderTrapHouse();
        return;
    }
    if (isRestart) applyRestartDrugEffect();
    else startDrugHigh(drug);
    const nowAddicted = !isRestart && !wasAddicted && Boolean(state.addiction);
    stashTesterOpen = false;
    clearAvatarReaction();
    updateUI();
    if (isRestart) {
        showGameMessage('Used 1 RESTART. Your high, come-down, and addiction are cleared.', 'success');
    } else if (nowAddicted) {
        showGameMessage(`Used 1 ${drug.name}. You are now ADDICTED to ${drug.name}!`, 'danger');
    } else {
        showGameMessage(`Used 1 ${drug.name}. High active for ${drug.high.days} ${drug.high.days === 1 ? 'day' : 'days'}.`, 'success');
    }
    saveGame();
    checkAddictionTimers();
}

function openCareerModal() {
    hideAllPopups();
    document.getElementById('career-modal')?.classList.remove('hidden');
    highlightNav('market');
    renderCareer();
    renderCareerBackup();
}

function renderCareerBackup() {
    const output = document.getElementById('career-backup-code-output');
    const input = document.getElementById('career-backup-code-input');
    const summary = document.getElementById('career-backup-summary');
    const copyBtn = document.getElementById('copy-career-backup-btn');
    if (output) output.value = buildCareerBackupCode();
    if (input) input.value = '';
    if (summary) summary.textContent = getCareerBackupSummaryText();
    if (copyBtn) copyBtn.textContent = 'COPY CAREER CODE';
    clearBackupStatus('career-backup-status');
}

function importCareerBackupCode() {
    const statusId = 'career-backup-status';
    const input = document.getElementById('career-backup-code-input');
    const rawCode = input ? input.value.trim() : '';
    if (!rawCode) {
        setBackupStatus('Paste a career backup code first.', 'danger', statusId);
        return;
    }
    const backup = decodeBackupCode(rawCode);
    if (!backup || backup.error) {
        setBackupStatus('That backup code is not valid.', 'danger', statusId);
        return;
    }
    if (backup.save || backup.history) {
        setBackupStatus('That is a full backup code. Use SAVE BACKUP to restore it.', 'danger', statusId);
        return;
    }
    saveCareerData(backup.career);
    renderCareer();
    renderCareerBackup();
    const career = loadCareerData();
    const runs = career.stats.runsPlayed;
    const badges = getUnlockedBadgeCount(career);
    setBackupStatus(`Career progress restored: ${runs} ${runs === 1 ? 'run' : 'runs'} played, ${badges} / ${CAREER_BADGES.length} badges.`, 'success', statusId);
}

function closeCareerModal() {
    document.getElementById('career-modal')?.classList.add('hidden');
    document.getElementById('trap-house-modal')?.classList.remove('hidden');
    highlightNav('market');
    renderTrapHouse();
}

function setBackupStatus(text, type = 'success', statusId = 'backup-status') {
    const status = document.getElementById(statusId);
    if (!status) return;
    status.classList.remove('hidden');
    status.className = `text-[10px] leading-snug ${type === 'danger' ? 'text-rose-300' : 'text-emerald-400'}`;
    status.textContent = text;
}

function clearBackupStatus(statusId = 'backup-status') {
    const status = document.getElementById(statusId);
    if (!status) return;
    status.classList.add('hidden');
    status.textContent = '';
}

function populateCustomSaveSelects() {
    const citySelect = document.getElementById('custom-save-city');
    if (citySelect && !citySelect.options.length) {
        for (const name of LOCATION_NAMES) {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            citySelect.appendChild(option);
        }
        citySelect.value = START_LOCATION;
    }
    const weaponSelect = document.getElementById('custom-save-weapon');
    if (weaponSelect && !weaponSelect.options.length) {
        for (const name of ['No Weapon', ...WEAPONS.map(weapon => weapon.name)]) {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            weaponSelect.appendChild(option);
        }
    }
}

function renderBackupModal() {
    const output = document.getElementById('backup-code-output');
    const input = document.getElementById('backup-code-input');
    const summary = document.getElementById('backup-summary');
    const copyBtn = document.getElementById('copy-backup-btn');
    if (output) output.value = buildBackupCode();
    if (input) input.value = '';
    if (summary) summary.textContent = getBackupSummaryText(getBackupSavedGame());
    if (copyBtn) copyBtn.textContent = 'COPY CODE';
    populateCustomSaveSelects();
    clearBackupStatus();
}

function generateCustomBackupCode() {
    const mode = getRunMode(document.getElementById('custom-save-mode')?.value);
    const city = document.getElementById('custom-save-city')?.value;
    const weapon = document.getElementById('custom-save-weapon')?.value;
    const maxDays = mode.dayLimit;
    const maxAllowedDay = maxDays ?? 9999;
    const rawDay = parseInt(document.getElementById('custom-save-day')?.value, 10);
    const day = clamp(Number.isFinite(rawDay) ? rawDay : 1, 1, maxAllowedDay);
    const rawCash = Number(document.getElementById('custom-save-cash')?.value);
    const cash = Number.isFinite(rawCash) && rawCash > 0 ? Math.round(rawCash) : 0;
    const safeCity = LOCATION_NAMES.includes(city) ? city : START_LOCATION;
    const safeWeapon = WEAPONS.some(item => item.name === weapon) ? weapon : 'No Weapon';
    const dailyDate = mode.id === DAILY_MODE_ID ? getDailyDateKey() : null;
    const dailyRngState = mode.id === DAILY_MODE_ID ? getDailyInitialRandomState(dailyDate) : 0;
    const zeroByDrug = () => Object.fromEntries(getAllDrugs().map(drug => [drug.id, 0]));
    const save = {
        version: SAVE_VERSION,
        savedAt: Date.now(),
        mode: mode.id,
        dailyDate,
        dailyRngState,
        day,
        maxDays,
        location: safeCity,
        cash,
        debt: mode.startDebt,
        loanLimit: BASE_LOAN_LIMIT,
        bank: 0,
        health: BASE_MAX_HEALTH,
        maxHealth: BASE_MAX_HEALTH,
        hasArmor: false,
        weapon: safeWeapon,
        coatMax: START_COAT_CAPACITY,
        inventory: zeroByDrug(),
        locationPrices: {},
        priceNotebook: {},
        priceWatch: [],
        heat: {},
        reputation: {},
        favors: {},
        high: null,
        comeDown: 0,
        dangerSaleUsed: false,
        respect: 0,
        scentSpray: 0,
        costBasis: zeroByDrug(),
        guide: null,
        job: null,
        jobIndex: 0,
        eventIndex: null,
        coal: false,
        santaClaim: null,
        rumors: [],
        eventLog: [],
        runStats: { bestSale: 0, salesProfit: 0, finesPaid: 0, cities: [safeCity], policeWins: 0, factionWins: 0 }
    };
    const code = encodeBackupCode({
        app: BACKUP_APP,
        version: BACKUP_VERSION,
        exportedAt: Date.now(),
        save,
        history: null,
        career: null
    });
    const output = document.getElementById('custom-backup-code-output');
    if (output) output.value = code;
    setBackupStatus('Custom backup code generated.', 'success');
}

function openBackupModal() {
    saveGame();
    hideAllPopups();
    document.getElementById('backup-modal')?.classList.remove('hidden');
    highlightNav('market');
    renderBackupModal();
}

function closeBackupModal() {
    document.getElementById('backup-modal')?.classList.add('hidden');
    document.getElementById('trap-house-modal')?.classList.remove('hidden');
    highlightNav('market');
    renderTrapHouse();
}

async function copyBackupCode(outputId = 'backup-code-output', buttonId = 'copy-backup-btn', buttonLabel = 'COPY CODE', statusId = 'backup-status') {
    const output = document.getElementById(outputId);
    const button = document.getElementById(buttonId);
    if (!output || !output.value) return;
    const copied = await copyTextToClipboard(output.value);
    if (button) button.textContent = copied ? 'COPIED!' : buttonLabel;
    setBackupStatus(copied ? 'Backup code copied to clipboard.' : 'Could not copy. Select the code and copy it.', copied ? 'success' : 'danger', statusId);
}

function importBackupCode() {
    const input = document.getElementById('backup-code-input');
    const rawCode = input ? input.value.trim() : '';
    if (!rawCode) {
        setBackupStatus('Paste a backup code first.', 'danger');
        return;
    }
    const backup = decodeBackupCode(rawCode);
    if (!backup) {
        setBackupStatus('That backup code is not valid.', 'danger');
        return;
    }
    if (backup.error) {
        setBackupStatus(backup.error, 'danger');
        return;
    }
    if (backup.career) saveCareerData(backup.career);
    if (backup.history) saveRunHistory(backup.history);
    if (backup.save) {
        try {
            localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(backup.save));
        } catch {
            setBackupStatus('Could not store the backup in this browser.', 'danger');
            return;
        }
        if (!resumeSavedGame()) {
            clearSavedGame();
            setBackupStatus('Could not restore the saved run.', 'danger');
            return;
        }
        dismissGameMessage();
        showGameMessage(`Backup restored — Day ${state.day} in ${state.location}.`, 'success');
        return;
    }
    updateUI();
    if (input) input.value = '';
    const summary = document.getElementById('backup-summary');
    if (summary) summary.textContent = getBackupSummaryText(getBackupSavedGame());
    setBackupStatus('Backup restored: career stats and run history. This backup had no active run.', 'success');
}

function restoreSavedGameFromStorage(storageKey) {
    let raw = null;
    try {
        raw = localStorage.getItem(storageKey);
    } catch {
        return false;
    }
    const saved = parseSavedGame(raw);
    if (!saved) return false;
    let previousRaw = null;
    let hadPrevious = false;
    try {
        previousRaw = localStorage.getItem(SAVE_STORAGE_KEY);
        hadPrevious = true;
    } catch {
        previousRaw = null;
        hadPrevious = false;
    }
    try {
        localStorage.setItem(SAVE_STORAGE_KEY, raw);
    } catch {
        return false;
    }
    if (!resumeSavedGame()) {
        try {
            if (hadPrevious) localStorage.setItem(SAVE_STORAGE_KEY, previousRaw);
            else localStorage.removeItem(SAVE_STORAGE_KEY);
        } catch {}
        return false;
    }
    updateUI();
    return true;
}

function restoreAutomaticSaveBackup() {
    const restored = restoreSavedGameFromStorage(SAVE_BACKUP_STORAGE_KEY);
    if (!restored) {
        setBackupStatus('No automatic backup could be restored.', 'danger');
        return false;
    }
    setBackupStatus('Automatic backup restored.', 'success');
    const summary = document.getElementById('backup-summary');
    if (summary) summary.textContent = getBackupSummaryText(getBackupSavedGame());
    return true;
}

function restoreSaveRestorePoint() {
    const restored = restoreSavedGameFromStorage(SAVE_RESTORE_POINT_STORAGE_KEY);
    if (!restored) {
        setBackupStatus('No restore point could be restored.', 'danger');
        return false;
    }
    setBackupStatus('Restore point restored.', 'success');
    const summary = document.getElementById('backup-summary');
    if (summary) summary.textContent = getBackupSummaryText(getBackupSavedGame());
    return true;
}

function renderTrapHouse() {
    const rankIndex = getRespectRankIndex();
    const rank = RESPECT_RANKS[rankIndex];
    const nextRank = RESPECT_RANKS[rankIndex + 1] || null;
    const level = rankIndex + 1;
    const badge = document.getElementById('trap-house-level-badge');
    if (badge) badge.textContent = `LV ${level}`;

    const modal = document.getElementById('trap-house-modal');
    if (!modal || modal.classList.contains('hidden')) return;

    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };

    const retireWrap = document.getElementById('trap-retire-wrap');
    if (retireWrap) retireWrap.classList.toggle('hidden', state.mode !== RUN_MODES.freeplay.id);

    const emotion = getAvatarEmotion();
    const avatar = document.getElementById('trap-avatar');
    if (avatar) {
        const src = AVATAR_EMOTIONS[emotion] || AVATAR_EMOTIONS.neutral;
        if (avatar.getAttribute('src') !== src) avatar.setAttribute('src', src);
        avatar.alt = `Player avatar: ${emotion}`;
        avatar.dataset.emotion = emotion;
        const frame = avatar.parentElement;
        if (frame) frame.classList.toggle('has-shot-wound', state.shotWound === true && emotion === 'sick');
    }
    const avatarBg = document.getElementById('trap-avatar-bg');
    const backdrop = document.getElementById('app-backdrop-bg');
    const backdropSrc = backdrop ? backdrop.getAttribute('src') : '';
    if (avatarBg && backdropSrc) avatarBg.style.backgroundImage = `url("${backdropSrc}")`;

    const mode = getRunMode();
    const dayText = hasDayLimit() ? `${state.day} / ${state.maxDays}` : `${state.day} / FREE`;
    setText('trap-house-subtitle', `${state.location} • ${mode.name} • DAY ${dayText}`);
    setText('trap-status', emotion.toUpperCase());
    setText('trap-level', `LEVEL ${level} • ${rank.name}`);
    setText('trap-location', state.location);
    const activeHigh = getActiveHigh();
    setText('trap-high', activeHigh ? `${activeHigh.drug.name} — ${activeHigh.remaining} ${activeHigh.remaining === 1 ? 'day' : 'days'} left` : 'None');
    setText('trap-high-effects', activeHigh ? formatHighEffects(activeHigh.high) : 'Use TEST YOUR STASH to take a drug. Each high gives a bonus and a downside.');

    const testStashBtn = document.getElementById('test-stash-btn');
    const stashTester = document.getElementById('stash-tester');
    const stashNote = document.getElementById('stash-tester-note');
    const stashList = document.getElementById('stash-tester-list');
    if (testStashBtn) testStashBtn.setAttribute('aria-expanded', stashTesterOpen ? 'true' : 'false');
    if (stashTester) stashTester.classList.toggle('hidden', !stashTesterOpen);
    if (stashNote) {
        stashNote.textContent = activeHigh
            ? 'Using the same drug raises tolerance. A different drug replaces your active high.'
            : 'Using 1 unit starts its high. Each travel or checkup day uses 1 high day.';
    }
    if (stashList) {
        stashList.replaceChildren();
        const carried = getAllDrugs().filter(drug => (state.inventory[drug.id] ?? 0) > 0);
        if (carried.length === 0) {
            const empty = document.createElement('p');
            empty.id = 'stash-empty';
            empty.className = 'text-[10px] text-slate-400 leading-snug';
            empty.textContent = 'No drugs in your stash.';
            stashList.appendChild(empty);
        } else {
            carried.forEach(drug => {
                const amount = state.inventory[drug.id] ?? 0;
                const row = document.createElement('div');
                row.className = 'rounded-lg border border-slate-700/80 bg-slate-950/85 px-2.5 py-2';
                row.dataset.stashDrug = drug.id;
                const top = document.createElement('div');
                top.className = 'flex items-center justify-between gap-2';
                const name = document.createElement('span');
                name.className = 'flex items-center gap-2 min-w-0 text-xs font-bold text-slate-100';
                const icon = document.createElement('span');
                icon.className = 'inline-flex items-center';
                icon.innerHTML = getDrugIconMarkup(drug, 'w-5 h-5');
                const label = document.createElement('span');
                label.className = 'truncate';
                label.textContent = drug.name;
                name.append(icon, label);
                const count = document.createElement('span');
                count.className = 'text-xs font-extrabold text-accentCyan';
                count.textContent = `x${amount}`;
                top.append(name, count);
                const days = document.createElement('p');
                days.className = 'text-[10px] font-bold text-amber-300 mt-1 uppercase';
                const downside = document.createElement('p');
                downside.className = 'text-[10px] text-slate-400 leading-snug';
                const comeDown = document.createElement('p');
                comeDown.className = 'text-[10px] font-bold text-rose-300 mt-0.5 uppercase';
                if (drug.id === 'restart') {
                    days.textContent = 'CLEARS HIGH, COME-DOWN, AND ADDICTION';
                    downside.textContent = 'No day passes. No cash cost.';
                    comeDown.classList.add('hidden');
                } else {
                    days.textContent = `${drug.high.days} ${drug.high.days === 1 ? 'DAY' : 'DAYS'} • Bonus: ${drug.high.bonus}`;
                    downside.textContent = `Downside: ${drug.high.downside}`;
                    const comeDownDays = getComeDownDays(drug);
                    comeDown.textContent = `Come-down: ${comeDownDays} ${comeDownDays === 1 ? 'DAY' : 'DAYS'}${isHighlyAddictiveDrug(drug) ? ' • HIGHLY ADDICTIVE' : ''}`;
                }
                const useBtn = document.createElement('button');
                useBtn.type = 'button';
                useBtn.dataset.useDrug = drug.id;
                useBtn.setAttribute('aria-label', `USE 1 ${drug.name}`);
                useBtn.className = 'btn-3d btn-3d-emerald w-full mt-2 py-2 rounded-lg text-slate-950 font-black text-[10px] tracking-wider uppercase';
                useBtn.textContent = 'USE 1';
                useBtn.addEventListener('click', () => useStashDrug(drug.id));
                row.append(top, days, downside, comeDown, useBtn);
                stashList.appendChild(row);
            });
        }
    }

    setText('trap-cash', formatMoney(state.cash));
    setText('trap-bank', formatMoney(state.bank));
    setText('trap-debt', formatMoney(state.debt));
    setText('trap-days-left', hasDayLimit() ? String(Math.max(0, state.maxDays - state.day + 1)) : 'NO LIMIT');
    setText('trap-weapon', state.weapon);
    setText('trap-armor', state.hasArmor ? 'Kevlar Body Armor' : 'None');
    setText('trap-health', `${state.health}/${state.maxHealth}`);
    setText('trap-coat', `${getUsedSlots()} / ${state.coatMax}`);
    setText('trap-day', dayText);
    setText('trap-location-stat', state.location);
    setText('trap-respect', nextRank ? `${state.respect} / ${nextRank.threshold}` : `${state.respect} (MAX)`);
    setText('trap-perk', rank.perk);
    setText('trap-net-worth', formatMoney(state.cash + state.bank - state.debt));
    setText('trap-inventory-total', `${getUsedSlots()} / ${state.coatMax} slots`);

    const inventory = document.getElementById('trap-inventory');
    if (inventory) {
        inventory.replaceChildren();
        getAllDrugs().forEach(drug => {
            const amount = state.inventory[drug.id] ?? 0;
            const row = document.createElement('div');
            row.className = `flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${amount > 0 ? 'bg-slate-950/85 border-slate-700/80' : 'bg-slate-950/40 border-slate-800/60 opacity-60'}`;
            const name = document.createElement('span');
            name.className = 'flex items-center gap-2 min-w-0 text-xs font-bold text-slate-100';
            const icon = document.createElement('span');
            icon.className = 'inline-flex items-center';
            icon.innerHTML = getDrugIconMarkup(drug, 'w-5 h-5');
            const label = document.createElement('span');
            label.className = 'truncate';
            label.textContent = drug.name;
            name.append(icon, label);
            const count = document.createElement('span');
            count.className = `text-xs font-extrabold ${amount > 0 ? 'text-accentCyan' : 'text-slate-500'}`;
            count.textContent = `x${amount}`;
            row.append(name, count);
            inventory.appendChild(row);
        });
        if (state.coal) {
            const coalRow = document.createElement('div');
            coalRow.id = 'trap-inventory-coal';
            coalRow.className = 'rounded-lg border px-2.5 py-1.5 bg-amber-950/60 border-amber-500/60';
            const coalTop = document.createElement('div');
            coalTop.className = 'flex items-center justify-between gap-2';
            const coalName = document.createElement('span');
            coalName.className = 'flex items-center gap-2 min-w-0 text-xs font-bold text-amber-100';
            const coalIcon = document.createElement('img');
            coalIcon.src = SANTA_COAL_ICON;
            coalIcon.alt = '';
            coalIcon.width = 20;
            coalIcon.height = 20;
            coalIcon.className = 'w-5 h-5 shrink-0';
            const coalLabel = document.createElement('span');
            coalLabel.className = 'truncate';
            coalLabel.textContent = 'COAL';
            coalName.append(coalIcon, coalLabel);
            const coalCount = document.createElement('span');
            coalCount.className = 'text-xs font-extrabold text-amber-300';
            coalCount.textContent = 'ITEM';
            coalTop.append(coalName, coalCount);
            const coalNote = document.createElement('p');
            coalNote.className = 'text-[10px] text-amber-200/90 leading-snug mt-1';
            coalNote.textContent = `You're a bad, bad man: +${formatMoney(SANTA_COAL_CASH_BONUS)} cash and +20% to all weapons and armor. Does not take coat slots.`;
            coalRow.append(coalTop, coalNote);
            inventory.appendChild(coalRow);
        }
    }

    const factions = document.getElementById('trap-factions');
    if (factions) {
        factions.replaceChildren();
        const statusColors = {
            [FACTION_STATUS.HOSTILE]: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
            [FACTION_STATUS.NEUTRAL]: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
            [FACTION_STATUS.FRIENDLY]: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
        };
        const markerColors = {
            [FACTION_STATUS.HOSTILE]: 'bg-rose-400',
            [FACTION_STATUS.NEUTRAL]: 'bg-amber-300',
            [FACTION_STATUS.FRIENDLY]: 'bg-emerald-400'
        };
        FACTIONS.forEach(faction => {
            const reputation = getFactionReputation(faction);
            const status = getFactionStatusValue(reputation);
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-2 rounded-lg bg-slate-950/85 border border-slate-800/80 px-2.5 py-2';
            const info = document.createElement('div');
            info.className = 'min-w-0';
            const stateName = document.createElement('p');
            stateName.className = 'text-[10px] font-bold text-slate-400 uppercase';
            stateName.textContent = STATE_NAMES[faction.state] || faction.state;
            const factionName = document.createElement('p');
            factionName.className = 'text-xs font-extrabold text-slate-100 leading-tight break-words';
            factionName.textContent = faction.name;
            const rep = document.createElement('p');
            rep.className = 'text-[10px] text-slate-400';
            rep.textContent = `Reputation: ${formatFactionReputation(reputation)}`;
            // Small -50 to +50 bar with Hostile, Neutral, and Friendly zones.
            const scale = document.createElement('div');
            scale.className = 'relative mt-1.5 h-1.5 w-24 max-w-full rounded-full';
            scale.style.background = 'linear-gradient(to right, rgba(244,63,94,0.75) 0 30%, rgba(245,158,11,0.75) 30% 70%, rgba(16,185,129,0.75) 70% 100%)';
            scale.setAttribute('role', 'img');
            scale.setAttribute('aria-label', `Reputation ${formatFactionReputation(reputation)} on a scale from ${FACTION_MIN_REPUTATION} Hostile to +${FACTION_MAX_REPUTATION} Friendly`);
            const marker = document.createElement('span');
            marker.className = `absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-2.5 rounded-full border border-slate-950 shadow ${markerColors[status]}`;
            marker.style.left = `${getFactionReputationScalePercent(reputation)}%`;
            scale.appendChild(marker);
            info.append(stateName, factionName, rep, scale);
            const statusBadge = document.createElement('span');
            statusBadge.className = `text-[9px] font-extrabold px-2 py-0.5 rounded-full border shrink-0 ${statusColors[status]}`;
            statusBadge.textContent = status.toUpperCase();
            row.append(info, statusBadge);
            factions.appendChild(row);
        });
    }
}

function payFactionTribute() {
    const faction = getFactionForLocation(state.location);
    if (!faction) return;
    const reputation = getFactionReputation(faction);
    if (reputation >= FACTION_MAX_REPUTATION) {
        showGameMessage(`The ${faction.name} already trusts you completely.`, 'info');
        return;
    }
    if (state.cash < FACTION_TRIBUTE_COST) {
        showGameMessage(`You need ${formatMoney(FACTION_TRIBUTE_COST)} to pay tribute!`, 'danger');
        return;
    }
    state.cash -= FACTION_TRIBUTE_COST;
    adjustFactionReputation(state.location, FACTION_TRIBUTE_GAIN);
    playGameSound('pay');
    updateUI();
    openFactionModal();
    saveGame();
}

function defyFaction() {
    const faction = getFactionForLocation(state.location);
    if (!faction) return;
    const currentStatus = getFactionStatusValue(getFactionReputation(faction));
    if (currentStatus === FACTION_STATUS.FRIENDLY && getTotalDrugUnits() > 0) {
        showGameMessage('Sell your goods before you defy a Friendly faction.', 'danger');
        return;
    }
    const wasHostile = currentStatus === FACTION_STATUS.HOSTILE;
    adjustFactionReputation(state.location, -FACTION_DEFY_PENALTY);
    const isHostile = getFactionStatusValue(getFactionReputation(faction)) === FACTION_STATUS.HOSTILE;
    // Carrying no drugs has no negative encounters, the same as travel.
    if (isHostile && !wasHostile && getTotalDrugUnits() > 0) {
        closeFactionModal();
        updateUI();
        triggerFactionAttack();
        saveGame();
    } else {
        updateUI();
        openFactionModal();
        saveGame();
    }
}

function endGame(died = false, deathCause = 'police') {
    clearSavedGame();
    hideAllPopups();
    menuEntered = false;
    updateChristmasTheme();
    if (died) {
        isPlayerDead = true;
        clearAvatarReaction();
        updatePlayerAvatar();
    }
    const modal = document.getElementById('gameover-modal');
    modal.classList.remove('hidden');
    playGameSound(died ? 'defeat' : 'victory');

    const iconBox = document.getElementById('gameover-icon-box');
    const title = document.getElementById('gameover-title');
    const subtitle = document.getElementById('gameover-subtitle');

    const finalCash = state.cash;
    const finalBank = state.bank;
    const finalDebt = state.debt;
    const totalScore = finalCash + finalBank - finalDebt;
    const endedDay = hasDayLimit() ? Math.min(state.day, state.maxDays) : state.day;
    // Free Play ends only by death or by choosing RETIRE in the Trap House.
    const retired = !died && state.mode === RUN_MODES.freeplay.id;
    const runResult = died ? (deathCause === 'faction' ? 'faction' : deathCause === 'addiction' ? 'addiction' : 'police') : (retired ? 'retired' : 'survived');

    if (died) {
        const deadAvatar = document.createElement('img');
        deadAvatar.src = AVATAR_EMOTIONS.dead;
        deadAvatar.alt = 'Player avatar: dead';
        deadAvatar.className = 'w-full h-full object-contain rounded-full';
        iconBox.replaceChildren(deadAvatar);
        iconBox.className = "w-20 h-20 bg-rose-500/10 border border-rose-500 rounded-full flex items-center justify-center mb-5 overflow-hidden";
        title.textContent = "WASTED";
        title.className = "text-2xl font-black text-rose-500 tracking-wider";
        const faction = getFactionForLocation(state.location);
        subtitle.textContent = deathCause === 'faction' && faction
            ? `The ${faction.name} got you. Game ended on Day ${endedDay}`
            : deathCause === 'addiction'
                ? `Your addiction killed you. Game ended on Day ${endedDay}`
                : `Officer Hardass got you. Game ended on Day ${endedDay}`;
    } else if (retired) {
        iconBox.innerHTML = '<svg class="icon w-10 h-10 text-emerald-400" aria-hidden="true"><use href="#i-trophy"></use></svg>';
        iconBox.className = "w-20 h-20 bg-emerald-500/10 border border-emerald-500 rounded-full flex items-center justify-center mb-5";
        title.textContent = "RETIRED";
        title.className = "text-2xl font-black text-emerald-400 tracking-wider";
        subtitle.textContent = `You retired on Day ${endedDay}. Your final score is locked in.`;
    } else {
        iconBox.innerHTML = '<svg class="icon w-10 h-10 text-amber-500" aria-hidden="true"><use href="#i-trophy"></use></svg>';
        iconBox.className = "w-20 h-20 bg-amber-500/10 border border-amber-500 rounded-full flex items-center justify-center mb-5";
        title.textContent = "30 DAYS COMPLETED!";
        title.className = "text-2xl font-black text-slate-100 tracking-wider";
        subtitle.textContent = "You survived 30 days on the streets!";
    }

    const rankText = getScoreRank(totalScore);

    document.getElementById('end-cash').textContent = formatMoney(finalCash);
    document.getElementById('end-bank').textContent = formatMoney(finalBank);
    document.getElementById('end-debt').textContent = formatMoney(finalDebt);
    document.getElementById('end-total').textContent = formatMoney(totalScore);
    document.getElementById('end-rank').textContent = `RANK: ${rankText}`;
    const endMode = document.getElementById('end-mode');
    if (endMode) endMode.textContent = getRunMode().name;
    const respectRank = getRespectRank();
    document.getElementById('end-respect').textContent = `${respectRank.name} • ${state.respect} respect`;

    if (!currentRunSummary) {
        if (state.mode === DAILY_MODE_ID) {
            const dateKey = isValidDailyDateKey(state.dailyDate) ? state.dailyDate : getDailyDateKey();
            recordDailyResult(dateKey, {
                score: totalScore,
                day: endedDay,
                respect: state.respect,
                result: runResult,
                location: state.location,
                playedAt: Date.now()
            });
        }
        currentRunSummary = recordRun(totalScore, runResult);
    }
    renderRunHistory(currentRunSummary);
    renderDailyHistory();
    renderCareer();
    renderRunRecap({ totalScore, endedDay, runResult, rankText });

    const dailyRecord = state.mode === DAILY_MODE_ID
        ? getDailyResult(isValidDailyDateKey(state.dailyDate) ? state.dailyDate : getDailyDateKey())
        : null;
    const dailyWrap = document.getElementById('daily-result-wrap');
    if (dailyWrap) dailyWrap.classList.toggle('hidden', !dailyRecord);
    if (dailyRecord) {
        const dateEl = document.getElementById('daily-result-date');
        if (dateEl) dateEl.textContent = formatDailyDate(dailyRecord.date, true);
        const lineEl = document.getElementById('daily-share-line');
        if (lineEl) lineEl.textContent = buildDailyShareLine(dailyRecord);
        const shareBtn = document.getElementById('daily-share-btn');
        if (shareBtn) shareBtn.textContent = 'COPY RESULT';
        const shareStatus = document.getElementById('daily-share-status');
        if (shareStatus) {
            shareStatus.classList.add('hidden');
            shareStatus.textContent = '';
        }
    }

    const freePlayWrap = document.getElementById('gameover-freeplay-wrap');
    if (freePlayWrap) freePlayWrap.classList.toggle('hidden', died || state.mode === RUN_MODES.freeplay.id || state.mode === DAILY_MODE_ID);
    selectedRunMode = state.mode === 'hard' ? 'hard' : DEFAULT_RUN_MODE;
    renderRunModePicker();
}

function playAgain() {
    initGame(selectedRunMode);
}

function startSelectedRun() {
    const modeId = selectedRunMode;
    dismissHowToPlay();
    initGame(modeId);
}

// Reopen the how-to-play guide during a run. Closing it keeps the run as it is.
function openHelp() {
    openHowToPlay(true);
}

function closeHelp() {
    dismissHowToPlay();
    document.getElementById('help-btn')?.focus({ preventScroll: true });
}

function handleHowToAction() {
    if (howToPlayForHelp) {
        closeHelp();
        return;
    }
    startSelectedRun();
}

function openRestartConfirm() {
    const modal = document.getElementById('restart-confirm-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    // Focus Cancel so an accidental Enter or Space keeps the run.
    document.getElementById('restart-cancel-btn')?.focus({ preventScroll: true });
}

function closeRestartConfirm() {
    const modal = document.getElementById('restart-confirm-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    document.querySelector('button[aria-label="Restart Game"]')?.focus({ preventScroll: true });
}

function openRetireConfirm() {
    if (state.mode !== RUN_MODES.freeplay.id) return;
    const modal = document.getElementById('retire-confirm-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    document.getElementById('retire-cancel-btn')?.focus({ preventScroll: true });
}

function closeRetireConfirm() {
    const modal = document.getElementById('retire-confirm-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    document.getElementById('retire-btn')?.focus({ preventScroll: true });
}

function retireFreePlay() {
    if (state.mode !== RUN_MODES.freeplay.id) return;
    endGame(false);
}

function openQuitConfirm() {
    const modal = document.getElementById('quit-confirm-modal');
    if (!modal) return;
    // The How To Play screen marks other overlays inert. Take over so taps work.
    setModalInertState(modal);
    modal.classList.remove('hidden');
    // Focus Cancel so an accidental tap or Enter keeps the game open.
    document.getElementById('quit-cancel-btn')?.focus({ preventScroll: true });
    // While the dialog is open, a close request cancels it (returns to the game).
    if ('CloseWatcher' in window && !quitModalWatcher) {
        try {
            quitModalWatcher = new CloseWatcher();
            quitModalWatcher.addEventListener('close', () => {
                quitModalWatcher = null;
                closeQuitConfirm();
            });
        } catch (e) {
            quitModalWatcher = null;
        }
    }
}

function closeQuitConfirm() {
    const modal = document.getElementById('quit-confirm-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    if (quitModalWatcher) {
        destroyWatcher(quitModalWatcher);
        quitModalWatcher = null;
    }
    const howto = document.getElementById('howto-modal');
    if (howto && !howto.classList.contains('hidden')) {
        setModalInertState(howto);
    } else {
        clearModalInertState(modal);
    }
    // Re-arm the root watcher so the next Back opens the dialog again.
    armRootBackWatcher();
}

function confirmQuitApp() {
    saveGame();
    closeQuitConfirm();
    // Remove the root watcher so a failed window.close() still lets Back close the app.
    if (rootBackWatcher) {
        destroyWatcher(rootBackWatcher);
        rootBackWatcher = null;
    }
    // CloseWatcher path keeps history at one entry, so window.close() can quit.
    window.close();
    // Fallback for browsers without CloseWatcher: use the spare history entry.
    if (!('CloseWatcher' in window)) {
        quitConfirmed = true;
        history.back();
    }
}

function restartRun() {
    initGame(state.mode === RUN_MODES.freeplay.id ? DEFAULT_RUN_MODE : state.mode);
}

function continueFreePlay() {
    if (state.mode === RUN_MODES.freeplay.id || state.mode === DAILY_MODE_ID) return;
    state.mode = RUN_MODES.freeplay.id;
    state.maxDays = RUN_MODES.freeplay.dayLimit;
    currentRunSummary = null;
    document.getElementById('gameover-modal').classList.add('hidden');
    highlightNav('market');
    // Do not refresh prices here. Free Play starts with the prices from the last day.
    updateUI();
    updateTicker(`FREE PLAY — no day limit. Your debt stops growing and the bank pays no interest. Retire from the Trap House when you want.`);
    saveGame();
}

