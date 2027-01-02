function loadSeenPostcards() {
    try {
        const list = JSON.parse(localStorage.getItem(SEEN_POSTCARDS_STORAGE_KEY) || '[]');
        return Array.isArray(list) ? list.filter(code => typeof code === 'string') : [];
    } catch {
        return [];
    }
}

function hasSeenPostcard(stateCode) {
    return Boolean(stateCode) && loadSeenPostcards().includes(stateCode);
}

function markPostcardSeen(stateCode) {
    if (!stateCode) return;
    const seen = loadSeenPostcards();
    if (seen.includes(stateCode)) return;
    seen.push(stateCode);
    try {
        localStorage.setItem(SEEN_POSTCARDS_STORAGE_KEY, JSON.stringify(seen));
    } catch {}
}

let activeTravelLoader = null;

// Travel loading overlay: fills for 2 seconds, holds full for 1 second, then
// shows Done. Travel and encounters run only after the player clicks Done.
function mountTravelLoader(container, options = {}) {
    const {
        destination = 'Destination',
        fillDurationMs = POSTCARD_FIRST_FILL_MS,
        showDoneAtMs = POSTCARD_FIRST_DONE_MS,
        allowSkip = false,
        sound = true,
        onComplete = null,
    } = options;

    let rafId = null;
    let audioCtx = null;

    function playTone(freq, duration, volume = 0.06) {
        if (!sound) return;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtx) audioCtx = new Ctx();
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + duration);
    }

    const anchor = document.createElement('div');
    anchor.className = 'tl-action-anchor';
    anchor.innerHTML = `
        <button type="button" class="tl-skip-btn hidden" aria-label="Skip loader and finish travel">Skip</button>
        <div class="tl-loader-shell" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div class="tl-loader-header">
                <span class="tl-label">EN ROUTE TO ${String(destination).toUpperCase()}...</span>
                <span class="tl-pct">0%</span>
            </div>
            <div class="tl-loader-track">
                <div class="tl-loader-fill"></div>
                <div class="tl-loader-ticks" aria-hidden="true"></div>
            </div>
        </div>
        <button type="button" class="tl-done-btn" aria-label="Done - finish travel and trigger encounters">Done</button>
    `;
    container.appendChild(anchor);

    const shell = anchor.querySelector('.tl-loader-shell');
    const label = anchor.querySelector('.tl-label');
    const pctEl = anchor.querySelector('.tl-pct');
    const fill = anchor.querySelector('.tl-loader-fill');
    const doneBtn = anchor.querySelector('.tl-done-btn');
    const skipBtn = anchor.querySelector('.tl-skip-btn');

    let startTime = 0;
    let switched = false;
    let completed = false;

    function tick(now) {
        const elapsed = now - startTime;
        const pct = Math.min(100, (elapsed / fillDurationMs) * 100);
        const rounded = Math.round(pct);

        fill.style.width = `${pct.toFixed(2)}%`;
        pctEl.textContent = `${rounded}%`;
        shell.setAttribute('aria-valuenow', String(rounded));

        if (elapsed >= fillDurationMs && !fill.classList.contains('is-full')) {
            fill.classList.add('is-full');
            label.textContent = 'ARRIVING...';
        }

        if (elapsed >= showDoneAtMs && !switched) {
            showDoneState();
            return;
        }

        rafId = requestAnimationFrame(tick);
    }

    function showDoneState() {
        switched = true;
        skipBtn.classList.add('hidden');
        shell.style.display = 'none';
        doneBtn.classList.add('is-visible');
        playTone(523.25, 0.12, 0.06);
        rafId = null;
    }

    function start() {
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = null;
        switched = false;
        completed = false;
        shell.style.display = 'block';
        fill.classList.remove('is-full');
        fill.style.width = '0%';
        label.textContent = `EN ROUTE TO ${String(destination).toUpperCase()}...`;
        pctEl.textContent = '0%';
        shell.setAttribute('aria-valuenow', '0');
        doneBtn.classList.remove('is-visible');
        skipBtn.classList.toggle('hidden', !allowSkip);
        if (showDoneAtMs <= 0) {
            // Reduced motion: show the finished loader state with no fill animation.
            fill.style.width = '100%';
            pctEl.textContent = '100%';
            shell.setAttribute('aria-valuenow', '100');
            label.textContent = 'ARRIVING...';
            showDoneState();
            return;
        }
        startTime = performance.now();
        rafId = requestAnimationFrame(tick);
    }

    function complete() {
        if (completed) return;
        completed = true;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        doneBtn.classList.remove('is-visible');
        skipBtn.classList.add('hidden');
        const detail = { destination, triggerEncounters: true, timestamp: Date.now() };
        playTone(659.25, 0.09, 0.07);
        setTimeout(() => playTone(880, 0.16, 0.07), 85);
        window.dispatchEvent(new CustomEvent('travel:complete', { detail }));
        if (typeof onComplete === 'function') onComplete(detail);
    }

    doneBtn.addEventListener('click', complete);
    skipBtn.addEventListener('click', complete);

    start();

    return {
        replay: start,
        destroy: () => {
            if (rafId !== null) cancelAnimationFrame(rafId);
            anchor.remove();
        }
    };
}

// Shows the destination state postcard with the travel loader. The callback runs
// only after the player clicks Done. If a state image is missing, a text card
// with the state name is shown instead.
function showTravelPostcard(dest, onDone) {
    const destState = getLocationStateCode(dest);
    const modal = document.getElementById('travel-postcard-modal');
    const frame = document.getElementById('travel-postcard-frame');
    const img = document.getElementById('travel-postcard-img');
    const fallback = document.getElementById('travel-postcard-fallback');
    const stateName = STATE_NAMES[destState] || dest || 'Destination';

    if (activeTravelLoader) {
        activeTravelLoader.destroy();
        activeTravelLoader = null;
    }
    hideAllPopups();

    const showFallback = () => {
        img.classList.add('hidden');
        document.getElementById('travel-postcard-fallback-state').textContent = stateName;
        fallback.classList.remove('hidden');
    };

    fallback.classList.add('hidden');
    img.classList.add('hidden');
    img.alt = `Greetings from ${stateName} postcard`;
    const src = STATE_POSTCARDS[destState];
    if (src) {
        img.onerror = showFallback;
        img.src = src;
        img.classList.remove('hidden');
    } else {
        img.onerror = null;
        img.removeAttribute('src');
        showFallback();
    }

    modal.classList.remove('hidden');

    const reduceMotion = isReducedMotionEnabled();
    const repeatVisit = hasSeenPostcard(destState) && !reduceMotion;
    activeTravelLoader = mountTravelLoader(frame, {
        destination: stateName,
        sound: true,
        fillDurationMs: reduceMotion ? 0 : (repeatVisit ? POSTCARD_REPEAT_FILL_MS : POSTCARD_FIRST_FILL_MS),
        showDoneAtMs: reduceMotion ? 0 : (repeatVisit ? POSTCARD_REPEAT_DONE_MS : POSTCARD_FIRST_DONE_MS),
        allowSkip: repeatVisit,
        onComplete: () => {
            markPostcardSeen(destState);
            modal.classList.add('hidden');
            if (activeTravelLoader) {
                activeTravelLoader.destroy();
                activeTravelLoader = null;
            }
            onDone();
        }
    });
}

function openTravelModal() {
    hideAllPopups();
    document.getElementById('travel-modal').classList.remove('hidden');
    highlightNav('travel');
    renderTravelList();
    renderFirstDayTutorialHints();
}

function getTravelHeatBadgeHtml(loc) {
    const heat = getHeatForLocation(loc);
    if (heat <= 0) return '';
    return `<span class="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded border bg-rose-500/15 text-rose-300 border-rose-500/40 shrink-0" data-travel-heat="${loc}">HEAT ${heat}/${HEAT_MAX}</span>`;
}

function getTravelStateOrder() {
    const order = [];
    LOCATIONS.forEach(loc => {
        if (!order.includes(loc.state)) order.push(loc.state);
    });
    return order;
}

function setActiveTravelStateTab(stateCode) {
    document.querySelectorAll('#travel-state-tabs button').forEach(tab => {
        const active = tab.dataset.state === stateCode;
        tab.classList.toggle('bg-accentCyan/20', active);
        tab.classList.toggle('text-accentCyan', active);
        tab.classList.toggle('border-accentCyan/50', active);
        tab.classList.toggle('bg-slate-900/80', !active);
        tab.classList.toggle('text-slate-300', !active);
        tab.classList.toggle('border-slate-700', !active);
        if (active) tab.setAttribute('aria-current', 'true');
        else tab.removeAttribute('aria-current');
    });
}

function updateActiveTravelStateTab() {
    const list = document.getElementById('travel-list');
    if (!list) return;
    const headings = list.querySelectorAll('h4[data-state]');
    let active = headings[0] ? headings[0].dataset.state : null;
    const scrollTop = list.scrollTop + 8;
    headings.forEach(heading => {
        if (heading.offsetTop <= scrollTop) active = heading.dataset.state;
    });
    if (active) setActiveTravelStateTab(active);
}

function jumpToTravelState(stateCode) {
    const list = document.getElementById('travel-list');
    const heading = document.getElementById(`travel-state-${stateCode}`);
    if (!list || !heading) return;
    setActiveTravelStateTab(stateCode);
    const reduceMotion = isReducedMotionEnabled();
    list.scrollTo({ top: heading.offsetTop, behavior: reduceMotion ? 'auto' : 'smooth' });
}

function renderTravelList() {
    const list = document.getElementById('travel-list');
    const tabs = document.getElementById('travel-state-tabs');
    list.replaceChildren();
    tabs.replaceChildren();

    const currentState = getLocationStateCode(state.location);
    const stateOrder = getTravelStateOrder();

    stateOrder.forEach(stateCode => {
        const stateName = STATE_NAMES[stateCode] || stateCode;
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.dataset.state = stateCode;
        tab.className = 'shrink-0 px-3 py-1.5 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-colors bg-slate-900/80 text-slate-300 border-slate-700 hover:text-white';
        tab.textContent = stateName;
        tab.setAttribute('aria-controls', `travel-state-${stateCode}`);
        tab.onclick = () => jumpToTravelState(stateCode);
        tabs.appendChild(tab);
    });

    let lastState = null;
    LOCATIONS.forEach(loc => {
        if (loc.state !== lastState) {
            lastState = loc.state;
            const cityCount = LOCATIONS.filter(item => item.state === loc.state).length;
            const heading = document.createElement('h4');
            heading.id = `travel-state-${loc.state}`;
            heading.dataset.state = loc.state;
            heading.className = 'sticky top-0 z-10 flex items-center justify-between bg-[#060913] px-1 py-1.5 text-[10px] font-black uppercase tracking-widest text-accentCyan border-b border-slate-800/80';
            heading.innerHTML = `<span>${STATE_NAMES[loc.state] || loc.state}</span><span class="text-[9px] font-bold tracking-normal text-slate-500">${cityCount} ${cityCount === 1 ? 'CITY' : 'CITIES'}</span>`;
            list.appendChild(heading);
        }

        const isCurrent = loc.name === state.location;
        const card = document.createElement('div');
        card.className = `card-3d p-3.5 rounded-2xl flex justify-between items-center gap-3 ${
            isCurrent ? 'border-accentCyan/50 text-accentCyan' : ''
        }`;

        card.innerHTML = `
            <div class="flex items-center gap-3 min-w-0">
                <svg class="icon w-4 h-4 shrink-0 ${isCurrent ? 'text-accentCyan' : 'text-slate-400'}" aria-hidden="true"><use href="#i-map-pin"></use></svg>
                <div class="min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="font-bold text-sm text-slate-100">${loc.name}</span>
                        ${getTravelHeatBadgeHtml(loc.name)}
                    </div>
                    <p class="text-[10px] text-slate-400">${getLocationStateName(loc.name)} • ${isCurrent ? 'Current Location' : 'Highway drive'}</p>
                </div>
            </div>
            ${isCurrent
                ? '<span class="text-xs font-bold bg-accentCyan/20 text-accentCyan px-3 py-1 rounded-full border border-accentCyan/30 shrink-0">HERE</span>'
                : `<button onclick="travelTo('${loc.name}')" class="btn-3d btn-3d-amber px-3.5 py-2 text-slate-950 font-black text-xs rounded-xl shrink-0">TRAVEL</button>`
            }
        `;
        list.appendChild(card);
    });

    list.onscroll = updateActiveTravelStateTab;
    const currentHeading = document.getElementById(`travel-state-${currentState}`);
    if (currentHeading) list.scrollTop = currentHeading.offsetTop;
    updateActiveTravelStateTab();
}

function closeTravelModal() {
    document.getElementById('travel-modal').classList.add('hidden');
    highlightNav('market');
}

function getTotalDrugUnits() {
    return getAllDrugs().reduce((sum, drug) => sum + (state.inventory[drug.id] ?? 0), 0);
}

function getScentSprayNeeded(units = getTotalDrugUnits()) {
    if (units <= 0) return 0;
    return Math.max(1, Math.ceil(units / SCENT_SPRAY_UNITS_COVERED));
}

function getTransitScentSummary(needed) {
    return `Carrying ${getTotalDrugUnits()} drug units. Scent spray needed: ${needed} unit(s) (${SCENT_SPRAY_UNITS_COVERED} drug units each). You have ${state.scentSpray}.`;
}

function getLocationStateCode(loc) {
    const entry = LOCATIONS.find(item => item.name === loc);
    return entry ? entry.state : null;
}

function isCrossStateTravel(loc) {
    return getLocationStateCode(loc) !== null && getLocationStateCode(loc) !== getLocationStateCode(state.location);
}

function getStreetEncounterRoll(seedText) {
    let hash = 2166136261;
    for (let i = 0; i < seedText.length; i += 1) {
        hash ^= seedText.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return ((hash >>> 0) || 0x9e3779b9) / 4294967296;
}

function getStreetEncounterCardForRoll(roll) {
    if (!Number.isFinite(roll) || roll < 0 || roll >= STREET_ENCOUNTER_CHANCE) return null;
    const index = Math.min(
        STREET_ENCOUNTER_CARDS.length - 1,
        Math.floor((roll / STREET_ENCOUNTER_CHANCE) * STREET_ENCOUNTER_CARDS.length)
    );
    return STREET_ENCOUNTER_CARDS[index] || null;
}

// Daily runs fix the card from the date, in-game day, and city. The hash is
// separate from gameRandom, so the card never moves the Daily roll stream.
function getStreetEncounterForArrival(location, day, dateKey = state.dailyDate || getDailyDateKey()) {
    const roll = getStreetEncounterRoll(`street-encounter-v1:${dateKey}:${day}:${location}`);
    return getStreetEncounterCardForRoll(roll);
}

function rollStreetEncounterForArrival(location, day) {
    if (state.mode === DAILY_MODE_ID && isValidDailyDateKey(state.dailyDate)) {
        return getStreetEncounterForArrival(location, day, state.dailyDate);
    }
    return getStreetEncounterCardForRoll(gameRandom());
}

function getStreetEncounterEffectText(effects = {}) {
    const parts = [];
    if (typeof effects.cash === 'number' && effects.cash !== 0) {
        parts.push(effects.cash < 0 ? `Cost ${formatMoney(-effects.cash)}` : `Reward ${formatMoney(effects.cash)}`);
    }
    if (typeof effects.health === 'number' && effects.health !== 0) {
        parts.push(`Health ${effects.health > 0 ? '+' : ''}${effects.health}`);
    }
    if (typeof effects.respect === 'number' && effects.respect !== 0) {
        parts.push(`Respect ${effects.respect > 0 ? '+' : ''}${effects.respect}`);
    }
    return parts.join(' • ');
}

function canAffordStreetEncounterChoice(choice) {
    const cashDelta = choice && choice.effects && typeof choice.effects.cash === 'number' ? choice.effects.cash : 0;
    return cashDelta >= 0 || state.cash >= -cashDelta;
}

function clearStreetEncounter() {
    pendingStreetEncounter = null;
    state.pendingArrival = null;
    document.getElementById('street-encounter-modal')?.classList.add('hidden');
}

function openStreetEncounterModal(card) {
    if (!card) return;
    hideAllPopups();
    pendingStreetEncounter = { card };
    state.pendingArrival = { type: 'street-encounter', cardId: card.id };
    const modal = document.getElementById('street-encounter-modal');
    const cityEl = document.getElementById('street-encounter-city');
    const titleEl = document.getElementById('street-encounter-title');
    const textEl = document.getElementById('street-encounter-text');
    const list = document.getElementById('street-encounter-choices');
    if (!modal || !list) return;
    if (cityEl) cityEl.textContent = state.location;
    if (titleEl) titleEl.textContent = card.title;
    if (textEl) textEl.textContent = card.text;
    list.replaceChildren();
    card.choices.forEach((choice, index) => {
        const affordable = canAffordStreetEncounterChoice(choice);
        const button = document.createElement('button');
        button.type = 'button';
        button.id = `street-encounter-choice-${index}`;
        button.className = 'btn-3d btn-3d-amber w-full py-3 px-3 rounded-xl text-left text-slate-950 font-black';
        button.disabled = !affordable;
        const label = document.createElement('span');
        label.className = 'block text-[11px] tracking-wide uppercase';
        label.textContent = choice.label;
        const effect = document.createElement('span');
        effect.className = 'block text-[9px] font-bold mt-0.5 text-slate-800';
        effect.textContent = `${getStreetEncounterEffectText(choice.effects)}${affordable ? '' : ' • NEED MORE CASH'}`;
        button.append(label, effect);
        button.onclick = () => chooseStreetEncounter(index);
        list.appendChild(button);
    });
    modal.classList.remove('hidden');
    syncAddictionPauseState();
}

function chooseStreetEncounter(index) {
    const pending = pendingStreetEncounter;
    if (!pending || !pending.card) return;
    const choice = pending.card.choices[index];
    if (!choice || !canAffordStreetEncounterChoice(choice)) return;
    const effects = choice.effects || {};
    if (typeof effects.cash === 'number') state.cash = Math.max(0, state.cash + effects.cash);
    if (typeof effects.health === 'number') state.health = clamp(state.health + effects.health, 1, state.maxHealth);
    if (typeof effects.respect === 'number') {
        if (effects.respect > 0) addRespect(effects.respect);
        else if (effects.respect < 0) state.respect = Math.max(0, state.respect + effects.respect);
    }
    const card = pending.card;
    clearStreetEncounter();
    if (effects.health > 0) playGameSound('heal');
    else if (effects.cash > 0) playGameSound('buy');
    else playGameSound('pay');
    updateUI();
    saveGame();
    const negative = (effects.cash ?? 0) < 0 || (effects.health ?? 0) < 0 || (effects.respect ?? 0) < 0;
    showGameMessage(`${card.title}: ${getStreetEncounterEffectText(effects)}.`, negative ? 'info' : 'success');
}

function maybeShowStreetEncounter() {
    if (isPastLastRunDay()) return false;
    const card = rollStreetEncounterForArrival(state.location, state.day);
    if (!card) return false;
    openStreetEncounterModal(card);
    return true;
}

// Reopen the arrival popup that was waiting for a choice when the run was saved.
// The saved card is used as it is, so a reload does not roll or reroll it.
function reopenPendingArrival() {
    const pending = state.pendingArrival;
    if (!pending) return;
    if (pending.type === 'street-encounter') {
        openStreetEncounterModal(STREET_ENCOUNTER_CARDS.find(item => item.id === pending.cardId));
        return;
    }
    hideAllPopups();
    if (pending.type === 'police') triggerPoliceRaid();
    else triggerFactionAttack();
}

function travelTo(loc) {
    if (!LOCATION_NAMES.includes(loc) || loc === state.location) return;

    if (isCrossStateTravel(loc) && getTotalDrugUnits() > 0) {
        openTransitModal(loc);
        return;
    }

    if (isCrossStateTravel(loc)) {
        showTravelPostcard(loc, () => performTravel(loc));
        return;
    }

    performTravel(loc);
}

function performTravel(loc) {
    if (!LOCATION_NAMES.includes(loc) || loc === state.location) return;

    coolStateHeatOnCrossStateTravel(state.location, loc);
    state.location = loc;
    if (state.tutorial && !state.tutorial.skipped && !state.tutorial.sold) state.tutorial.traveled = true;
    recordCareerCity(state.location);
    advanceDay();

    closeTravelModal();

    if (isPastLastRunDay()) {
        endGame();
        return;
    }

    playGameSound('travel');
    generatePrices();
    updateUI();

    // Traveling with no drugs has no police or faction checks.
    if (getTotalDrugUnits() > 0) {
        const factionStatus = getFactionStatusForLocation(state.location);
        if (factionStatus === FACTION_STATUS.HOSTILE) {
            triggerFactionAttack();
            saveGame();
            return;
        }
        if (factionStatus !== FACTION_STATUS.FRIENDLY && gameRandom() < getPoliceRaidChance(state.location)) {
            triggerPoliceRaid();
            saveGame();
            return;
        }
    }

    maybeShowStreetEncounter();
    saveGame();
}

function openTransitModal(dest) {
    state.pendingTravelDestination = dest;
    state.transitScentApplied = false;
    hideAllPopups();
    const needed = getScentSprayNeeded();
    const summary = document.getElementById('transit-inventory-summary');
    if (summary) {
        summary.textContent = getTransitScentSummary(needed);
    }
    const scentStatus = document.getElementById('transit-scent-status');
    if (scentStatus) scentStatus.textContent = state.transitScentApplied ? 'Scent spray applied.' : 'No scent spray applied.';
    const scentBtn = document.getElementById('transit-scent-btn');
    if (scentBtn) {
        scentBtn.disabled = state.scentSpray < needed;
        scentBtn.textContent = state.transitScentApplied ? 'SCENT SPRAY APPLIED' : 'USE SCENT SPRAY';
    }
    const container = document.getElementById('transit-shipping-options');
    if (container) {
        container.replaceChildren();
        const large = getAllDrugs().some(drug => (state.inventory[drug.id] ?? 0) >= LARGE_LOAD_UNITS);
        const boatPct = Math.round(getShippingSuccessChance('boat') * 100);
        const courierPct = Math.round(getShippingSuccessChance('courier') * 100);
        const options = large
            ? [
                { key: 'boat', label: 'SHIP BY BOAT', desc: `Cheap, ${boatPct}% success` },
                { key: 'aircraft', label: 'AIRCRAFT DELIVERY', desc: 'Free, guaranteed 100%' }
            ]
            : [
                { key: 'courier', label: 'COURIER', desc: `${courierPct}% success` },
                { key: 'stealth', label: 'STEALTH DELIVERY', desc: 'guaranteed' }
            ];
        options.forEach(option => {
            const cost = getShippingFee(option.key);
            const canAfford = state.cash >= cost;
            const wrap = document.createElement('div');
            wrap.className = 'space-y-1';
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'btn-3d btn-3d-cyan w-full py-3 text-slate-950 font-black rounded-xl text-xs tracking-wider uppercase';
            button.textContent = option.label;
            button.title = cost > 0 ? `${formatMoney(cost)}, ${option.desc}` : option.desc;
            button.disabled = !canAfford;
            button.onclick = () => chooseShipping(option.key);
            wrap.appendChild(button);
            if (cost > 0) {
                const feeLine = document.createElement('p');
                feeLine.className = 'text-[10px] text-slate-400 text-center';
                feeLine.textContent = canAfford
                    ? `Shipping fee: ${formatMoney(cost)}`
                    : `Shipping fee: ${formatMoney(cost)} - not enough cash`;
                wrap.appendChild(feeLine);
            }
            container.appendChild(wrap);
        });
    }
    document.getElementById('transit-modal').classList.remove('hidden');
}

function closeTransitModal() {
    document.getElementById('transit-modal').classList.add('hidden');
}

function cancelTransit() {
    state.pendingTravelDestination = null;
    state.transitScentApplied = false;
    closeTransitModal();
    updateUI();
    saveGame();
}

function useScentSpray() {
    if (state.transitScentApplied) return;
    const needed = getScentSprayNeeded();
    if (state.scentSpray < needed) {
        showGameMessage('Not enough scent spray.', 'danger');
        return;
    }
    state.scentSpray -= needed;
    state.transitScentApplied = true;
    const scentStatus = document.getElementById('transit-scent-status');
    if (scentStatus) scentStatus.textContent = 'Scent spray applied.';
    const scentBtn = document.getElementById('transit-scent-btn');
    if (scentBtn) {
        scentBtn.disabled = true;
        scentBtn.textContent = 'SCENT SPRAY APPLIED';
    }
    const summary = document.getElementById('transit-inventory-summary');
    if (summary) {
        summary.textContent = getTransitScentSummary(needed);
    }
    playGameSound('buy');
    updateUI();
    saveGame();
}

function chooseShipping(method) {
    if (!state.pendingTravelDestination) return;
    const dest = state.pendingTravelDestination;
    const fee = getShippingFee(method);
    if (state.cash < fee) {
        showGameMessage('Not enough cash for this shipping option.', 'danger');
        return;
    }
    state.cash -= fee;
    // The shipping result message covers this day, so skip the day report.
    suppressNextEndOfDayReport = true;
    const cheap = method === 'courier' || method === 'boat';
    let success = true;
    if (cheap) {
        if (state.transitScentApplied) {
            success = true;
        } else {
            success = gameRandom() < getShippingSuccessChance(method);
        }
    }
    state.pendingTravelDestination = null;
    state.transitScentApplied = false;
    closeTransitModal();

    if (success) {
        showGameMessage('Your shipment arrived safely.', 'success');
    } else {
        const police = gameRandom() < 0.5;
        if (police) {
            const seized = {};
            const seizedBasis = {};
            getAllDrugs().forEach(drug => {
                seized[drug.id] = state.inventory[drug.id] ?? 0;
                seizedBasis[drug.id] = state.costBasis[drug.id] ?? 0;
                state.inventory[drug.id] = 0;
                state.costBasis[drug.id] = 0;
            });
            state.seizedInventory = seized;
            state.seizedCostBasis = seizedBasis;
            showGameMessage('Police seized your shipment in transit!', 'danger');
        } else {
            getAllDrugs().forEach(drug => {
                const owned = state.inventory[drug.id] ?? 0;
                if (owned > 0) {
                    const keep = Math.floor(owned * (0.25 + 0.5 * gameRandom()));
                    const basis = state.costBasis[drug.id] ?? 0;
                    state.costBasis[drug.id] = owned > 0 ? Math.round((basis * keep) / owned) : 0;
                    state.inventory[drug.id] = keep;
                }
            });
            showGameMessage('Rivals robbed part of your shipment in transit!', 'danger');
        }
    }

    const applyArrival = () => {
        performTravel(dest);

        if (!success && state.seizedInventory && document.getElementById('police-modal').classList.contains('hidden')) {
            openBuybackModal(state.seizedInventory);
        }
        updateUI();
        saveGame();
    };

    // Cross-state arrivals show the destination postcard first. Arrival and its
    // checks run only after the player clicks Done.
    if (isCrossStateTravel(dest)) {
        showTravelPostcard(dest, applyArrival);
        return;
    }
    applyArrival();
}

// Buy-back uses the current city's base price. Another state's faction drug is
// not in state.prices, so use its home retail price instead of zero.
function getBuybackUnitPrice(drugId) {
    const price = state.prices && state.prices[drugId] ? state.prices[drugId] : 0;
    if (price > 0) return price;
    const faction = FACTIONS.find(item => item.exclusiveDrug.id === drugId);
    return faction ? faction.exclusiveDrug.price : 0;
}

function getBuybackCost(seized) {
    return Object.entries(seized).reduce((sum, [drugId, qty]) => sum + getBuybackUnitPrice(drugId) * qty, 0);
}

function openBuybackModal(seized) {
    state.seizedInventory = seized;
    const costEl = document.getElementById('buyback-cost');
    if (costEl) costEl.textContent = formatMoney(getBuybackCost(seized));
    document.getElementById('buyback-modal').classList.remove('hidden');
}

function closeBuybackModal() {
    document.getElementById('buyback-modal').classList.add('hidden');
}

function buybackStash() {
    if (!state.seizedInventory) return;
    const seized = state.seizedInventory;
    const lineCosts = {};
    let cost = 0;
    Object.entries(seized).forEach(([drugId, qty]) => {
        const lineCost = getBuybackUnitPrice(drugId) * qty;
        lineCosts[drugId] = lineCost;
        cost += lineCost;
    });
    if (state.cash < cost) {
        showGameMessage('Not enough cash to buy back your stash.', 'danger');
        return;
    }
    state.cash -= cost;
    const priorBasis = state.seizedCostBasis || {};
    Object.entries(seized).forEach(([drugId, qty]) => {
        state.inventory[drugId] = (state.inventory[drugId] ?? 0) + qty;
        const keptBasis = Number.isFinite(priorBasis[drugId]) ? priorBasis[drugId] : 0;
        state.costBasis[drugId] = (state.costBasis[drugId] ?? 0) + keptBasis + lineCosts[drugId];
    });
    state.seizedInventory = null;
    state.seizedCostBasis = null;
    closeBuybackModal();
    playGameSound('buy');
    updateUI();
    saveGame();
    showGameMessage('You bought back your seized stash.', 'success');
}

function declineBuyback() {
    state.seizedInventory = null;
    state.seizedCostBasis = null;
    closeBuybackModal();
    updateUI();
    saveGame();
}

function loseHalfInventory() {
    getAllDrugs().forEach(d => {
        const owned = state.inventory[d.id] ?? 0;
        const remaining = Math.floor(owned / 2);
        const basis = state.costBasis[d.id] ?? 0;
        state.costBasis[d.id] = owned > 0 ? Math.round((basis * remaining) / owned) : 0;
        state.inventory[d.id] = remaining;
        const purchasedOwned = state.purchasedInventory[d.id] ?? 0;
        state.purchasedInventory[d.id] = owned > 0 ? Math.floor((purchasedOwned * remaining) / owned) : 0;
    });
}

function triggerPoliceRaid() {
    dismissEndOfDayReport();
    state.pendingArrival = { type: 'police' };
    document.getElementById('police-hp').textContent = `${state.health}/${state.maxHealth}`;
    document.getElementById('police-weapon').textContent = state.weapon;
    document.getElementById('police-cash').textContent = formatMoney(state.cash);
    const heatEl = document.getElementById('police-heat');
    if (heatEl) {
        const stateCode = getLocationStateCode(state.location);
        const heat = getHeatForState(stateCode);
        const percent = Math.round(heat * HEAT_RAID_PER_LEVEL * 100);
        heatEl.textContent = `${STATE_NAMES[stateCode] || stateCode} ${heat} / ${HEAT_MAX}${heat > 0 ? ` (+${percent}% raid)` : ''}`;
    }
    const runBtn = document.getElementById('police-run-btn');
    const fightBtn = document.getElementById('police-fight-btn');
    if (fightBtn) fightBtn.textContent = `FIGHT BACK (${Math.round(getPoliceFightOdds() * 100)}% Success)`;
    const bribeBtn = document.getElementById('police-bribe-btn');
    const bribeCost = getPoliceBribeCost(state.location);
    if (runBtn) runBtn.textContent = `TRY TO RUN (${Math.round(getPoliceEscapeChance(state.location) * 100)}% Success)`;
    if (bribeBtn) {
        const canBribe = state.cash >= bribeCost;
        bribeBtn.disabled = !canBribe;
        bribeBtn.textContent = canBribe
            ? `BRIBE COPS (${formatMoney(bribeCost)})`
            : `BRIBE COPS (${formatMoney(bribeCost)}) — NOT ENOUGH CASH`;
    }
    document.getElementById('police-modal').classList.remove('hidden');
    syncAddictionPauseState();
}

function finishPoliceEncounter(tookDamage = false, wasShot = false) {
    document.getElementById('police-modal').classList.add('hidden');
    state.pendingArrival = null;
    if (state.health <= 0) {
        endGame(true);
    } else {
        updateUI();
        if (tookDamage) {
            if (wasShot) {
                state.shotWound = true;
                clearAvatarReaction();
                updatePlayerAvatar();
            } else if (!isLowHealth()) {
                triggerAvatarReaction('bruised');
            }
        }
        saveGame();
    }
}

function policeAction(choice, notice = '') {
    if (document.getElementById('police-modal').classList.contains('hidden')) return;
    const prefix = notice ? `${notice} ` : '';

    if (choice === 'run') {
        if (gameRandom() < getPoliceEscapeChance(state.location)) {
            playGameSound('escape');
            showGameMessage(`${prefix}You successfully evaded Officer Hardass on the backstreets!`, notice ? 'info' : 'success');
        } else {
            const damage = Math.floor(gameRandom() * 30) + 15;
            state.health = Math.max(0, state.health - damage);
            const fine = Math.floor(state.cash * getPoliceRunFineRate(state.location) * getFineMultiplier());
            state.cash -= fine;
            recordCareerFine(fine);
            adjustFactionReputation(state.location, -FACTION_POLICE_RUN_PENALTY);
            addCrimeHeat(state.location);
            playGameSound('hurt');
            showGameMessage(`${prefix}Caught! Officer Hardass roughs you up for ${damage} damage and seizes ${formatMoney(fine)} in cash!`, 'danger');
            finishPoliceEncounter(true);
            return;
        }
        finishPoliceEncounter();
    } else if (choice === 'fight') {
        if (gameRandom() * 100 < getPoliceFightDamage()) {
            playGameSound('win');
            showGameMessage(`With your ${state.weapon}, you outgunned the patrol and escaped into the city!`, 'success');
            addRespect(POLICE_FIGHT_RESPECT);
            if (state.runStats) state.runStats.policeWins += 1;
            addCrimeHeat(state.location);
        } else {
            const damage = Math.floor(gameRandom() * 40) + 20;
            state.health = Math.max(0, state.health - damage);
            const fine = Math.floor(state.cash * getPoliceFightFineRate(state.location) * getFineMultiplier());
            state.cash -= fine;
            recordCareerFine(fine);
            adjustFactionReputation(state.location, -FACTION_POLICE_FIGHT_PENALTY);
            addCrimeHeat(state.location);
            playGameSound('hurt');
            showGameMessage(`You were outgunned! Caught ${damage} damage, lost ${formatMoney(fine)}, and lost some inventory!`, 'danger');
            loseHalfInventory();
            finishPoliceEncounter(true, true);
            return;
        }
        finishPoliceEncounter();
    } else if (choice === 'bribe') {
        const bribeCost = getPoliceBribeCost(state.location);
        if (state.cash >= bribeCost) {
            state.cash -= bribeCost;
            playGameSound('pay');
            showGameMessage(`You bribed Officer Hardass with ${formatMoney(bribeCost)}. He walks away looking the other way.`, 'success');
            finishPoliceEncounter();
        } else {
            showGameMessage(`You don't have ${formatMoney(bribeCost)} to bribe them!`, 'danger');
        }
    }
}

