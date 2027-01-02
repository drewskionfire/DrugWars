
function getRunMode(modeId = state.mode) {
    return RUN_MODES[modeId] || RUN_MODES[DEFAULT_RUN_MODE];
}

function hasDayLimit() {
    return state.maxDays !== null && state.maxDays !== undefined;
}

// Travel and the clinic both spend one day. The last day uses one rule for
// both: the action still works, the day advances past the limit, and the run
// ends after it.
function isLastRunDay() {
    return hasDayLimit() && state.day >= state.maxDays;
}

function isPastLastRunDay() {
    return hasDayLimit() && state.day > state.maxDays;
}

function getRunModeRaidBonus() {
    return getRunMode().raidBonus || 0;
}

function getDailyDateKey(date = new Date()) {
    const parsed = date instanceof Date ? date : new Date(date);
    if (!parsed || Number.isNaN(parsed.getTime())) return '';
    return parsed.toISOString().slice(0, 10);
}

function isValidDailyDateKey(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    const parsed = new Date(`${key}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === key;
}

const DAILY_MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function formatDailyDate(dateKey, includeYear = false) {
    if (!isValidDailyDateKey(dateKey)) return '';
    const [year, month, day] = dateKey.split('-').map(Number);
    const base = `${DAILY_MONTH_NAMES[month - 1]} ${day}`;
    return includeYear ? `${base}, ${year}` : base;
}

function getDailyInitialRandomState(dateKey) {
    const text = `drug-wars-daily-v1:${dateKey}`;
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) || 0x9e3779b9;
}

// Daily runs use a seeded stream. Normal runs keep using Math.random.
function gameRandom() {
    if (state.mode === DAILY_MODE_ID && isValidDailyDateKey(state.dailyDate)) {
        let nextState = (state.dailyRngState + 0x6D2B79F5) >>> 0;
        state.dailyRngState = nextState;
        let value = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
        value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    }
    return Math.random();
}

function getRunModeBadge(modeId = state.mode) {
    const mode = getRunMode(modeId);
    if (mode.id === DAILY_MODE_ID) {
        const dateKey = state.mode === DAILY_MODE_ID && state.dailyDate ? state.dailyDate : getDailyDateKey();
        return `DAILY CHALLENGE — ${formatDailyDate(dateKey) || dateKey}`;
    }
    return mode.badge;
}

function isDangerousLocation(loc) {
    const entry = LOCATIONS.find(item => item.name === loc);
    return Boolean(entry && entry.danger);
}

function getFactionForState(stateCode) {
    return STATE_FACTIONS[stateCode] || null;
}

function getFactionForLocation(loc) {
    const entry = LOCATIONS.find(item => item.name === loc);
    return entry ? getFactionForState(entry.state) : null;
}

function getLocationStateName(loc) {
    const entry = LOCATIONS.find(item => item.name === loc);
    return entry ? (STATE_NAMES[entry.state] || entry.state) : '';
}

function getDrugIconMarkup(drug, sizeClass = 'w-5 h-5') {
    if (!drug || !drug.icon) return '';
    return `<img src="${drug.icon}" alt="" data-drug-icon="${drug.id}" draggable="false" class="icon ${sizeClass} object-contain shrink-0">`;
}

function isDrugAvailableInLocation(drugId, loc) {
    return LOCATION_NAMES.includes(loc) && DRUG_DATA.some(drug => drug.id === drugId);
}

function getDrugAvailabilityHelpText() {
    return `Every regular drug is sold in every city. Each state faction also sells its own exclusive drug in its state. Compare Prices shows today's buy price for every regular drug in all ${LOCATION_NAMES.length} cities, with arrows against your current city.`;
}

function getAllDrugs() {
    return ALL_DRUGS;
}

function findDrug(drugId) {
    return getAllDrugs().find(drug => drug.id === drugId) || null;
}

function isFactionExclusiveDrug(drugId) {
    return FACTIONS.some(faction => faction.exclusiveDrug.id === drugId);
}

function getDrugClassification(drug) {
    return DRUG_CLASSES[drug && drug.classification] || DRUG_CLASSES.low;
}

function isHighlyAddictiveDrug(drug) {
    return getDrugClassification(drug).highlyAddictive === true;
}

// Per-drug come-down days. The drug's high block sets the value; if missing,
// the drug's classification sets the default.
function getComeDownDays(drug) {
    const perDrug = drug && drug.high ? drug.high.comeDownDays : undefined;
    const value = Number.isInteger(perDrug) ? perDrug : getDrugClassification(drug).comeDownDays;
    return Number.isInteger(value) && value >= 0 ? value : DEFAULT_COME_DOWN_DAYS;
}

function getMaxComeDownDays() {
    return Math.max(DEFAULT_COME_DOWN_DAYS, ...getAllDrugs().map(getComeDownDays));
}

function getActiveHigh() {
    if (!state.high) return null;
    const drug = findDrug(state.high.drugId);
    if (!drug || !drug.high || state.high.remaining <= 0) return null;
    const dose = clamp(state.high.dose || 1, 1, HIGH_MAX_DOSE);
    return { drug, high: drug.high, remaining: state.high.remaining, dose };
}

function getToleranceMultiplier(dose) {
    if (dose >= HIGH_MAX_DOSE) return 0.25;
    if (dose === 2) return 0.5;
    return 1;
}

function getToleranceEffects(drug, dose) {
    const mult = getToleranceMultiplier(dose);
    if (mult === 1) return drug.high.effects;
    const scaled = {};
    Object.entries(drug.high.effects).forEach(([key, value]) => {
        if (key.endsWith('Mult')) {
            scaled[key] = Math.round((1 + (value - 1) * mult) * 1000) / 1000;
        } else if (key === 'healthPerDay') {
            scaled[key] = Math.round(value * mult);
        } else {
            scaled[key] = Math.round(value * mult * 10000) / 10000;
        }
    });
    return scaled;
}

function getHighModifiers() {
    const active = getActiveHigh();
    if (!active) {
        if (state.comeDown > 0) {
            return { ...DEFAULT_HIGH_MODIFIERS, fightBonus: -COME_DOWN_PENALTY, escapeBonus: -COME_DOWN_PENALTY };
        }
        return { ...DEFAULT_HIGH_MODIFIERS };
    }
    return { ...DEFAULT_HIGH_MODIFIERS, ...getToleranceEffects(active.drug, active.dose) };
}

function startDrugHigh(drug) {
    if (!drug || !drug.high) return;
    const active = getActiveHigh();
    const isRepeat = active && active.drug.id === drug.id;
    const dose = isRepeat ? Math.min(HIGH_MAX_DOSE, active.dose + 1) : 1;
    // The city where the drug is used keeps the high's sale bonus out, so
    // buying and selling in the same city never makes a resale loop.
    state.high = { drugId: drug.id, remaining: drug.high.days, dose, city: state.location };
    state.sellHighLockedCities = [];
    state.comeDown = 0;
    if (state.addiction && state.addiction.drugId === drug.id) {
        // Taking the drug resets the 20-minute reminder countdown.
        state.addiction.lastReminderAt = Date.now();
    }
    trackAddictiveDrugUse(drug);
}

// Called once per new day (travel or clinic). Applies the per-day health change
// for the high that was active on that day, then uses up one high day. Health
// never drops below 1.
function advanceHighDay() {
    const active = getActiveHigh();
    if (state.comeDown > 0) state.comeDown -= 1;
    if (!active) {
        state.high = null;
        return;
    }
    const healthPerDay = getToleranceEffects(active.drug, active.dose).healthPerDay || 0;
    if (healthPerDay < 0) {
        state.health = Math.max(1, state.health + healthPerDay);
    } else if (healthPerDay > 0) {
        state.health = Math.min(state.maxHealth, state.health + healthPerDay);
    }
    state.high.remaining -= 1;
    if (state.high.remaining <= 0) {
        state.high = null;
        state.comeDown = getComeDownDays(active.drug);
    }
}

// Shows a short recap in the message toast. The report never replaces a
// shipment or job message, and it closes when a popup opens.
function showEndOfDayReport() {
    if (isPastLastRunDay()) return;
    showGameMessage(`End of Day ${state.day - 1}: Cash ${formatMoney(state.cash)} • Debt ${formatMoney(state.debt)} • Bank ${formatMoney(state.bank)} • Health ${state.health}/${state.maxHealth}`, 'info');
    endOfDayReportVisible = true;
}

function dismissEndOfDayReport() {
    if (!endOfDayReportVisible) return;
    dismissGameMessage();
}

// Advances one day for any action that spends a day (travel, clinic, or rehab).
function advanceDay(showReport = true) {
    state.day += 1;
    // Free Play has no day limit, so debt and bank interest do not grow there.
    // With no bank interest, borrowed cash cannot grow for free while debt stays fixed.
    const isFreePlay = state.mode === RUN_MODES.freeplay.id;
    if (!isFreePlay) {
        state.debt = Math.floor(state.debt * (1 + DAILY_DEBT_RATE));
        state.bank = Math.floor(state.bank * (1 + DAILY_BANK_RATE));
    }
    state.dangerSaleUsed = false;
    advanceHighDay();
    advanceJobDay();
    if (showReport) {
        if (suppressNextEndOfDayReport) suppressNextEndOfDayReport = false;
        else showEndOfDayReport();
    }
}

function formatHighEffects(high) {
    return `Bonus: ${high.bonus}. Downside: ${high.downside}.`;
}

function formatAddictionCountdown(ms) {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

// A highly addictive drug used on 3 or more game days in a row makes the
// player addicted to that drug. A later day resets the streak.
function trackAddictiveDrugUse(drug) {
    if (!isHighlyAddictiveDrug(drug) || state.addiction) return;
    const last = state.addictiveStreak;
    if (last && last.drugId === drug.id && last.day === state.day) {
        // A second dose on the same day does not add a day to the streak.
    } else if (last && last.drugId === drug.id && last.day === state.day - 1) {
        state.addictiveStreak = { drugId: drug.id, day: state.day, streak: last.streak + 1 };
    } else {
        state.addictiveStreak = { drugId: drug.id, day: state.day, streak: 1 };
    }
    if (state.addictiveStreak.streak >= ADDICTION_STREAK_DAYS) becomeAddicted(drug);
}

function becomeAddicted(drug) {
    if (!drug || state.addiction) return;
    state.addiction = { drugId: drug.id, lastReminderAt: Date.now(), outOfStockSince: null, lastSeenAt: null, lastAliveAt: Date.now() };
}

function getAddictionInfo() {
    if (!state.addiction) return null;
    const drug = findDrug(state.addiction.drugId);
    if (!drug) return null;
    return { ...state.addiction, drug };
}

// Only a Rehab Center can cure an addiction. The Rehab Center will call this
// when its cure options are built.
function cureAddiction() {
    if (!state.addiction) return false;
    state.addiction = null;
    state.addictiveStreak = null;
    addictionPauseSavePending = false;
    document.getElementById('addiction-reminder-modal')?.classList.add('hidden');
    document.getElementById('addiction-warning-modal')?.classList.add('hidden');
    updateUI();
    saveGame();
    return true;
}

function isAnyModalOpen(exceptId = null) {
    return MODAL_IDS.some(id => id !== exceptId && !document.getElementById(id)?.classList.contains('hidden'));
}

function isAddictionPaused() {
    return addictionPauseStartedAt !== null;
}

// While paused, the countdown holds at the moment the pause started.
function getAddictionDisplayNow(now = Date.now()) {
    if (!isAddictionPaused()) return now;
    return Math.min(now, addictionPauseStartedAt);
}

// Move the addiction deadlines forward by a pause time.
function shiftAddictionDeadlines(ms) {
    if (!state.addiction || ms <= 0) return;
    state.addiction.lastReminderAt += ms;
    if (state.addiction.outOfStockSince !== null) state.addiction.outOfStockSince += ms;
}

function isArrivalPopupOpen() {
    return ARRIVAL_POPUP_MODAL_IDS.some(id => {
        const modal = document.getElementById(id);
        return Boolean(modal && !modal.classList.contains('hidden'));
    });
}

// Pause the addiction timers while the Rehab Center modal or an arrival popup
// is open, or the app is hidden. On resume, move the deadlines forward by the
// paused time so no timer time is used up while paused.
function syncAddictionPauseState(now = Date.now()) {
    const rehabModal = document.getElementById('rehab-modal');
    const rehabOpen = Boolean(rehabModal && !rehabModal.classList.contains('hidden'));
    if (rehabOpen) addictionPauseReasons.add('rehab');
    else addictionPauseReasons.delete('rehab');
    // A saved arrival that has not reopened yet also pauses the timers.
    const arrivalOpen = Boolean(state.pendingArrival) || isArrivalPopupOpen();
    if (arrivalOpen) addictionPauseReasons.add('arrival');
    else addictionPauseReasons.delete('arrival');
    if (document.hidden === true) addictionPauseReasons.add('hidden');
    else addictionPauseReasons.delete('hidden');
    if (addictionPauseReasons.size > 0) {
        if (addictionPauseStartedAt === null) addictionPauseStartedAt = now;
        // Save the pause start so a close or reload can move the deadlines
        // forward by the paused time.
        if (addictionPauseReasons.has('hidden') && state.addiction && state.addiction.lastSeenAt === null) {
            state.addiction.lastSeenAt = addictionPauseStartedAt;
            state.addiction.lastAliveAt = addictionPauseStartedAt;
            saveGame();
        }
        return 0;
    }
    if (addictionPauseStartedAt === null) return 0;
    const pausedMs = Math.max(0, now - addictionPauseStartedAt);
    addictionPauseStartedAt = null;
    if (!state.addiction) return 0;
    shiftAddictionDeadlines(pausedMs);
    state.addiction.lastSeenAt = null;
    state.addiction.lastAliveAt = now;
    addictionPauseSavePending = true;
    return pausedMs;
}

// After a close, crash, or reload, move the deadlines forward by the time
// since the saved pause start or the last-seen save. If the app is still
// hidden, the next timer check starts a new hidden pause from now.
function resumeAddictionHiddenPause(now = Date.now()) {
    if (!state.addiction) return;
    const seenAt = typeof state.addiction.lastSeenAt === 'number'
        ? state.addiction.lastSeenAt
        : state.addiction.lastAliveAt;
    if (typeof seenAt === 'number') {
        shiftAddictionDeadlines(Math.max(0, now - seenAt));
    }
    state.addiction.lastSeenAt = null;
    state.addiction.lastAliveAt = now;
    saveGame({ skipBackup: true });
}

// Save the last-seen time on a short interval. If the app closes or crashes
// with no hide event, the next load moves the deadlines forward by the time
// since this save, so time while closed cannot kill the player.
function saveAddictionLastSeen(now = Date.now()) {
    if (!state.addiction || isPlayerDead) return;
    state.addiction.lastAliveAt = now;
    saveGame({ skipBackup: true });
}

function showAddictionReminder(drug) {
    hideAllPopups();
    const modal = document.getElementById('addiction-reminder-modal');
    if (!modal) return;
    const title = document.getElementById('addiction-reminder-title');
    if (title) title.textContent = `ADDICTION: ${drug.name}`;
    const text = document.getElementById('addiction-reminder-text');
    if (text) text.textContent = `You are addicted to ${drug.name}. Take more now to hold off the craving.`;
    const takeBtn = document.getElementById('addiction-take-btn');
    if (takeBtn) takeBtn.textContent = `TAKE 1 ${drug.name}`;
    modal.classList.remove('hidden');
    renderAddictionState();
}

function showAddictionWarning(drug) {
    hideAllPopups();
    const modal = document.getElementById('addiction-warning-modal');
    if (!modal) return;
    const title = document.getElementById('addiction-warning-title');
    if (title) title.textContent = `OUT OF ${drug.name}`;
    const text = document.getElementById('addiction-warning-text');
    if (text) {
        text.textContent = `You are addicted to ${drug.name} and have none left. Buy more or go to a Rehab Center before the timer ends, or your health drops to 0 and you die.`;
    }
    const buyBtn = document.getElementById('addiction-buy-btn');
    if (buyBtn) buyBtn.textContent = `BUY MORE ${drug.name}`;
    modal.classList.remove('hidden');
    renderAddictionState();
}

function dismissAddictionReminder() {
    document.getElementById('addiction-reminder-modal')?.classList.add('hidden');
}

function dismissAddictionWarning() {
    document.getElementById('addiction-warning-modal')?.classList.add('hidden');
    renderAddictionState();
}

function goBuyAddictionDrug() {
    const info = getAddictionInfo();
    if (!info) return;
    document.getElementById('addiction-warning-modal')?.classList.add('hidden');
    if (isDrugAvailableInLocation(info.drug.id, state.location)) openStreetMarketModal();
    else openTravelModal();
}

function renderAddictionState(now = Date.now()) {
    now = getAddictionDisplayNow(now);
    const row = document.getElementById('addiction-status-row');
    if (!row) return;
    const info = getAddictionInfo();
    if (!info || isPlayerDead) {
        row.classList.add('hidden');
        return;
    }
    row.classList.remove('hidden');
    const drugEl = document.getElementById('stat-addiction-drug');
    const timerEl = document.getElementById('stat-addiction-timer');
    const noteEl = document.getElementById('stat-addiction-note');
    const owned = state.inventory[info.drug.id] ?? 0;
    if (drugEl) drugEl.textContent = info.drug.name;
    const warningTimer = document.getElementById('addiction-warning-timer');
    if (owned > 0) {
        const nextIn = Math.max(0, Math.min(ADDICTION_REMINDER_MS, ADDICTION_REMINDER_MS - (now - info.lastReminderAt)));
        if (timerEl) timerEl.textContent = `DOSE IN ${formatAddictionCountdown(nextIn)}`;
        if (noteEl) noteEl.textContent = `Take more ${info.drug.name} or risk running out. Only a Rehab Center can cure addiction.`;
    } else {
        const outSince = info.outOfStockSince ?? now;
        const left = Math.max(0, Math.min(ADDICTION_DEATH_MS, ADDICTION_DEATH_MS - (now - outSince)));
        if (timerEl) timerEl.textContent = `DIE IN ${formatAddictionCountdown(left)}`;
        if (noteEl) noteEl.textContent = `Out of ${info.drug.name}. Buy more or go to a Rehab Center before the timer ends.`;
        if (warningTimer) warningTimer.textContent = formatAddictionCountdown(left);
    }
}

function dieFromAddiction() {
    state.health = 0;
    state.addiction = null;
    state.addictiveStreak = null;
    endGame(true, 'addiction');
}

// Real-time addiction check. Runs every second and after stock changes.
// A reminder shows every 20 minutes while the player has the drug. When out of
// stock, a warning shows and the player dies 10 minutes later unless they buy
// more of the drug or cure the addiction at a Rehab Center.
function checkAddictionTimers(now = Date.now()) {
    const pausedMs = syncAddictionPauseState(now);
    if (isPlayerDead) {
        addictionPauseSavePending = false;
        renderAddictionState(now);
        return;
    }
    const info = getAddictionInfo();
    if (!info) {
        addictionPauseSavePending = false;
        renderAddictionState(now);
        return;
    }
    const owned = state.inventory[info.drug.id] ?? 0;
    if (isAddictionPaused()) {
        // Start the out-of-stock clock while paused too. The pause time is added
        // back on resume, and the warning waits until the pause ends.
        if (owned <= 0 && state.addiction.outOfStockSince === null) {
            state.addiction.outOfStockSince = now;
            saveGame();
        }
        renderAddictionState(now);
        return;
    }
    if (pausedMs > 0 || addictionPauseSavePending) {
        addictionPauseSavePending = false;
        saveGame();
    }
    if (owned > 0) {
        let changed = false;
        if (state.addiction.outOfStockSince !== null) {
            state.addiction.outOfStockSince = null;
            document.getElementById('addiction-warning-modal')?.classList.add('hidden');
            changed = true;
        }
        if (now - state.addiction.lastReminderAt >= ADDICTION_REMINDER_MS && !state.pendingArrival) {
            state.addiction.lastReminderAt = now;
            showAddictionReminder(info.drug);
            changed = true;
        }
        if (changed) saveGame();
    } else if (state.addiction.outOfStockSince === null) {
        state.addiction.outOfStockSince = now;
        if (!state.pendingArrival) showAddictionWarning(info.drug);
        saveGame();
    } else if (now - state.addiction.outOfStockSince >= ADDICTION_DEATH_MS) {
        dieFromAddiction();
        return;
    } else {
        const warning = document.getElementById('addiction-warning-modal');
        if (warning && warning.classList.contains('hidden') && !state.pendingArrival && !isAnyModalOpen()) {
            showAddictionWarning(info.drug);
        }
    }
    renderAddictionState(now);
}

function handleAddictionVisibilityChange() {
    checkAddictionTimers(Date.now());
}

function getFactionReputation(faction) {
    return state.reputation[faction.state] ?? 0;
}

function getFactionStatusValue(reputation) {
    if (reputation <= FACTION_HOSTILE_THRESHOLD) return FACTION_STATUS.HOSTILE;
    if (reputation >= FACTION_FRIENDLY_THRESHOLD) return FACTION_STATUS.FRIENDLY;
    return FACTION_STATUS.NEUTRAL;
}

function getFactionStatusForLocation(loc) {
    const faction = getFactionForLocation(loc);
    return faction ? getFactionStatusValue(getFactionReputation(faction)) : FACTION_STATUS.NEUTRAL;
}

function formatFactionReputation(reputation) {
    return reputation > 0 ? `+${reputation}` : `${reputation}`;
}

// Position on the -50 to +50 scale: -50 is 0% and +50 is 100%.
function getFactionReputationScalePercent(reputation) {
    const span = FACTION_MAX_REPUTATION - FACTION_MIN_REPUTATION;
    const clamped = clamp(reputation, FACTION_MIN_REPUTATION, FACTION_MAX_REPUTATION);
    return ((clamped - FACTION_MIN_REPUTATION) / span) * 100;
}

// Faction traits apply in every city of the faction's state, at any
// reputation status. Each faction has a perk and a cost, so its state plays
// differently from the others.
function getFactionShippingBonus(loc = state.location) {
    const faction = getFactionForLocation(loc);
    return faction && faction.shippingBonus ? faction.shippingBonus : 0;
}

function getFactionFriendlyBenefit(faction) {
    return faction ? FACTION_FRIENDLY_BENEFITS[faction.state] || null : null;
}

function getFactionFriendlyBenefitText(faction, status = getFactionStatusValue(getFactionReputation(faction))) {
    const benefit = getFactionFriendlyBenefit(faction);
    if (!benefit) return '';
    const prefix = status === FACTION_STATUS.FRIENDLY
        ? 'Earned: '
        : `Reach Friendly status (+${FACTION_FRIENDLY_THRESHOLD} rep) to earn: `;
    return `${prefix}${benefit.summary}`;
}

function isFactionFriendlyAtLocation(loc) {
    return getFactionStatusForLocation(loc) === FACTION_STATUS.FRIENDLY;
}

function getFriendlyBenefitForLocation(loc) {
    if (!isFactionFriendlyAtLocation(loc)) return null;
    return getFactionFriendlyBenefit(getFactionForLocation(loc));
}

function getShippingFee(method, loc = state.location) {
    const faction = getFactionForLocation(loc);
    const feeMult = faction && faction.shippingFeeMult ? faction.shippingFeeMult : 1;
    const friendlyBenefit = getFriendlyBenefitForLocation(loc);
    const benefitMult = friendlyBenefit && friendlyBenefit.shippingFeeMult ? friendlyBenefit.shippingFeeMult : 1;
    return Math.floor((SHIPPING_COSTS[method] ?? 0) * feeMult * benefitMult);
}

function getShippingSuccessChance(method, loc = state.location) {
    const base = method === 'courier' ? 0.6 : method === 'boat' ? 0.75 : 1;
    if (method !== 'courier' && method !== 'boat') return base;
    return Math.min(1, base + getFactionShippingBonus(loc));
}

function getFactionBuyMultiplier(loc) {
    const faction = getFactionForLocation(loc);
    return faction && faction.buyMult ? faction.buyMult : 1;
}

function getFactionSellCut(loc) {
    const faction = getFactionForLocation(loc);
    return faction && faction.sellCut ? faction.sellCut : 0;
}

function getFactionFineMultiplier(loc) {
    const faction = getFactionForLocation(loc);
    return faction && faction.fineMult ? faction.fineMult : 1;
}

function getFactionRaidDelta(loc) {
    const faction = getFactionForLocation(loc);
    return faction && faction.raidDelta ? faction.raidDelta : 0;
}

function getFactionTraitRules(faction) {
    const perks = [];
    const costs = [];
    if (!faction) return { perks, costs };
    Object.entries(faction.sourceDiscounts || {}).forEach(([drugId, discount]) => {
        const drug = findDrug(drugId);
        if (!drug) return;
        const drugName = drug.name.toLowerCase().replace(/\b[a-z]/g, letter => letter.toUpperCase());
        const percent = Math.round(discount * 100);
        perks.push(`${drugName} costs ${percent}% less to buy and sells for ${percent}% less here.`);
    });
    if (faction.policeSway) {
        perks.push(`Police raids are ${Math.round(faction.policeSway * 100)}% less likely here.`);
        perks.push('This police bonus also blocks extra police attention from drug highs.');
    }
    if (faction.shippingBonus) {
        const pct = Math.round(faction.shippingBonus * 100);
        const courierPct = Math.round((0.6 + faction.shippingBonus) * 100);
        const boatPct = Math.round((0.75 + faction.shippingBonus) * 100);
        perks.push(`Shipments sent from this state arrive safely ${pct}% more often (courier ${courierPct}%, boat ${boatPct}%).`);
    }
    if (faction.buyMult && faction.buyMult !== 1) {
        const pct = Math.round(Math.abs(1 - faction.buyMult) * 100);
        if (faction.buyMult < 1) perks.push(`Regular goods cost ${pct}% less to buy here.`);
        else costs.push(`Regular goods cost ${pct}% more to buy here.`);
    }
    if (faction.sellCut) {
        costs.push(`Sales pay ${Math.round(faction.sellCut * 100)}% less here.`);
    }
    if (faction.fineMult && faction.fineMult !== 1) {
        const pct = Math.round(Math.abs(1 - faction.fineMult) * 100);
        if (faction.fineMult < 1) perks.push(`Fines are ${pct}% lower here.`);
        else costs.push(`Fines are ${pct}% higher here.`);
    }
    if (faction.raidDelta) {
        const pct = Math.round(Math.abs(faction.raidDelta) * 100);
        if (faction.raidDelta > 0) costs.push(`Police raids are ${pct}% more likely here.`);
        else perks.push(`Police raids are ${pct}% less likely here.`);
    }
    if (faction.shippingFeeMult && faction.shippingFeeMult !== 1) {
        const pct = Math.round(Math.abs(1 - faction.shippingFeeMult) * 100);
        if (faction.shippingFeeMult > 1) costs.push(`Shipping fees from this state are ${pct}% higher.`);
        else perks.push(`Shipping fees from this state are ${pct}% lower.`);
    }
    return { perks, costs };
}

function adjustFactionReputation(loc, delta) {
    const faction = getFactionForLocation(loc);
    if (!faction) return;
    const current = getFactionReputation(faction);
    state.reputation[faction.state] = clamp(current + delta, FACTION_MIN_REPUTATION, FACTION_MAX_REPUTATION);
    ensureActiveJob();
    checkCareerBadges();
}

function getFriendlyDiscount(drugId) {
    return isFactionExclusiveDrug(drugId) ? FACTION_EXCLUSIVE_FRIENDLY_DISCOUNT : FRIENDLY_BUY_DISCOUNT;
}

function getSourceDiscountForLocation(drugId, loc) {
    if (isFactionExclusiveDrug(drugId)) return 0;
    const faction = getFactionForLocation(loc);
    return faction && faction.sourceDiscounts ? (faction.sourceDiscounts[drugId] || 0) : 0;
}

function getAccountedDrugsForLocation(loc) {
    const faction = getFactionForLocation(loc);
    const available = DRUG_DATA.filter(drug => isDrugAvailableInLocation(drug.id, loc));
    if (!faction) return available;
    return [...available, faction.exclusiveDrug];
}

function getRespectRankIndex() {
    let index = 0;
    RESPECT_RANKS.forEach((rank, i) => {
        if (state.respect >= rank.threshold) index = i;
    });
    return index;
}

function getRespectRank() {
    return RESPECT_RANKS[getRespectRankIndex()];
}

function hasRespectPerk(minRankIndex) {
    return getRespectRankIndex() >= minRankIndex;
}

function addRespect(amount) {
    const gained = Math.floor(amount);
    if (!Number.isFinite(gained) || gained <= 0) return 0;
    const rankBefore = getRespectRankIndex();
    state.respect += gained;
    if (getRespectRankIndex() > rankBefore) {
        showRankUpTicker(getRespectRank());
    }
    checkCareerBadges();
    return gained;
}

function getFineMultiplier(mods = getHighModifiers(), loc = state.location) {
    const rankMult = hasRespectPerk(5) ? 1 - RESPECT_PERKS.FINE_REDUCTION : 1;
    const highMult = mods.fineMult;
    const friendlyBenefit = getFriendlyBenefitForLocation(loc);
    const benefitMult = friendlyBenefit && friendlyBenefit.fineMult ? friendlyBenefit.fineMult : 1;
    const factionMult = getFactionFineMultiplier(loc) * benefitMult;
    return Math.round(rankMult * highMult * factionMult * 1000) / 1000;
}

function createEmptyHeat() {
    return Object.fromEntries(FACTIONS.map(faction => [faction.state, 0]));
}

function getHeatForState(stateCode) {
    const value = state.heat && Number.isInteger(state.heat[stateCode]) ? state.heat[stateCode] : 0;
    return clamp(value, 0, HEAT_MAX);
}

function getHeatForLocation(loc = state.location) {
    return getHeatForState(getLocationStateCode(loc));
}

function getHeatRaidBonus(loc = state.location) {
    return getHeatForLocation(loc) * HEAT_RAID_PER_LEVEL;
}

function addCrimeHeat(loc = state.location) {
    const stateCode = getLocationStateCode(loc);
    if (!stateCode) return 0;
    if (!state.heat || typeof state.heat !== 'object') state.heat = createEmptyHeat();
    const next = Math.min(HEAT_MAX, getHeatForState(stateCode) + 1);
    state.heat[stateCode] = next;
    return next;
}

// A trip across a state line cools police attention in every state by 1.
function coolStateHeatOnCrossStateTravel(fromLoc, toLoc) {
    const fromState = getLocationStateCode(fromLoc);
    const toState = getLocationStateCode(toLoc);
    if (!fromState || !toState || fromState === toState) return false;
    if (!state.heat || typeof state.heat !== 'object') state.heat = createEmptyHeat();
    let cooled = false;
    FACTIONS.forEach(faction => {
        const current = getHeatForState(faction.state);
        if (current > 0) {
            state.heat[faction.state] = Math.max(0, current - HEAT_COOL_PER_CROSS_STATE_TRAVEL);
            cooled = true;
        }
    });
    return cooled;
}

function createHeatSnapshot() {
    return Object.fromEntries(FACTIONS.map(faction => [faction.state, getHeatForState(faction.state)]));
}

function getPoliceRaidChance(loc, mods = getHighModifiers()) {
    const base = isDangerousLocation(loc) ? DANGER_POLICE_RAID_CHANCE : POLICE_RAID_CHANCE;
    const faction = getFactionForLocation(loc);
    const policeSway = faction && faction.policeSway ? faction.policeSway : 0;
    // A faction with police sway blocks extra police attention from a high.
    // A high that lowers police attention still helps.
    const highAttention = policeSway > 0 ? Math.min(0, mods.raidDelta) : mods.raidDelta;
    const friendlyBenefit = getFriendlyBenefitForLocation(loc);
    const benefitRaidDelta = friendlyBenefit && friendlyBenefit.raidDelta ? friendlyBenefit.raidDelta : 0;
    return clamp(base + getRunModeRaidBonus() + highAttention - policeSway + getFactionRaidDelta(loc) + benefitRaidDelta + getHeatRaidBonus(loc), 0, 1);
}

function getPoliceEscapeChance(loc, mods = getHighModifiers()) {
    const base = isDangerousLocation(loc) ? DANGER_POLICE_ESCAPE_CHANCE : POLICE_ESCAPE_CHANCE;
    const bonus = hasRespectPerk(3) ? RESPECT_PERKS.ESCAPE_CHANCE : 0;
    const friendlyBenefit = getFriendlyBenefitForLocation(loc);
    const benefitEscape = friendlyBenefit && friendlyBenefit.escapeBonus ? friendlyBenefit.escapeBonus : 0;
    return clamp(base + bonus + benefitEscape + mods.escapeBonus, 0.05, 0.95);
}

function getPoliceBribeCost(loc) {
    const base = isDangerousLocation(loc) ? DANGER_BRIBE_COST : BRIBE_COST;
    const respectCost = hasRespectPerk(2) ? Math.floor(base * (1 - RESPECT_PERKS.BRIBE_DISCOUNT)) : base;
    const friendlyBenefit = getFriendlyBenefitForLocation(loc);
    return friendlyBenefit && friendlyBenefit.bribeMult
        ? Math.floor(respectCost * friendlyBenefit.bribeMult)
        : respectCost;
}

function getPoliceRunFineRate(loc) {
    return isDangerousLocation(loc) ? DANGER_POLICE_RUN_FINE_RATE : POLICE_RUN_FINE_RATE;
}

function getPoliceFightFineRate(loc) {
    return isDangerousLocation(loc) ? DANGER_POLICE_FIGHT_FINE_RATE : POLICE_FIGHT_FINE_RATE;
}

function hasCoal() {
    return state.coal === true;
}

// Coal's "You're a bad, bad man" bonus is granted once per player. This flag
// lives outside the run save, so new runs, reloads, loaded saves, and backup
// codes cannot grant the cash and armor bonus again.
function hasCoalBonusBeenGranted() {
    try {
        return localStorage.getItem(SANTA_COAL_GRANTED_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function markCoalBonusGranted() {
    try {
        localStorage.setItem(SANTA_COAL_GRANTED_STORAGE_KEY, '1');
    } catch {}
}

function isCoalAlreadyClaimed() {
    return hasCoal() || hasCoalBonusBeenGranted();
}

// Coal's "You're a bad, bad man" bonus: +20% to every weapon and to armor.
function getCoalEquipmentMultiplier() {
    return hasCoal() ? 1 + SANTA_EQUIPMENT_BONUS : 1;
}

function getArmorHealthBonus() {
    return Math.round(ARMOR_HEALTH_BONUS * getCoalEquipmentMultiplier());
}

// Police fight damage for a weapon and gear loadout. A gun's Damage stat is
// the base. A police fight is won when a roll from 1 to 100 is at or below
// this damage. Any loadout field that is left out uses the saved state, so a
// card can preview one gear change.
function getPoliceFightDamageWithLoadout(loadout = {}, mods = getHighModifiers()) {
    const weaponName = 'weapon' in loadout ? loadout.weapon : state.weapon;
    const hasArmor = 'hasArmor' in loadout ? loadout.hasArmor : state.hasArmor;
    const coatMax = 'coatMax' in loadout ? loadout.coatMax : state.coatMax;
    const weapon = WEAPONS.find(item => item.name === weaponName);
    let damage = weapon ? weapon.damage : UNARMED_FIGHT_DAMAGE;
    if (weapon) damage *= getCoalEquipmentMultiplier();
    const armorBonus = hasArmor ? ARMOR_FIGHT_DAMAGE_BONUS * getCoalEquipmentMultiplier() : 0;
    const coatBonus = coatMax >= MAX_COAT_CAPACITY ? COAT_FIGHT_DAMAGE_BONUS : 0;
    const bonus = hasRespectPerk(1) ? RESPECT_PERKS.FIGHT_ODDS * 100 : 0;
    const fightCap = weapon && weapon.fightDamageCap ? weapon.fightDamageCap : MAX_FIGHT_DAMAGE;
    return clamp(damage + armorBonus + coatBonus + bonus + mods.fightBonus * 100, MIN_FIGHT_DAMAGE, fightCap);
}

function getPoliceFightDamage(mods = getHighModifiers()) {
    return getPoliceFightDamageWithLoadout({}, mods);
}

// Chance to win a police fight, from the fight damage.
function getPoliceFightOddsWithLoadout(loadout = {}, mods = getHighModifiers()) {
    return getPoliceFightDamageWithLoadout(loadout, mods) / 100;
}

function getPoliceFightOdds(mods = getHighModifiers()) {
    return getPoliceFightOddsWithLoadout({}, mods);
}

function getFactionFightOdds() {
    return getPoliceFightOdds() / FACTION_TOUGHNESS;
}

function getFactionEscapeChance(loc) {
    return getPoliceEscapeChance(loc) / FACTION_TOUGHNESS;
}

function getExclusiveDrugPrice(faction, loc) {
    const status = getFactionStatusForLocation(loc);
    if (status === FACTION_STATUS.HOSTILE) return null;
    if (status === FACTION_STATUS.FRIENDLY) {
        return Math.floor(faction.exclusiveDrug.price * (1 - getFriendlyDiscount(faction.exclusiveDrug.id)));
    }
    return faction.exclusiveDrug.price;
}

function getBuyPrice(basePrice, drugId, loc, mods = getHighModifiers()) {
    let price;
    if (isFactionExclusiveDrug(drugId)) {
        const faction = getFactionForLocation(loc);
        if (!faction || faction.exclusiveDrug.id !== drugId) return null;
        price = getExclusiveDrugPrice(faction, loc);
        if (price === null) return null;
    } else {
        price = getFactionStatusForLocation(loc) === FACTION_STATUS.FRIENDLY
            ? Math.floor(basePrice * (1 - getFriendlyDiscount(drugId)))
            : basePrice;
        const sourceDiscount = getSourceDiscountForLocation(drugId, loc);
        if (sourceDiscount > 0) price = Math.floor(price * (1 - sourceDiscount));
        const factionBuyMult = getFactionBuyMultiplier(loc);
        if (factionBuyMult !== 1) price = Math.floor(price * factionBuyMult);
    }
    const buyMult = mods.buyMult;
    return buyMult === 1 ? price : Math.floor(price * buyMult);
}

// The city's base sell price includes its danger bonus only. Faction and high
// bonuses are applied later so old bonuses do not stick to known prices.
function getBaseSellPrice(price, loc) {
    return isDangerousLocation(loc) ? Math.floor(price * (1 + DANGER_SELL_BONUS)) : price;
}

// The danger bonus pays on the first sale in a dangerous city each day. The
// first sale can only happen in the current city, so the flag resets each day.
function isDangerBonusAvailable(loc) {
    return isDangerousLocation(loc) && (loc !== state.location || !state.dangerSaleUsed);
}

function getLocalBaseSellPrice(price, loc) {
    return isDangerBonusAvailable(loc) ? Math.floor(price * (1 + DANGER_SELL_BONUS)) : price;
}

function applySellBonuses(baseSellPrice, loc, mods = getHighModifiers(), drugId = null) {
    let sellPrice = baseSellPrice;
    const friendly = getFactionStatusForLocation(loc) === FACTION_STATUS.FRIENDLY;
    if (friendly) {
        // Friendly local sales pay the same discounted price as friendly local buys.
        // The same-city resale loop is gone. Sell outside the state for full price.
        sellPrice = Math.floor(sellPrice * (1 - getFriendlyDiscount(drugId)));
    }
    // A local source discount cuts buy and sell prices by the same amount at
    // every faction status, so a local source never makes a same-city resale loop.
    const sourceDiscount = getSourceDiscountForLocation(drugId, loc);
    if (sourceDiscount > 0) sellPrice = Math.floor(sellPrice * (1 - sourceDiscount));
    if (friendly) {
        // In a Friendly state the sale pays the local buy price, so the faction's
        // buy multiplier applies to the sale as well. The faction's sell cut is a
        // cost for ordinary sales and does not push a Friendly sale below the buy price.
        if (!isFactionExclusiveDrug(drugId)) {
            const factionBuyMult = getFactionBuyMultiplier(loc);
            if (factionBuyMult !== 1) sellPrice = Math.floor(sellPrice * factionBuyMult);
        }
    } else {
        const sellCut = getFactionSellCut(loc);
        if (sellCut > 0) sellPrice = Math.floor(sellPrice * (1 - sellCut));
    }
    const sellMult = mods.sellMult;
    return sellMult === 1 ? sellPrice : Math.floor(sellPrice * sellMult);
}

// A sale-price high pays in other cities only. In the city where the high
// started, and in any city where the player buys goods during the high, sales
// pay the local buy price, so the high cannot make a same-city resale loop. A
// buy-price high cuts buy prices in every city, so local sales pay the local
// buy price there too. The danger bonus does not apply to a locked local sale.
function isHighPriceLockedAtLocation(loc, mods = getHighModifiers()) {
    if (mods.buyMult < 1) return true;
    if (mods.sellMult > 1 && Boolean(state.high)) {
        if (state.high.city === loc) return true;
        if (Array.isArray(state.sellHighLockedCities) && state.sellHighLockedCities.includes(loc)) return true;
    }
    return false;
}

function getSellPrice(price, loc, mods = getHighModifiers(), drugId = null) {
    if (isHighPriceLockedAtLocation(loc, mods)) {
        const localBuyPrice = getBuyPrice(price, drugId, loc, mods);
        if (localBuyPrice !== null) return localBuyPrice;
    }
    // A Friendly local sale pays the local buy price, so the danger bonus
    // must not add a same-city profit there.
    const baseSellPrice = getFactionStatusForLocation(loc) === FACTION_STATUS.FRIENDLY
        ? price
        : getLocalBaseSellPrice(price, loc);
    return applySellBonuses(baseSellPrice, loc, mods, drugId);
}

const EVENTS = [
    { text: "Cops raid Jacksonville! Acid prices plummeting in Gainesville!", drug: 'acid', factor: 0.5, msg: "CHEAP ACID IN GAINESVILLE!", targetLoc: 'GAINESVILLE' },
    { text: "Addicts buy wild! Cocaine prices are through the roof!", drug: 'cocaine', factor: 2.0, msg: "COKE PRICES SURGE!", targetLoc: null },
    { text: "A tanker bust lowers supply of Heroin across the states!", drug: 'heroin', factor: 1.8, msg: "HEROIN PRICE SPIKE!", targetLoc: null },
    { text: "Local dispensaries flooded: Weed prices bottom out!", drug: 'weed', factor: 0.5, msg: "WEED IS DIRT CHEAP!", targetLoc: null },
    { text: "The clubs are dry: Ludes prices skyrocket!", drug: 'ludes', factor: 2.5, msg: "LUDES IN HIGH DEMAND!", targetLoc: null },
    { text: "Police crackdown on Speed synthesis!", drug: 'speed', factor: 2.0, msg: "SPEED SURGES!", targetLoc: null },
    { text: "Biker gang war over PCP!", drug: 'pcp', factor: 1.9, msg: "PCP PRICES JUMP!", targetLoc: null },
    { text: "A massive shipment of Peyote hit the ports!", drug: 'peyote', factor: 0.5, msg: "PEYOTE PRICES CRASH!", targetLoc: null },
    { text: "Clinics report a Painkiller shortage across the South!", drug: 'painkillers', factor: 2.2, msg: "PAINKILLER PRICES SURGE!", targetLoc: null },
    { text: "A hospital bust dumps Morphine on the street!", drug: 'morphine', factor: 0.5, msg: "MORPHINE PRICES DROP!", targetLoc: null },
    { text: "A lab raid cuts Crystal Meth supply!", drug: 'crystal-meth', factor: 1.9, msg: "CRYSTAL METH SPIKES!", targetLoc: null },
    { text: "A truck hijack floods Miami with cheap Speed!", drug: 'speed', factor: 0.5, msg: "SPEED PRICES CRASH!", targetLoc: 'MIAMI' },
    { text: "A festival drives Weed demand in Atlanta!", drug: 'weed', factor: 2.0, msg: "WEED PRICES SURGE IN ATLANTA!", targetLoc: 'ATLANTA' }
];

// Market rumors: one or two each day on the news ticker. Most are true, but
// some are wrong. A cheap rumor is true when the named city has the lowest
// daily price for that drug among the cities that sell it. A pays well rumor
// is true when the named city has the highest daily price. Faction drugs are
// left out because their price is the same in every city of their state.
const RUMOR_MAX_PER_DAY = 2;
const RUMOR_SECOND_CHANCE = 0.5;
const RUMOR_TRUE_RATE = 0.7;
const RUMOR_KINDS = ['cheap', 'high'];

const WEAPONS = [
    { name: '.38 Special', label: '.38 Special Revolver', cost: 800, damage: 40, buttonId: 'weapon-btn-38', priceId: 'weapon-price-38', damageId: 'weapon-damage-38' },
    { name: '9mm Handgun', label: '9mm Handgun', cost: 2200, damage: 55, buttonId: 'weapon-btn-9mm', priceId: 'weapon-price-9mm', damageId: 'weapon-damage-9mm' },
    { name: 'Uzi', label: 'Uzi', cost: 3200, damage: 65, buttonId: 'weapon-btn-uzi', priceId: 'weapon-price-uzi', damageId: 'weapon-damage-uzi' },
    { name: 'MAC 10', label: 'MAC 10', cost: 3900, damage: 70, buttonId: 'weapon-btn-mac10', priceId: 'weapon-price-mac10', damageId: 'weapon-damage-mac10' },
    { name: '12 Gauge Shotgun', label: '12 Gauge Shotgun', cost: 4500, damage: 75, buttonId: 'weapon-btn-shotgun', priceId: 'weapon-price-shotgun', damageId: 'weapon-damage-shotgun' },
    { name: 'SXP 20 Gauge Tactical Shotgun', label: 'SXP 20 Gauge Tactical Shotgun', cost: 5500, damage: 90, buttonId: 'weapon-btn-sxp', priceId: 'weapon-price-sxp', damageId: 'weapon-damage-sxp' },
    { name: 'Colt M16 Rifle', label: 'Colt M16 Rifle', cost: 6500, damage: 100, fightDamageCap: 100, buttonId: 'weapon-btn-m16', priceId: 'weapon-price-m16', damageId: 'weapon-damage-m16' }
];

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

function formatMoney(amount) {
    const value = Math.round(amount);
    const sign = value < 0 ? '-' : '';
    return `${sign}$${Math.abs(value).toLocaleString('en-US')}`;
}

function formatOddsPercent(value) {
    return `${Math.round(value * 10000) / 100}%`;
}

// Text for a disabled BUY button: the exact cash the player is missing.
function formatShortfallLabel(cost) {
    return `Need ${formatMoney(cost - state.cash)} more`;
}

function normalizeQuantity(value, max) {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed)) return 0;
    return clamp(parsed, 0, Math.max(0, max));
}

function normalizeMoneyAmount(value, max) {
    return normalizeQuantity(value, Math.floor(max));
}

function updateDeviceTime() {
    const timeElement = document.getElementById('device-time');
    if (!timeElement) return;
    timeElement.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const GAME_MESSAGE_CARD_BASE = 'pointer-events-auto mx-auto max-w-sm rounded-xl border px-3 py-2.5 shadow-2xl backdrop-blur-md flex items-start gap-2.5';
const GAME_MESSAGE_ICON_WRAP_BASE = 'w-7 h-7 rounded-lg border flex items-center justify-center shrink-0';
const GAME_MESSAGE_STYLES = {
    info: {
        card: 'bg-slate-900/95 border-cyan-500/50',
        iconWrap: 'bg-cyan-500/15 border-cyan-500/30 text-accentCyan',
        icon: '#i-megaphone'
    },
    success: {
        card: 'bg-emerald-950/95 border-emerald-500/50',
        iconWrap: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
        icon: '#i-star'
    },
    danger: {
        card: 'bg-rose-950/95 border-rose-500/60',
        iconWrap: 'bg-rose-500/15 border-rose-500/30 text-rose-300',
        icon: '#i-shield-alert'
    }
};

function showGameMessage(message, type = 'info') {
    const banner = document.getElementById('game-message');
    const card = document.getElementById('game-message-card');
    const iconWrap = document.getElementById('game-message-icon-wrap');
    const icon = document.getElementById('game-message-icon');
    const text = document.getElementById('game-message-text');
    if (!banner || !card || !text) return;
    const typeName = GAME_MESSAGE_STYLES[type] ? type : 'info';
    const style = GAME_MESSAGE_STYLES[typeName];
    endOfDayReportVisible = false;
    text.textContent = message;
    card.className = `${GAME_MESSAGE_CARD_BASE} ${style.card}`;
    if (iconWrap) iconWrap.className = `${GAME_MESSAGE_ICON_WRAP_BASE} ${style.iconWrap}`;
    if (icon) icon.setAttribute('href', style.icon);
    banner.dataset.type = typeName;
    card.classList.remove('hidden');
    if (gameMessageTimer !== null) clearTimeout(gameMessageTimer);
    gameMessageTimer = setTimeout(dismissGameMessage, GAME_MESSAGE_DURATION_MS);
}

function dismissGameMessage() {
    endOfDayReportVisible = false;
    document.getElementById('game-message-card')?.classList.add('hidden');
    if (gameMessageTimer !== null) {
        clearTimeout(gameMessageTimer);
        gameMessageTimer = null;
    }
}

