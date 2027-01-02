function getStartingPrice(loc, drugId) {
    return CITY_START_PRICES[loc]?.[drugId] ?? 0;
}

// Price swing grows with the respect rank (level 1..6). Daily runs keep one
// fixed swing so every player gets the same markets for the date.
function getPriceSwing() {
    if (state.mode === DAILY_MODE_ID) return PRICE_SWING_BASE;
    const level = clamp(getRespectRankIndex() + 1, 1, RESPECT_RANKS.length);
    return PRICE_SWING_BASE + (level - 1) * PRICE_SWING_PER_LEVEL;
}

function generateBaseLocationPrices(loc) {
    const prices = {};
    DRUG_DATA.forEach(d => {
        prices[d.id] = getStartingPrice(loc, d.id) || 1;
    });
    return prices;
}

function generatePrices() {
    state.currentEvent = null;
    state.locationPrices = {};
    state.cityInventory = {};
    const chosenEvent = gameRandom() < 0.4 ? EVENTS[Math.floor(gameRandom() * EVENTS.length)] : null;
    const swing = getPriceSwing();
    let eventApplied = false;

    LOCATION_NAMES.forEach(loc => {
        state.locationPrices[loc] = {};
        DRUG_DATA.forEach(d => {
            const start = getStartingPrice(loc, d.id);
            const roll = gameRandom();
            let price = Math.max(1, Math.round(start * (1 + (roll * 2 - 1) * swing)));
            const matchesTarget = chosenEvent && chosenEvent.drug === d.id && (!chosenEvent.targetLoc || chosenEvent.targetLoc === loc);
            if (matchesTarget) {
                price = Math.max(1, Math.floor(price * chosenEvent.factor));
                eventApplied = true;
            }
            state.locationPrices[loc][d.id] = price;
        });
    });

    if (eventApplied) {
        state.currentEvent = chosenEvent;
        if (!Array.isArray(state.eventLog)) state.eventLog = [];
        // Keep one entry per day so a reload or re-roll does not duplicate it.
        const alreadyLogged = state.eventLog.some(entry => entry.day === state.day && entry.msg === chosenEvent.msg);
        if (!alreadyLogged) {
            state.eventLog.unshift({ day: state.day, msg: chosenEvent.msg, drug: chosenEvent.drug, factor: chosenEvent.factor });
            if (state.eventLog.length > 8) state.eventLog.length = 8;
        }
    }

    state.rumors = generateDailyRumors();
    updateTicker();

    LOCATION_NAMES.forEach(loc => {
        state.cityInventory[loc] = {};
        DRUG_DATA.forEach(d => {
            state.cityInventory[loc][d.id] = generateCityStock();
        });
    });
}

// Cities that sell a drug, split into the day's lowest (or highest) price
// cities and the rest. A cheap rumor points at a leader only when it is true.
function getRumorTargetCities(drugId, kind) {
    const cities = LOCATION_NAMES.filter(loc => isDrugAvailableInLocation(drugId, loc));
    const entries = cities
        .map(loc => ({ loc, price: state.locationPrices[loc]?.[drugId] ?? 0 }))
        .filter(entry => entry.price > 0);
    if (!entries.length) return { leaders: [], others: [] };
    const prices = entries.map(entry => entry.price);
    const extreme = kind === 'cheap' ? Math.min(...prices) : Math.max(...prices);
    return {
        leaders: entries.filter(entry => entry.price === extreme).map(entry => entry.loc),
        others: entries.filter(entry => entry.price !== extreme).map(entry => entry.loc)
    };
}

function isRumorTrue(rumor) {
    if (!rumor || !RUMOR_KINDS.includes(rumor.kind)) return false;
    const { leaders } = getRumorTargetCities(rumor.drugId, rumor.kind);
    return leaders.includes(rumor.city);
}

function getRumorText(rumor) {
    const drug = DRUG_DATA.find(item => item.id === rumor.drugId);
    if (!drug) return '';
    const claim = rumor.kind === 'cheap' ? 'is cheap in' : 'pays well in';
    return `Word is ${drug.name} ${claim} ${rumor.city}.`;
}

// Each rumor rolls its kind, whether it tells the truth, and its city. A true
// rumor names a city with the lowest or highest price that day. A false rumor
// names a city that does not hold that spot. The rolls use gameRandom, so
// Daily runs get the same rumors for every player on the same date.
function generateDailyRumors() {
    const count = gameRandom() < RUMOR_SECOND_CHANCE ? 2 : 1;
    const rumors = [];
    for (let i = 0; i < count; i += 1) {
        const kind = gameRandom() < 0.5 ? 'cheap' : 'high';
        const wantTrue = gameRandom() < RUMOR_TRUE_RATE;
        const candidates = DRUG_DATA.filter(drug => {
            if (rumors.some(rumor => rumor.drugId === drug.id)) return false;
            const target = getRumorTargetCities(drug.id, kind);
            return (wantTrue ? target.leaders : target.others).length > 0;
        });
        if (!candidates.length) continue;
        const drug = candidates[Math.floor(gameRandom() * candidates.length)];
        const target = getRumorTargetCities(drug.id, kind);
        const cities = wantTrue ? target.leaders : target.others;
        const city = cities[Math.floor(gameRandom() * cities.length)];
        rumors.push({ drugId: drug.id, city, kind });
    }
    return rumors;
}

// Price news: a short reason when a city price is high or low for a drug,
// compared with the typical (median) price of that drug across the cities
// that sell it today. The reason is picked from the day, drug and city, so a
// reload or a Daily run shows the same text.
const PRICE_NEWS_THRESHOLD = 0.12;
const PRICE_NEWS_HIGH_REASONS = ['Shortage', 'Police crackdown', 'Shipment seized', 'Buyers are paying up'];
const PRICE_NEWS_LOW_REASONS = ['Oversupply', 'Market flooded', 'Dealers are dumping stock', 'A big shipment arrived'];

function pickPriceNewsReason(list, drugId, loc) {
    let hash = state.day * 31;
    for (const ch of `${drugId}:${loc}`) hash = (hash * 33 + ch.charCodeAt(0)) % 100000;
    return list[hash % list.length];
}

function getPriceNews(drugId, loc) {
    if (isFactionExclusiveDrug(drugId)) return null;
    if (!LOCATION_NAMES.includes(loc) || !isDrugAvailableInLocation(drugId, loc)) return null;
    const price = getLiveBasePrice(drugId, loc);
    if (!(price > 0)) return null;
    const prices = LOCATION_NAMES
        .filter(city => isDrugAvailableInLocation(drugId, city))
        .map(city => getLiveBasePrice(drugId, city))
        .filter(value => value > 0)
        .sort((a, b) => a - b);
    if (prices.length < 3) return null;
    const mid = Math.floor(prices.length / 2);
    const median = prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2;
    if (!(median > 0)) return null;
    const ratio = price / median;
    if (ratio >= 1 + PRICE_NEWS_THRESHOLD) {
        return { direction: 'high', reason: pickPriceNewsReason(PRICE_NEWS_HIGH_REASONS, drugId, loc), ratio };
    }
    if (ratio <= 1 - PRICE_NEWS_THRESHOLD) {
        return { direction: 'low', reason: pickPriceNewsReason(PRICE_NEWS_LOW_REASONS, drugId, loc), ratio };
    }
    return null;
}

function getPriceNewsTagText(news) {
    return `${news.direction === 'high' ? '▲' : '▼'} ${news.reason}`;
}

function getPriceNewsLine(news) {
    const pct = Math.max(1, Math.round(Math.abs(news.ratio - 1) * 100));
    if (news.direction === 'high') return `Price news: ${news.reason} — about ${pct}% above the typical city price.`;
    return `Price news: ${news.reason} — about ${pct}% below the typical city price.`;
}

function getVisitedCitiesCount() {
    return LOCATION_NAMES.filter(loc => Boolean(state.priceNotebook[loc])).length;
}

function createFirstRunGuide() {
    return { bought: 0, bestSaleProfit: 0, debtPaid: 0, done: false };
}

// First-day tutorial: one pass through buy, travel, and sell. The flags track
// real game actions, so the tutorial advances only when the player does them.
function createFirstDayTutorial() {
    return { bought: false, traveled: false, sold: false, skipped: false, profit: 0 };
}

function getFirstDayTutorialStep() {
    const tutorial = state.tutorial;
    if (!tutorial || tutorial.skipped || tutorial.sold) return null;
    if (!tutorial.bought) return 'buy';
    if (!tutorial.traveled) return 'travel';
    return 'sell';
}

function skipFirstDayTutorial() {
    if (!state.tutorial || state.tutorial.sold || state.tutorial.skipped) return;
    state.tutorial.skipped = true;
    updateUI();
    saveGame();
    showGameMessage('Tutorial skipped. Tap the Help button to open How to Play.', 'info');
}

function runFirstDayTutorialAction() {
    const step = getFirstDayTutorialStep();
    if (step === 'travel') openTravelModal();
    else if (step === 'buy' || step === 'sell') openStreetMarketModal();
}

function renderFirstDayTutorial() {
    const wrap = document.getElementById('first-day-tutorial');
    if (!wrap) return;
    const tutorial = state.tutorial;
    const step = getFirstDayTutorialStep();
    const withinGuideDays = state.day <= FIRST_RUN_GUIDE_DAYS;
    const visible = Boolean(step) && withinGuideDays && !isPlayerDead;
    wrap.classList.toggle('hidden', !visible);
    renderFirstDayTutorialHints();
    if (!visible) return;

    const order = ['buy', 'travel', 'sell'];
    const labels = { buy: 'BUY', travel: 'TRAVEL', sell: 'SELL' };
    const currentIndex = order.indexOf(step);
    const stepEl = document.getElementById('tutorial-step-label');
    if (stepEl) stepEl.textContent = `STEP ${currentIndex + 1} OF 3`;

    const list = document.getElementById('tutorial-step-list');
    if (list) {
        list.replaceChildren(...order.map((id, index) => {
            const item = document.createElement('li');
            item.dataset.tutorialStep = id;
            item.className = `flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1 text-[9px] font-extrabold uppercase tracking-wide ${
                index < currentIndex
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : index === currentIndex
                        ? 'bg-amber-500/15 border-amber-500/50 text-accentYellow'
                        : 'bg-slate-950 border-slate-800 text-slate-500'
            }`;
            const number = document.createElement('span');
            number.className = 'shrink-0';
            number.textContent = index < currentIndex ? '✓' : String(index + 1);
            const label = document.createElement('span');
            label.className = 'truncate';
            label.textContent = labels[id];
            item.append(number, ' ', label);
            return item;
        }));
    }

    const instruction = document.getElementById('tutorial-instruction');
    if (instruction) {
        if (step === 'buy') {
            instruction.textContent = 'Open the MARKET and buy 1 unit of any drug you can afford.';
        } else if (step === 'travel') {
            instruction.textContent = 'Open TRAVEL and drive to another city. Each trip uses 1 day.';
        } else if (getTotalDrugUnits() > 0) {
            instruction.textContent = 'Open the MARKET and sell the drug you carry. Tap SELL, then confirm the sale.';
        } else {
            instruction.textContent = 'You have nothing to sell. Buy a drug here in MARKET, then sell it.';
        }
    }
    const actionBtn = document.getElementById('tutorial-action-btn');
    if (actionBtn) actionBtn.textContent = step === 'travel' ? 'OPEN TRAVEL' : 'OPEN MARKET';
    if (tutorial) wrap.dataset.tutorialStep = step;
}

// Short hint bars inside the Market, Trade, and Travel screens. They keep the
// tutorial visible while a modal covers the main tutorial card.
function getFirstDayTutorialHintText(where, step) {
    if (!step) return '';
    const carrying = getTotalDrugUnits() > 0;
    if (where === 'market') {
        if (step === 'buy') return 'Tutorial: Tap BUY on a drug you can afford. Set the quantity to 1, then confirm.';
        if (step === 'travel') return 'Tutorial: Close this screen and tap TRAVEL to drive to another city.';
        return carrying
            ? 'Tutorial: Tap SELL on the drug you carry, set the quantity to 1, then confirm.'
            : 'Tutorial: Buy a drug here first, then tap SELL on it.';
    }
    if (where === 'travel') {
        if (step === 'buy') return 'Tutorial: First buy 1 unit in MARKET.';
        if (step === 'travel') return 'Tutorial: Tap TRAVEL on another city. FT. LAUDERDALE has no state line to cross.';
        return 'Tutorial: Open MARKET and sell your drug.';
    }
    if (where === 'trade') {
        if (step === 'buy') {
            if (state.tradeMode !== 'BUY') return 'Tutorial: The first step is to buy. Close this and tap BUY on a drug.';
            if (state.maxTrade <= 0) return 'Tutorial: This drug costs more than your cash. Close this and pick a cheaper drug.';
            return 'Tutorial: Tap + to set the quantity to 1, then tap CONFIRM PURCHASE.';
        }
        if (step === 'sell') {
            if (state.tradeMode !== 'SELL') return 'Tutorial: Close this and tap SELL on the drug you carry.';
            return 'Tutorial: Tap + to set the quantity to 1, then tap CONFIRM SALE.';
        }
        return 'Tutorial: Next, close this and open TRAVEL to drive to another city.';
    }
    return '';
}

function renderFirstDayTutorialHints() {
    const tutorial = state.tutorial;
    const step = getFirstDayTutorialStep();
    const active = step && state.day <= FIRST_RUN_GUIDE_DAYS && !isPlayerDead ? step : null;
    const setHint = (id, text) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.toggle('hidden', !text);
        el.textContent = text || '';
    };
    setHint('tutorial-market-hint', tutorial ? getFirstDayTutorialHintText('market', active) : '');
    setHint('tutorial-trade-hint', tutorial ? getFirstDayTutorialHintText('trade', active) : '');
    setHint('tutorial-travel-hint', tutorial ? getFirstDayTutorialHintText('travel', active) : '');
}

// One-time hint bars on mid-game screens. Each bar shows the first time its
// screen opens (or heat first rises above zero) and stays gone after that.
const FIRST_USE_HINT_IDS = ['heat', 'factions', 'trap-house', 'loan-shark', 'gun-shop'];
const activeFirstUseHints = new Set();

function loadSeenFirstUseHints() {
    try {
        const list = JSON.parse(localStorage.getItem(FIRST_USE_HINTS_STORAGE_KEY) || '[]');
        return Array.isArray(list) ? list.filter(id => FIRST_USE_HINT_IDS.includes(id)) : [];
    } catch {
        return [];
    }
}

function hasSeenFirstUseHint(id) {
    return loadSeenFirstUseHints().includes(id);
}

function markFirstUseHintSeen(id) {
    const seen = loadSeenFirstUseHints();
    if (seen.includes(id)) return;
    seen.push(id);
    try {
        localStorage.setItem(FIRST_USE_HINTS_STORAGE_KEY, JSON.stringify(seen));
    } catch {}
}

function getFirstUseHintEl(id) {
    return document.getElementById(`first-use-${id}-hint`);
}

function showFirstUseHintOnce(id) {
    const el = getFirstUseHintEl(id);
    if (!el) return;
    if (activeFirstUseHints.has(id)) return;
    if (hasSeenFirstUseHint(id)) {
        el.classList.add('hidden');
        return;
    }
    el.classList.remove('hidden');
    activeFirstUseHints.add(id);
    markFirstUseHintSeen(id);
}

function hideFirstUseHint(id) {
    activeFirstUseHints.delete(id);
    getFirstUseHintEl(id)?.classList.add('hidden');
}

function dismissFirstUseHint(id) {
    hideFirstUseHint(id);
    markFirstUseHintSeen(id);
}

function hideModalFirstUseHints() {
    ['factions', 'trap-house', 'loan-shark', 'gun-shop'].forEach(hideFirstUseHint);
}

function getFirstRunGuideGoals() {
    const guide = state.guide;
    if (!guide) return [];
    const visitedCities = Math.min(getVisitedCitiesCount(), 2);
    const bought = Math.min(guide.bought, FIRST_RUN_GUIDE_BUY_GOAL);
    const bestProfit = Math.min(guide.bestSaleProfit, FIRST_RUN_GUIDE_PROFIT_GOAL);
    const debtPaid = Math.min(guide.debtPaid, FIRST_RUN_GUIDE_DEBT_GOAL);
    return [
        {
            id: 'buy',
            label: 'Buy 2 units of any drug',
            progress: `${bought} / ${FIRST_RUN_GUIDE_BUY_GOAL}`,
            done: guide.bought >= FIRST_RUN_GUIDE_BUY_GOAL
        },
        {
            id: 'profit',
            label: 'Earn $50 profit in one sale',
            progress: `${formatMoney(bestProfit)} / ${formatMoney(FIRST_RUN_GUIDE_PROFIT_GOAL)}`,
            done: guide.bestSaleProfit >= FIRST_RUN_GUIDE_PROFIT_GOAL
        },
        {
            id: 'travel',
            label: 'Travel to another city',
            progress: `${visitedCities} / 2 cities`,
            done: visitedCities >= 2
        },
        {
            id: 'debt',
            label: 'Pay Moe $500 toward your debt',
            progress: `${formatMoney(debtPaid)} / ${formatMoney(FIRST_RUN_GUIDE_DEBT_GOAL)}`,
            done: guide.debtPaid >= FIRST_RUN_GUIDE_DEBT_GOAL
        }
    ];
}

function loadLargeTextPreference() {
    try {
        return localStorage.getItem(LARGE_TEXT_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function applyLargeTextPreference() {
    document.documentElement.classList.toggle('large-text', largeTextEnabled);
    const button = document.getElementById('text-size-toggle');
    if (button) {
        button.setAttribute('aria-pressed', String(largeTextEnabled));
        button.textContent = largeTextEnabled ? 'LARGE TEXT: ON' : 'LARGE TEXT: OFF';
        button.className = `btn-3d shrink-0 px-3 py-2 rounded-lg text-[10px] font-extrabold tracking-wide uppercase ${largeTextEnabled ? 'btn-3d-amber text-slate-950' : 'btn-3d-slate text-slate-200'}`;
    }
    const note = document.getElementById('text-size-note');
    if (note) note.textContent = largeTextEnabled ? 'Large text is on.' : 'Make small labels easier to read.';
}

function toggleLargeText() {
    largeTextEnabled = !largeTextEnabled;
    try {
        localStorage.setItem(LARGE_TEXT_STORAGE_KEY, largeTextEnabled ? '1' : '0');
    } catch {}
    applyLargeTextPreference();
}

function loadReducedMotionPreference() {
    try {
        return localStorage.getItem(REDUCED_MOTION_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function isReducedMotionEnabled() {
    if (reducedMotionEnabled) return true;
    try {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
        return false;
    }
}

function applyReducedMotionPreference() {
    document.documentElement.classList.toggle('reduce-motion', reducedMotionEnabled);
    const button = document.getElementById('reduce-motion-toggle');
    if (button) {
        button.setAttribute('aria-pressed', String(reducedMotionEnabled));
        button.textContent = reducedMotionEnabled ? 'REDUCED MOTION: ON' : 'REDUCED MOTION: OFF';
        button.className = `btn-3d shrink-0 px-3 py-2 rounded-lg text-[10px] font-extrabold tracking-wide uppercase ${reducedMotionEnabled ? 'btn-3d-amber text-slate-950' : 'btn-3d-slate text-slate-200'}`;
    }
    const note = document.getElementById('reduce-motion-note');
    if (note) note.textContent = reducedMotionEnabled ? 'Reduced motion is on.' : 'Cut screen motion and show the postcard loader at once.';
}

function toggleReducedMotion() {
    reducedMotionEnabled = !reducedMotionEnabled;
    try {
        localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, reducedMotionEnabled ? '1' : '0');
    } catch {}
    applyReducedMotionPreference();
}

function loadGuideFoldedPreference() {
    try {
        return localStorage.getItem(GUIDE_FOLDED_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function applyGuideFoldState() {
    const body = document.getElementById('guide-body');
    const button = document.getElementById('guide-toggle-btn');
    const icon = document.getElementById('guide-toggle-icon');
    if (body) body.classList.toggle('hidden', guideFolded);
    if (button) {
        button.setAttribute('aria-expanded', String(!guideFolded));
        const label = guideFolded ? 'Show first run goals' : 'Fold first run goals';
        button.setAttribute('aria-label', label);
        button.title = label;
    }
    if (icon) icon.setAttribute('href', guideFolded ? '#i-arrow-down' : '#i-arrow-up');
}

function toggleFirstRunGuide() {
    guideFolded = !guideFolded;
    try {
        localStorage.setItem(GUIDE_FOLDED_STORAGE_KEY, guideFolded ? '1' : '0');
    } catch {}
    applyGuideFoldState();
}

function renderFirstRunGuide() {
    const wrap = document.getElementById('first-run-guide');
    const list = document.getElementById('guide-goal-list');
    if (!wrap || !list) return;
    const guide = state.guide;
    if (!guide) {
        wrap.classList.add('hidden');
        return;
    }
    const goals = getFirstRunGuideGoals();
    const doneCount = goals.filter(goal => goal.done).length;
    const allDone = doneCount === goals.length;
    const withinGuideDays = state.day <= FIRST_RUN_GUIDE_DAYS;
    if (!guide.done && allDone && !isPlayerDead && withinGuideDays) {
        guide.done = true;
        showGameMessage('First run goals complete! You know the basics. Good luck out there.', 'success');
    }
    const visible = !guide.done && !isPlayerDead && withinGuideDays;
    wrap.classList.toggle('hidden', !visible);
    if (!visible) return;
    applyGuideFoldState();

    const dayEl = document.getElementById('guide-day');
    if (dayEl) dayEl.textContent = `DAY ${state.day} OF ${FIRST_RUN_GUIDE_DAYS}`;
    const bar = document.getElementById('guide-progress-bar');
    if (bar) bar.style.width = `${(doneCount / goals.length) * 100}%`;
    const currentGoal = goals.find(goal => !goal.done);
    list.replaceChildren(...goals.map(goal => {
        const isCurrent = Boolean(currentGoal && currentGoal.id === goal.id);
        const item = document.createElement('li');
        item.dataset.guideGoal = goal.id;
        item.className = `flex items-center gap-2 text-[10px] font-semibold leading-snug ${
            goal.done ? 'text-emerald-400/80' : isCurrent ? 'text-slate-100' : 'text-slate-400'
        }`;
        const mark = document.createElement('span');
        mark.className = goal.done
            ? 'w-4 h-4 shrink-0 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 flex items-center justify-center'
            : isCurrent
                ? 'w-4 h-4 shrink-0 rounded-full bg-amber-500/20 border border-amber-500/50 flex items-center justify-center'
                : 'w-4 h-4 shrink-0 rounded-full bg-slate-950 border border-slate-700';
        if (goal.done) {
            mark.innerHTML = '<svg class="icon w-2.5 h-2.5" aria-hidden="true"><use href="#i-check"></use></svg>';
        } else if (isCurrent) {
            const dot = document.createElement('span');
            dot.className = 'w-1.5 h-1.5 rounded-full bg-accentYellow';
            mark.appendChild(dot);
        }
        const label = document.createElement('span');
        label.className = 'flex-1 min-w-0';
        label.textContent = goal.label;
        const progress = document.createElement('span');
        progress.className = `shrink-0 text-[9px] font-bold uppercase tracking-wide ${
            goal.done ? 'text-emerald-400' : isCurrent ? 'text-accentYellow' : 'text-slate-500'
        }`;
        progress.textContent = goal.done ? 'DONE' : goal.progress;
        item.append(mark, label, progress);
        return item;
    }));
}

