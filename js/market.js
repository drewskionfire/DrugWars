function recordVisitedCityPrices(loc = state.location) {
    if (!LOCATION_NAMES.includes(loc)) return;
    const basePrices = state.locationPrices[loc] || {};
    const faction = getFactionForLocation(loc);
    const prices = {};
    DRUG_DATA.forEach(drug => {
        if (!isDrugAvailableInLocation(drug.id, loc)) return;
        const basePrice = basePrices[drug.id] ?? 0;
        const buyPrice = getBuyPrice(basePrice, drug.id, loc);
        prices[drug.id] = buyPrice === null ? basePrice : buyPrice;
    });
    const sellPrices = {};
    getAccountedDrugsForLocation(loc).forEach(drug => {
        const basePrice = faction && faction.exclusiveDrug.id === drug.id
            ? faction.exclusiveDrug.price
            : (basePrices[drug.id] ?? 0);
        sellPrices[drug.id] = getBaseSellPrice(basePrice, loc);
    });
    state.priceNotebook[loc] = { day: state.day, prices, sellPrices, sellPricesBase: true };
}

function getLiveBasePrice(drugId, loc) {
    if (loc === state.location && state.prices[drugId] !== undefined) return state.prices[drugId];
    const faction = getFactionForLocation(loc);
    if (faction && faction.exclusiveDrug.id === drugId) return faction.exclusiveDrug.price;
    return state.locationPrices[loc]?.[drugId] ?? 0;
}

function getKnownSellPrice(loc, drugId) {
    if (!getAccountedDrugsForLocation(loc).some(drug => drug.id === drugId)) return null;
    const basePrice = getLiveBasePrice(drugId, loc);
    if (!(basePrice > 0)) return null;
    return getSellPrice(basePrice, loc, getHighModifiers(), drugId);
}

function getOwnedDrugDeals() {
    return getAllDrugs().map(drug => {
        const owned = state.inventory[drug.id] ?? 0;
        if (owned <= 0) return null;
        let best = null;
        LOCATION_NAMES.forEach(loc => {
            const sellPrice = getKnownSellPrice(loc, drug.id);
            if (sellPrice === null) return;
            if (!best || sellPrice > best.sellPrice || (sellPrice === best.sellPrice && loc === state.location)) {
                best = { city: loc, sellPrice };
            }
        });
        if (!best) return null;
        const basis = state.costBasis[drug.id] ?? 0;
        return {
            drug,
            owned,
            city: best.city,
            sellPrice: best.sellPrice,
            profitPerUnit: Math.round(best.sellPrice - (basis / owned))
        };
    }).filter(Boolean);
}

function getDealProfitStyle(profitPerUnit) {
    if (profitPerUnit > 0) {
        return { label: `PROFIT +${formatMoney(profitPerUnit)}/UNIT`, className: 'text-emerald-300', boxClassName: 'border-emerald-700/50 bg-emerald-950/30' };
    }
    if (profitPerUnit < 0) {
        return { label: `LOSS -${formatMoney(Math.abs(profitPerUnit))}/UNIT`, className: 'text-rose-300', boxClassName: 'border-rose-700/50 bg-rose-950/30' };
    }
    return { label: 'BREAK EVEN $0/UNIT', className: 'text-slate-300', boxClassName: 'border-slate-800 bg-slate-950/85' };
}

function renderCoatDeals() {
    const list = document.getElementById('coat-deals-list');
    const count = document.getElementById('coat-deals-count');
    if (!list) return;
    list.replaceChildren();
    const deals = getOwnedDrugDeals();
    if (count) count.textContent = `${deals.length} ${deals.length === 1 ? 'ITEM' : 'ITEMS'}`;
    if (deals.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'text-[10px] text-slate-400 leading-snug';
        empty.textContent = 'Your coat is empty. Buy goods to see the best sell city and profit per unit.';
        list.appendChild(empty);
        return;
    }
    deals.forEach(deal => {
        const profit = getDealProfitStyle(deal.profitPerUnit);
        const row = document.createElement('div');
        row.dataset.dealDrug = deal.drug.id;
        row.className = `rounded-lg border px-2.5 py-1.5 ${profit.boxClassName}`;
        row.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <span class="text-[10px] font-extrabold text-slate-100 truncate">${deal.drug.name} <span class="text-slate-400">×${deal.owned}</span></span>
                <span class="shrink-0 text-[10px] font-extrabold ${profit.className}">${profit.label}</span>
            </div>
            <p class="text-[10px] text-slate-400 mt-0.5">Best sell: <span class="font-bold text-slate-200">${deal.city}</span> ${formatMoney(deal.sellPrice)}/unit</p>
        `;
        list.appendChild(row);
    });
}

function appendTickerRumors(tickerText) {
    const rumors = Array.isArray(state.rumors) ? state.rumors : [];
    if (!rumors.length) return;
    const block = document.createElement('div');
    block.dataset.rumorBlock = 'true';
    block.className = 'mt-1.5 pt-1.5 border-t border-slate-700/60 space-y-0.5';
    const label = document.createElement('div');
    label.className = 'text-[9px] font-extrabold uppercase tracking-wide text-amber-300/90';
    label.textContent = `Rumor mill — Day ${state.day}`;
    block.appendChild(label);
    rumors.forEach(rumor => {
        const line = document.createElement('div');
        line.dataset.rumor = `${rumor.drugId}:${rumor.city}:${rumor.kind}`;
        line.className = 'text-[10.5px] text-slate-300 leading-snug';
        line.textContent = `• ${getRumorText(rumor)}`;
        block.appendChild(line);
    });
    tickerText.appendChild(block);
}

function showRankUpTicker(rank) {
    const ticker = document.getElementById('event-ticker');
    const tickerText = document.getElementById('ticker-text');
    if (!ticker || !tickerText) return;
    ticker.className = "shrink-0 mx-3 mt-2.5 mb-2 card-3d bg-amber-950/40 border-amber-700/70 rounded-xl p-2.5 flex items-start gap-2.5 transition-all";
    const headline = document.createElement('span');
    headline.className = 'text-accentYellow font-extrabold uppercase';
    headline.textContent = `RANK UP — ${rank.name}!`;
    tickerText.replaceChildren(headline, document.createElement('br'), document.createTextNode(rank.perk));
    appendTickerRumors(tickerText);
    appendTickerPriceWatchAlerts(tickerText);
}

function updateTicker(message = null) {
    const ticker = document.getElementById('event-ticker');
    const tickerText = document.getElementById('ticker-text');
    if (!ticker || !tickerText) return;

    if (state.currentEvent) {
        ticker.className = "shrink-0 mx-3 mt-2.5 mb-2 card-3d bg-rose-950/35 border-rose-800/70 rounded-xl p-2.5 flex items-start gap-2.5 transition-all";
        const headline = document.createElement('span');
        headline.className = 'text-rose-400 font-extrabold uppercase';
        headline.textContent = `[EVENT] ${state.currentEvent.msg}`;
        tickerText.replaceChildren(headline, document.createElement('br'), document.createTextNode(state.currentEvent.text));
    } else {
        ticker.className = "shrink-0 mx-3 mt-2.5 mb-2 card-3d rounded-xl p-2.5 flex items-start gap-2.5 transition-all";
        const defaultMessage = state.mode === RUN_MODES.freeplay.id
            ? `Welcome to ${state.location}! Debt does not grow in Free Play. The bank pays no interest. Trade goods to profit.`
            : `Welcome to ${state.location}! Debt compounds daily at 10%. Trade goods to profit.`;
        tickerText.textContent = message || defaultMessage;
    }
    appendTickerRumors(tickerText);
    appendTickerPriceWatchAlerts(tickerText);
}

function getBaseAvatarEmotion() {
    if (isPlayerDead) return 'dead';
    // A gunshot wound stays visible until the player visits the clinic.
    if (state.shotWound) {
        if (state.comeDown > 0) return 'sick';
        return 'shot';
    }
    const faction = getFactionForLocation(state.location);
    if (faction && getFactionStatusForLocation(state.location) === FACTION_STATUS.HOSTILE) return 'angry';
    if (isLowHealth()) return 'worried';
    if (getActiveHigh()) return 'stoned';
    if (state.comeDown > 0) return 'sick';
    return 'neutral';
}

function getAvatarEmotion() {
    return avatarReaction || getBaseAvatarEmotion();
}

function clearAvatarReaction() {
    if (avatarReactionTimer !== null) {
        clearTimeout(avatarReactionTimer);
        avatarReactionTimer = null;
    }
    avatarReaction = null;
}

function triggerAvatarReaction(emotion, duration = AVATAR_REACTION_MS) {
    if (isPlayerDead || !AVATAR_EMOTIONS[emotion]) return;
    if (avatarReactionTimer !== null) clearTimeout(avatarReactionTimer);
    avatarReaction = emotion;
    updatePlayerAvatar();
    avatarReactionTimer = setTimeout(() => {
        avatarReaction = null;
        avatarReactionTimer = null;
        updatePlayerAvatar();
    }, duration);
}

function isLowHealth() {
    return state.health > 0 && state.health <= state.maxHealth * LOW_HEALTH_RATIO;
}

function preloadAvatarEmotions() {
    Object.values(AVATAR_EMOTIONS).forEach(src => {
        const image = new Image();
        image.src = src;
    });
}

function updatePlayerAvatar() {
    const avatar = document.getElementById('player-avatar');
    if (!avatar) return;
    const emotion = getAvatarEmotion();
    const src = AVATAR_EMOTIONS[emotion] || AVATAR_EMOTIONS.neutral;
    avatar.dataset.emotion = emotion;
    avatar.dataset.baseEmotion = getBaseAvatarEmotion();
    if (avatar.getAttribute('src') !== src) avatar.setAttribute('src', src);
    avatar.alt = `Player avatar: ${emotion}`;
    const frame = avatar.parentElement;
    if (frame) frame.classList.toggle('has-shot-wound', state.shotWound === true && emotion === 'sick');

    const avatarBg = document.getElementById('player-avatar-bg');
    const backdrop = document.getElementById('app-backdrop-bg');
    const backdropSrc = backdrop ? backdrop.getAttribute('src') : '';
    if (avatarBg && backdropSrc) {
        const backdropUrl = `url("${backdropSrc}")`;
        if (avatarBg.style.backgroundImage !== backdropUrl) avatarBg.style.backgroundImage = backdropUrl;
    }
}

function updateUI() {
    updateLoanLimit();
    state.prices = { ...(state.locationPrices[state.location] || {}) };
    const localFaction = getFactionForLocation(state.location);
    if (localFaction) state.prices[localFaction.exclusiveDrug.id] = localFaction.exclusiveDrug.price;
    recordVisitedCityPrices();
    if (checkPriceWatchAlerts()) updateTicker();

    const dayLimit = hasDayLimit();
    const progress = dayLimit ? clamp((state.day / state.maxDays) * 100, 0, 100) : 100;
    document.getElementById('day-text').textContent = dayLimit ? `DAY ${state.day} / ${state.maxDays}` : `DAY ${state.day} / FREE`;
    document.getElementById('day-progress-bar').style.width = `${progress}%`;
    const modeLine = document.getElementById('stat-mode');
    if (modeLine) modeLine.textContent = getRunModeBadge();
    document.getElementById('current-location').textContent = state.location;
    document.getElementById('stat-cash').textContent = formatMoney(state.cash);
    document.getElementById('stat-debt').textContent = formatMoney(state.debt);
    document.getElementById('stat-bank').textContent = formatMoney(state.bank);

    const usedSlots = getUsedSlots();
    document.getElementById('stat-coat').textContent = `${usedSlots} / ${state.coatMax}`;
    document.getElementById('stat-health').textContent = `${state.health}/${state.maxHealth}`;
    document.getElementById('stat-weapon').textContent = state.weapon;
    const statDamage = document.getElementById('stat-damage');
    if (statDamage) statDamage.textContent = `Damage: ${getPoliceFightDamage()}`;
    document.getElementById('market-modal-subtitle').textContent = `${state.location} • Coat: ${usedSlots} / ${state.coatMax} • Cash: ${formatMoney(state.cash)}`;
    document.getElementById('compare-modal-subtitle').textContent = `All ${LOCATION_NAMES.length} cities in ${Object.keys(STATE_NAMES).length} states • Day ${state.day} prices`;

    renderMarketList();
    renderCoatDeals();
    renderPriceComparison();
    renderBankState();
    renderSharkState();
    renderClinicState();
    renderWeaponShopState();
    renderFactionState();
    updatePlayerAvatar();
    renderHighState();
    renderAddictionState();
    renderTrapHouse();
    renderRespectState();
    renderHeatState();
    renderFirstRunGuide();
    renderFirstDayTutorial();
    renderStreetJob();
    renderCareer();
    updateChristmasTheme();
    if (pendingJobMessage) {
        const notice = pendingJobMessage;
        pendingJobMessage = null;
        showGameMessage(notice.message, notice.type);
    }
}

function renderHighState() {
    const row = document.getElementById('high-status-row');
    const chip = document.getElementById('high-chip');
    const comeDownRow = document.getElementById('come-down-row');
    const active = getActiveHigh();
    const chipPrefix = document.getElementById('high-chip-prefix');
    const chipDrug = document.getElementById('high-chip-drug');
    const chipDays = document.getElementById('high-chip-days');
    const daysLeftText = days => `${days} ${days === 1 ? 'DAY' : 'DAYS'} LEFT`;
    if (!active) {
        if (row) row.classList.add('hidden');
        const inComeDown = state.comeDown > 0;
        if (comeDownRow) comeDownRow.classList.toggle('hidden', !inComeDown);
        const comeDownDays = document.getElementById('stat-come-down-days');
        if (comeDownDays) comeDownDays.textContent = daysLeftText(state.comeDown);
        if (chip) {
            chip.classList.toggle('hidden', !inComeDown);
            if (inComeDown) {
                if (chipPrefix) chipPrefix.textContent = '';
                if (chipDrug) chipDrug.textContent = 'COME-DOWN';
                if (chipDays) chipDays.textContent = daysLeftText(state.comeDown);
            }
        }
        return;
    }
    if (comeDownRow) comeDownRow.classList.add('hidden');
    const daysText = daysLeftText(active.remaining);
    if (row) {
        row.classList.remove('hidden');
        const drugEl = document.getElementById('stat-high-drug');
        const daysEl = document.getElementById('stat-high-days');
        const effectsEl = document.getElementById('stat-high-effects');
        if (drugEl) drugEl.textContent = active.drug.name;
        if (daysEl) daysEl.textContent = daysText;
        if (effectsEl) {
            const tolerance = active.dose > 1 ? `Tolerance: ${Math.round(getToleranceMultiplier(active.dose) * 100)}% effect. ` : '';
            effectsEl.textContent = `${tolerance}${formatHighEffects(active.high)}`;
        }
    }
    if (chip) {
        chip.classList.remove('hidden');
        if (chipPrefix) chipPrefix.textContent = 'HIGH: ';
        if (chipDrug) chipDrug.textContent = active.drug.name;
        if (chipDays) chipDays.textContent = daysText;
    }
}

function renderRespectState() {
    const rankIndex = getRespectRankIndex();
    const rank = RESPECT_RANKS[rankIndex];
    const nextRank = RESPECT_RANKS[rankIndex + 1] || null;
    const rankEl = document.getElementById('stat-rank');
    const respectEl = document.getElementById('stat-respect');
    const barEl = document.getElementById('respect-progress-bar');
    const perkEl = document.getElementById('rank-perk');
    if (rankEl) rankEl.textContent = rank.name;
    if (perkEl) perkEl.textContent = rank.perk;
    if (nextRank) {
        const progress = ((state.respect - rank.threshold) / (nextRank.threshold - rank.threshold)) * 100;
        if (barEl) barEl.style.width = `${clamp(progress, 0, 100)}%`;
        if (respectEl) respectEl.textContent = `${state.respect} / ${nextRank.threshold}`;
    } else {
        if (barEl) barEl.style.width = '100%';
        if (respectEl) respectEl.textContent = `${state.respect} (MAX)`;
    }
}

function renderHeatState() {
    const stateCode = getLocationStateCode(state.location);
    const heat = getHeatForState(stateCode);
    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };
    setText('stat-heat-state', STATE_NAMES[stateCode] || stateCode || '');
    setText('stat-heat-level', `${heat} / ${HEAT_MAX}`);
    const bar = document.getElementById('heat-progress-bar');
    if (bar) bar.style.width = `${clamp((heat / HEAT_MAX) * 100, 0, 100)}%`;
    setText('stat-heat-effects', heat > 0
        ? `+${Math.round(heat * HEAT_RAID_PER_LEVEL * 100)}% police raid chance here. Travel to another state to cool it.`
        : 'No extra police raid chance here. Crimes in this state raise heat.');
    if (heat > 0) showFirstUseHintOnce('heat');
}

function renderMarketList() {
    const marketList = document.getElementById('market-list');
    marketList.replaceChildren();
    const faction = getFactionForLocation(state.location);
    const factionStatus = getFactionStatusForLocation(state.location);

    getAccountedDrugsForLocation(state.location).forEach(d => {
        const basePrice = state.prices[d.id] ?? 0;
        const buyPrice = getBuyPrice(basePrice, d.id, state.location);
        const displayPrice = buyPrice === null ? basePrice : buyPrice;
        const owned = state.inventory[d.id] ?? 0;
        const isEvent = state.currentEvent && state.currentEvent.drug === d.id && (!state.currentEvent.targetLoc || state.currentEvent.targetLoc === state.location);
        const isExclusive = isFactionExclusiveDrug(d.id);
        const buyLocked = buyPrice === null;
        const activeHigh = getActiveHigh();
        const highBadge = activeHigh && activeHigh.drug.id === d.id
            ? `<span class="text-[9px] bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold px-1.5 py-0.5 rounded">HIGH • ${activeHigh.remaining}D</span>`
            : '';

        let trendBadge = '';
        if (isEvent) {
            trendBadge = state.currentEvent.factor < 1
                ? `<span class="text-[9px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold px-1.5 py-0.5 rounded">▼ CHEAP!</span>`
                : `<span class="text-[9px] bg-rose-500/15 text-rose-400 border border-rose-500/30 font-bold px-1.5 py-0.5 rounded">▲ HIGH!</span>`;
        }

        let factionBadge = '';
        if (isExclusive) {
            if (buyLocked) {
                factionBadge = `<span class="text-[9px] bg-rose-500/15 text-rose-400 border border-rose-500/30 font-bold px-1.5 py-0.5 rounded">FACTION • HOSTILE</span>`;
            } else if (factionStatus === FACTION_STATUS.FRIENDLY) {
                factionBadge = `<span class="text-[9px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-bold px-1.5 py-0.5 rounded">FACTION • 25% OFF</span>`;
            } else {
                factionBadge = `<span class="text-[9px] bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold px-1.5 py-0.5 rounded">FACTION EXCLUSIVE</span>`;
            }
        } else if (factionStatus === FACTION_STATUS.FRIENDLY) {
            factionBadge = `<span class="text-[9px] bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold px-1.5 py-0.5 rounded">FRIENDLY • 50% OFF</span>`;
        }

        const sourceDiscount = !isExclusive && faction && faction.sourceDiscounts ? (faction.sourceDiscounts[d.id] || 0) : 0;
        const sourceBadge = sourceDiscount > 0
            ? `<span class="text-[9px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-bold px-1.5 py-0.5 rounded">LOCAL SOURCE • ${Math.round(sourceDiscount * 100)}% OFF</span>`
            : '';

        const card = document.createElement('div');
        card.className = "card-3d rounded-xl p-2.5 flex justify-between items-center gap-2";
        card.innerHTML = `
            <div onclick="openTradeModal('${d.id}', 'BUY')" class="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                <span class="text-xl w-10 h-10 shrink-0 bg-slate-950 rounded-xl flex items-center justify-center border border-slate-800 shadow-inner">${getDrugIconMarkup(d, 'w-8 h-8')}</span>
                <div class="min-w-0">
                    <div class="flex items-center flex-wrap gap-x-1.5 gap-y-1">
                        <span class="font-bold text-xs text-slate-100 tracking-wide">${d.name}</span>
                        ${trendBadge}
                        ${factionBadge}
                        ${sourceBadge}
                        ${highBadge}
                    </div>
                    <div class="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-400 mt-0.5">
                        <span>${buyLocked ? 'Price: <span class="text-rose-400 font-bold">LOCKED</span>' : `Price: <span class="text-emerald-400 font-bold">${formatMoney(displayPrice)}</span>`}</span>
                        <span>Own: <span class="text-accentCyan font-bold">${owned}</span></span>
                    </div>
                </div>
            </div>
            <div class="flex gap-2 shrink-0">
                <button onclick="openTradeModal('${d.id}', 'BUY')" class="btn-3d btn-3d-emerald-soft px-3 py-1.5 text-emerald-300 font-extrabold text-[10.5px] rounded-lg" ${buyLocked ? 'disabled' : ''}>${buyLocked ? 'LOCKED' : 'BUY'}</button>
                <button onclick="openTradeModal('${d.id}', 'SELL')" class="btn-3d btn-3d-rose-soft px-3 py-1.5 text-rose-300 font-extrabold text-[10.5px] rounded-lg ${owned > 0 ? '' : 'opacity-40'}" ${owned > 0 ? '' : 'disabled'}>SELL</button>
            </div>
        `;
        marketList.appendChild(card);
    });
}

function renderPriceRumors() {
    const wrap = document.getElementById('price-compare-rumors');
    if (!wrap) return;
    wrap.replaceChildren();
    const rumors = Array.isArray(state.rumors) ? state.rumors : [];
    if (!rumors.length) {
        wrap.classList.add('hidden');
        return;
    }
    wrap.classList.remove('hidden');
    const title = document.createElement('div');
    title.className = 'text-[9px] font-extrabold uppercase tracking-wide text-amber-300';
    title.textContent = `Today's rumors — may be wrong (Day ${state.day})`;
    wrap.appendChild(title);
    rumors.forEach(rumor => {
        const line = document.createElement('div');
        line.dataset.rumor = `${rumor.drugId}:${rumor.city}:${rumor.kind}`;
        line.className = 'text-[10px] text-slate-300 leading-snug';
        line.textContent = `• ${getRumorText(rumor)}`;
        wrap.appendChild(line);
    });
    const hint = document.createElement('div');
    hint.className = 'text-[9px] text-slate-400 leading-snug';
    hint.textContent = 'Check the city prices below before you travel.';
    wrap.appendChild(hint);
}

function renderPriceEvents() {
    const wrap = document.getElementById('price-compare-events');
    if (!wrap) return;
    wrap.replaceChildren();
    const log = Array.isArray(state.eventLog) ? state.eventLog : [];
    if (!log.length) {
        wrap.classList.add('hidden');
        return;
    }
    wrap.classList.remove('hidden');
    const title = document.createElement('div');
    title.className = 'text-[9px] font-extrabold uppercase tracking-wide text-rose-300';
    title.textContent = `Recent market events (last ${log.length})`;
    wrap.appendChild(title);
    log.forEach(entry => {
        const line = document.createElement('div');
        line.className = 'text-[10px] text-slate-300 leading-snug';
        const drug = DRUG_DATA.find(item => item.id === entry.drug);
        const drugName = drug ? drug.name : entry.drug;
        const direction = entry.factor < 1 ? 'crash' : 'spike';
        line.textContent = `• Day ${entry.day}: ${entry.msg} (${drugName} ${direction})`;
        wrap.appendChild(line);
    });
    const hint = document.createElement('div');
    hint.className = 'text-[9px] text-slate-400 leading-snug';
    hint.textContent = 'Events move prices for one day. Check the city prices below before you travel.';
    wrap.appendChild(hint);
}

// A price watch has a drug, a city and a target sell price. Its chip shows
// today's live sell price, and the watch is met when you are in that city and
// its live sell price reaches the target.
function getPriceWatchEntry(drugId, city) {
    return (state.priceWatch || []).find(watch => watch.drugId === drugId && watch.city === city) || null;
}

function isPriceWatchMet(watch) {
    if (!watch || watch.city !== state.location) return false;
    const price = getKnownSellPrice(watch.city, watch.drugId);
    return price !== null && price >= watch.target;
}

function getMetPriceWatches() {
    return (state.priceWatch || []).filter(watch => watch.metDay === state.day && isPriceWatchMet(watch));
}

function checkPriceWatchAlerts() {
    let changed = false;
    (state.priceWatch || []).forEach(watch => {
        if (isPriceWatchMet(watch) && watch.metDay !== state.day) {
            watch.metDay = state.day;
            changed = true;
        }
    });
    return changed;
}

function getPriceWatchChipHtml(drug, watch) {
    const met = isPriceWatchMet(watch);
    const known = getKnownSellPrice(watch.city, watch.drugId);
    let statusText;
    if (met) {
        statusText = `MET • sells for ${formatMoney(known)}`;
    } else {
        statusText = known !== null ? `now ${formatMoney(known)}` : 'no price';
    }
    return `
        <div class="flex items-center justify-between gap-2 rounded-md border px-2 py-1 ${
            met ? 'border-emerald-700/50 bg-emerald-950/30' : 'border-slate-800/80 bg-slate-900/60'
        }" data-watch-chip="${watch.city}" data-watch-met="${met ? 'true' : 'false'}">
            <div class="min-w-0 text-[10px] leading-snug">
                <span class="font-extrabold text-slate-100">${watch.city}</span>
                <span class="text-slate-400"> ≥ ${formatMoney(watch.target)}</span>
                <span class="font-bold ${met ? 'text-emerald-300' : 'text-slate-400'}"> • ${statusText}</span>
            </div>
            <button type="button" onclick="removePriceWatch('${watch.drugId}', '${watch.city}')" aria-label="Remove watch for ${drug.name} in ${watch.city}" class="btn-3d btn-3d-slate shrink-0 px-2 py-1 rounded-md text-[10px] font-extrabold text-slate-300">×</button>
        </div>
    `;
}

function getPriceWatchBoxHtml(drug) {
    const watchCities = LOCATION_NAMES.filter(loc => isDrugAvailableInLocation(drug.id, loc));
    const defaultCity = watchCities.includes(state.location) ? state.location : watchCities[0];
    const optionsHtml = watchCities.map(loc => `<option value="${loc}"${loc === defaultCity ? ' selected' : ''}>${loc}</option>`).join('');
    const watches = (state.priceWatch || []).filter(watch => watch.drugId === drug.id);
    const chipsHtml = watches.map(watch => getPriceWatchChipHtml(drug, watch)).join('');
    return `
        <div class="rounded-lg border border-slate-800 bg-slate-950/85 p-2 space-y-1.5" data-watch-box="${drug.id}">
            <div class="flex items-center gap-1.5">
                <select id="watch-city-${drug.id}" aria-label="City to watch for ${drug.name}" class="min-w-0 flex-1 bg-slate-950 border border-slate-700 rounded-md px-1.5 py-1.5 text-[10px] font-bold text-slate-200">${optionsHtml}</select>
                <input id="watch-target-${drug.id}" type="number" min="1" step="1" inputmode="numeric" placeholder="Target $" aria-label="Target sell price for ${drug.name}" class="w-20 bg-slate-950 border border-slate-700 rounded-md px-1.5 py-1.5 text-[10px] font-bold text-slate-100">
                <button type="button" onclick="setPriceWatch('${drug.id}')" class="btn-3d btn-3d-cyan shrink-0 px-2.5 py-1.5 rounded-md text-slate-950 text-[10px] font-extrabold">WATCH</button>
            </div>
            ${chipsHtml ? `<div class="space-y-1" data-watch-list="${drug.id}">${chipsHtml}</div>` : ''}
        </div>
    `;
}

function getPriceWatchAlertText(watch) {
    const drug = DRUG_DATA.find(item => item.id === watch.drugId);
    if (!drug) return '';
    const price = getKnownSellPrice(watch.city, watch.drugId);
    return `Price watch: ${drug.name} sells for ${formatMoney(price ?? 0)} in ${watch.city} — your ${formatMoney(watch.target)} target is met.`;
}

function appendTickerPriceWatchAlerts(tickerText) {
    const watches = getMetPriceWatches();
    if (!watches.length) return;
    const block = document.createElement('div');
    block.dataset.watchBlock = 'true';
    block.className = 'mt-1.5 pt-1.5 border-t border-slate-700/60 space-y-0.5';
    const label = document.createElement('div');
    label.className = 'text-[9px] font-extrabold uppercase tracking-wide text-emerald-300/90';
    label.textContent = `Price watch — Day ${state.day}`;
    block.appendChild(label);
    watches.forEach(watch => {
        const line = document.createElement('div');
        line.dataset.watchAlert = `${watch.drugId}:${watch.city}`;
        line.className = 'text-[10.5px] text-emerald-200 leading-snug';
        line.textContent = `• ${getPriceWatchAlertText(watch)}`;
        block.appendChild(line);
    });
    tickerText.appendChild(block);
}

function setPriceWatch(drugId) {
    const drug = DRUG_DATA.find(item => item.id === drugId);
    if (!drug) return;
    const cityEl = document.getElementById(`watch-city-${drugId}`);
    const targetEl = document.getElementById(`watch-target-${drugId}`);
    const city = cityEl ? cityEl.value : state.location;
    if (!LOCATION_NAMES.includes(city) || !isDrugAvailableInLocation(drugId, city)) return;
    const target = Math.floor(Number(targetEl ? targetEl.value : NaN));
    if (!Number.isFinite(target) || target < 1) {
        showGameMessage('Enter a target sell price first.', 'danger');
        return;
    }
    state.priceWatch = state.priceWatch || [];
    const existing = getPriceWatchEntry(drugId, city);
    if (existing) {
        existing.target = target;
        existing.metDay = null;
    } else {
        state.priceWatch.push({ drugId, city, target, metDay: null });
    }
    if (targetEl) targetEl.value = '';
    updateUI();
    saveGame();
}

function removePriceWatch(drugId, city) {
    state.priceWatch = state.priceWatch || [];
    const before = state.priceWatch.length;
    state.priceWatch = state.priceWatch.filter(watch => !(watch.drugId === drugId && watch.city === city));
    if (state.priceWatch.length === before) return;
    updateUI();
    saveGame();
}

function renderPriceComparison() {
    renderPriceRumors();
    renderPriceEvents();
    const list = document.getElementById('price-comparison-list');
    if (!list) return;
    list.replaceChildren();

    DRUG_DATA.forEach(d => {
        const currentBase = getLiveBasePrice(d.id, state.location);
        const currentBuy = getBuyPrice(currentBase, d.id, state.location);
        const currentPrice = currentBuy === null ? currentBase : currentBuy;

        const districtRowsHtml = LOCATION_NAMES.map(loc => {
            const isCurrent = loc === state.location;
            const basePrice = getLiveBasePrice(d.id, loc);
            const buyPrice = getBuyPrice(basePrice, d.id, loc);
            const price = buyPrice === null ? basePrice : buyPrice;
            const news = getPriceNews(d.id, loc);
            const newsHtml = news
                ? `<div data-price-news="${news.direction}" data-news-reason="${news.reason}" title="${getPriceNewsLine(news)}" class="text-[9px] font-extrabold leading-tight mt-0.5 ${news.direction === 'high' ? 'text-rose-300' : 'text-emerald-300'}">${getPriceNewsTagText(news)}</div>`
                : '';
            let arrowHtml = `<span class="text-[10px] font-bold text-slate-500">—</span>`;

            if (!isCurrent) {
                if (price > currentPrice) {
                    arrowHtml = `<span class="inline-flex items-center text-emerald-400" title="Higher than ${state.location}"><svg class="icon w-3.5 h-3.5 stroke-[2.75]" aria-hidden="true"><use href="#i-arrow-up"></use></svg></span>`;
                } else if (price < currentPrice) {
                    arrowHtml = `<span class="inline-flex items-center text-rose-400" title="Lower than ${state.location}"><svg class="icon w-3.5 h-3.5 stroke-[2.75]" aria-hidden="true"><use href="#i-arrow-down"></use></svg></span>`;
                }
            }

            return `
                <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg border ${
                    isCurrent
                        ? 'bg-accentCyan/10 border-accentCyan/40'
                        : 'bg-slate-950/85 border-slate-800/80'
                }">
                    <div class="min-w-0 pr-1.5">
                        <div class="text-[10px] font-bold truncate ${isCurrent ? 'text-accentCyan' : 'text-slate-300'}">${loc}</div>
                        <div class="text-[11px] font-extrabold text-slate-100">${formatMoney(price)}</div>
                        ${newsHtml}
                    </div>
                    <div class="shrink-0 flex items-center gap-1.5">
                        ${arrowHtml}
                    </div>
                </div>
            `;
        }).join('');

        const card = document.createElement('div');
        card.className = "card-3d rounded-xl p-2.5 space-y-2";
        card.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="text-lg w-8 h-8 shrink-0 bg-slate-950 rounded-lg flex items-center justify-center border border-slate-800">${getDrugIconMarkup(d, 'w-7 h-7')}</span>
                    <div class="min-w-0">
                        <div class="font-extrabold text-xs text-slate-100 tracking-wide">${d.name}</div>
                        <div class="text-[10px] text-slate-400">Here (${state.location}): <span class="text-emerald-400 font-bold">${formatMoney(currentPrice)}</span></div>
                    </div>
                </div>
                <span class="text-[10px] font-bold text-accentCyan bg-slate-950 border border-slate-800 px-2 py-0.5 rounded-md shrink-0">Own: ${state.inventory[d.id]}</span>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
                ${districtRowsHtml}
            </div>
            ${getPriceWatchBoxHtml(d)}
        `;
        list.appendChild(card);
    });
}

function getUsedSlots() {
    return Object.values(state.inventory).reduce((total, amount) => total + amount, 0);
}

function getMaxPurchasedInventory() {
    const level = clamp(getRespectRankIndex() + 1, 1, RESPECT_RANKS.length);
    return PURCHASED_INVENTORY_BASE + (level - 1) * 50 + Math.floor(Math.max(0, state.cash) / 5000);
}

function getCityInventory(loc = state.location, drugId = null) {
    if (!state.cityInventory || !state.cityInventory[loc]) return drugId ? Infinity : {};
    if (drugId) return Number.isInteger(state.cityInventory[loc][drugId]) ? state.cityInventory[loc][drugId] : Infinity;
    return state.cityInventory[loc];
}

function generateCityStock() {
    const base = CITY_INVENTORY_MIN + Math.floor(gameRandom() * (CITY_INVENTORY_MAX - CITY_INVENTORY_MIN + 1));
    const level = clamp(getRespectRankIndex() + 1, 1, RESPECT_RANKS.length);
    const scale = 1 + (level - 1) * 0.15 + Math.max(0, state.cash - 10000) / 100000;
    return Math.max(CITY_INVENTORY_MIN, Math.round(base * scale));
}

function openPriceComparisonModal() {
    hideAllPopups();
    document.getElementById('price-compare-modal').classList.remove('hidden');
    highlightNav('market');
    updateUI();
}

function closePriceComparisonModal() {
    document.getElementById('price-compare-modal').classList.add('hidden');
    highlightNav('market');
}

function openStreetMarketModal() {
    hideAllPopups();
    document.getElementById('street-market-modal').classList.remove('hidden');
    highlightNav('market');
    updateUI();
    renderFirstDayTutorialHints();
}

function closeStreetMarketModal() {
    document.getElementById('street-market-modal').classList.add('hidden');
    highlightNav('market');
}

function openTradeModal(drugId, mode = 'BUY') {
    const drug = findDrug(drugId);
    if (!drug) return;

    state.activeTradeDrug = drug;
    state.tradeMode = mode === 'SELL' ? 'SELL' : 'BUY';
    state.tradeQty = 0;

    if (state.tradeMode === 'BUY' && getBuyPrice(state.prices[drug.id] ?? 0, drug.id, state.location) === null) {
        const faction = getFactionForLocation(state.location);
        showGameMessage(`${faction ? faction.name : 'The local faction'} is hostile and will not sell to you.`, 'danger');
        return;
    }

    const modal = document.getElementById('trade-modal');
    modal.classList.remove('hidden');
    modal.scrollTop = 0;

    document.getElementById('modal-drug-icon').innerHTML = getDrugIconMarkup(drug, 'w-8 h-8');
    updateTradeModalUI();
}

function closeTradeModal() {
    document.getElementById('trade-modal').classList.add('hidden');
    state.activeTradeDrug = null;
    state.tradeQty = 0;
    state.maxTrade = 0;
}

function setTradeMode(mode) {
    state.tradeMode = mode === 'SELL' ? 'SELL' : 'BUY';
    state.tradeQty = 0;
    updateTradeModalUI();
}

function updateTradeModalUI(preserveQtyInput = false) {
    const drug = state.activeTradeDrug;
    if (!drug) return;

    const basePrice = state.prices[drug.id] ?? 0;
    const isBuy = state.tradeMode === 'BUY';
    const buyPrice = getBuyPrice(basePrice, drug.id, state.location);
    const price = isBuy ? (buyPrice ?? 0) : getSellPrice(basePrice, state.location, getHighModifiers(), drug.id);
    const owned = state.inventory[drug.id] ?? 0;
    const freeSlots = Math.max(0, state.coatMax - getUsedSlots());
    const cityStock = isBuy ? getCityInventory(state.location, drug.id) : Infinity;
    const purchasedOwned = state.purchasedInventory?.[drug.id] ?? 0;
    const purchasedRoom = isBuy ? Math.max(0, getMaxPurchasedInventory() - purchasedOwned) : Infinity;

    const tabBuy = document.getElementById('tab-buy');
    const tabSell = document.getElementById('tab-sell');
    const actionBtn = document.getElementById('modal-action-btn');
    const tabInactive = "btn-3d btn-3d-slate py-2 text-xs font-extrabold rounded-lg text-slate-300";

    tabBuy.className = isBuy ? "btn-3d btn-3d-emerald py-2 text-xs font-black rounded-lg text-slate-950" : tabInactive;
    tabSell.className = isBuy ? tabInactive : "btn-3d btn-3d-rose py-2 text-xs font-black rounded-lg text-white";
    document.getElementById('modal-title').textContent = `${state.tradeMode} ${drug.name}`;
    const actionLabel = isBuy ? "CONFIRM PURCHASE" : "CONFIRM SALE";
    if (actionBtn.textContent !== actionLabel) actionBtn.textContent = actionLabel;
    actionBtn.className = `btn-3d w-full py-3.5 font-black rounded-2xl text-sm tracking-wider flex justify-center items-center gap-2 ${isBuy ? 'btn-3d-emerald text-slate-950' : 'btn-3d-rose text-white'}`;
    state.maxTrade = isBuy ? (price > 0 ? Math.min(Math.floor(state.cash / price), freeSlots, cityStock, purchasedRoom) : 0) : owned;

    state.tradeQty = normalizeQuantity(state.tradeQty, state.maxTrade);

    document.getElementById('modal-price').textContent = formatMoney(price);
    const startLine = document.getElementById('modal-start-line');
    if (startLine) {
        if (isFactionExclusiveDrug(drug.id)) {
            startLine.classList.add('hidden');
        } else {
            startLine.classList.remove('hidden');
            document.getElementById('modal-start-price').textContent = formatMoney(getStartingPrice(state.location, drug.id));
            document.getElementById('modal-swing-note').textContent = `• ±${Math.round(getPriceSwing() * 100)}% daily swing`;
        }
    }
    const newsLine = document.getElementById('modal-news-line');
    if (newsLine) {
        const news = getPriceNews(drug.id, state.location);
        if (!news) {
            newsLine.classList.add('hidden');
        } else {
            newsLine.className = `text-[10px] font-bold ${news.direction === 'high' ? 'text-rose-300' : 'text-emerald-300'}`;
            newsLine.dataset.priceNews = news.direction;
            newsLine.textContent = getPriceNewsLine(news);
        }
    }
    const dangerLine = document.getElementById('modal-danger-line');
    if (dangerLine) {
        const highMods = getHighModifiers();
        if (isHighPriceLockedAtLocation(state.location, highMods)) {
            dangerLine.classList.remove('hidden');
            dangerLine.className = 'text-[10px] text-slate-300';
            dangerLine.textContent = highMods.buyMult < 1
                ? 'Buy-price high active: local sales pay the city buy price.'
                : 'Sale-price high active here: local sales pay the city buy price.';
        } else if (getFactionStatusForLocation(state.location) === FACTION_STATUS.FRIENDLY) {
            dangerLine.classList.remove('hidden');
            dangerLine.className = 'text-[10px] text-slate-300';
            dangerLine.textContent = 'Friendly faction: local sales pay the local buy price.';
        } else if (!isDangerousLocation(state.location)) {
            dangerLine.classList.add('hidden');
        } else {
            dangerLine.classList.remove('hidden');
            dangerLine.className = `text-[10px] ${state.dangerSaleUsed ? 'text-slate-500' : 'text-emerald-300'}`;
            dangerLine.textContent = state.dangerSaleUsed
                ? 'Danger bonus used here today. Sales pay the normal city price.'
                : 'Danger bonus: +15% on your first sale here today.';
        }
    }
    document.getElementById('slider-max-label').textContent = `Max: ${state.maxTrade}`;
    updateTradeHighInfo(drug);

    const qtyInput = document.getElementById('trade-qty');
    qtyInput.max = String(state.maxTrade);
    if (!preserveQtyInput) {
        qtyInput.value = String(state.tradeQty);
    }

    const slider = document.getElementById('qty-slider');
    slider.max = String(state.maxTrade);
    slider.value = String(state.tradeQty);
    slider.disabled = state.maxTrade <= 0;

    const totalCost = state.tradeQty * price;
    document.getElementById('modal-breakdown-unit').textContent = formatMoney(price);
    document.getElementById('modal-breakdown-total').textContent = formatMoney(totalCost);

    const mathLabel = document.getElementById('modal-math-label');
    const mathResult = document.getElementById('modal-math-result');

    mathLabel.textContent = isBuy ? "Cash Remaining:" : "New Cash Total:";
    mathResult.textContent = formatMoney(isBuy ? state.cash - totalCost : state.cash + totalCost);

    actionBtn.disabled = state.tradeQty <= 0 || (isBuy && buyPrice === null);
    renderFirstDayTutorialHints();
}

function getHighDayRangeText(days) {
    const start = state.day;
    const lastActive = start + days - 1;
    if (hasDayLimit() && lastActive > state.maxDays) {
        const active = start === state.maxDays ? `DAY ${start}` : `DAYS ${start}–${state.maxDays}`;
        return `ACTIVE ${active} • RUN ENDS FIRST`;
    }
    const active = start === lastActive ? `DAY ${start}` : `DAYS ${start}–${lastActive}`;
    return `ACTIVE ${active} • ENDS ON DAY ${lastActive + 1}`;
}

function getHighNumberRows(drug) {
    const effects = drug.high.effects;
    const now = getHighModifiers();
    const active = getActiveHigh();
    const nextDose = active && active.drug.id === drug.id ? Math.min(HIGH_MAX_DOSE, active.dose + 1) : 1;
    const high = { ...DEFAULT_HIGH_MODIFIERS, ...getToleranceEffects(drug, nextDose) };
    const changed = key => effects[key] !== undefined && effects[key] !== DEFAULT_HIGH_MODIFIERS[key];
    const percent = value => `${Math.round(value * 10000) / 100}%`;
    const signed = value => (value > 0 ? `+${value}` : String(value));
    const rows = [];

    if (changed('sellMult')) {
        rows.push(['Sale prices in other cities', `×${now.sellMult} → ×${high.sellMult}`]);
    }
    if (changed('buyMult')) {
        const basePrice = state.prices[drug.id] ?? 0;
        const before = getBuyPrice(basePrice, drug.id, state.location, now);
        const after = getBuyPrice(basePrice, drug.id, state.location, high);
        if (before !== null && after !== null) {
            rows.push(['Buy price here', `${formatMoney(before)} → ${formatMoney(after)}`]);
        }
    }
    if (changed('fineMult')) {
        rows.push(['Fines', `${percent(getFineMultiplier(now))} → ${percent(getFineMultiplier(high))}`]);
    }
    if (changed('fightBonus')) {
        rows.push(['Police fight odds', `${percent(getPoliceFightOdds(now))} → ${percent(getPoliceFightOdds(high))}`]);
    }
    if (changed('escapeBonus')) {
        rows.push([`Run odds (${state.location})`, `${percent(getPoliceEscapeChance(state.location, now))} → ${percent(getPoliceEscapeChance(state.location, high))}`]);
    }
    if (changed('raidDelta')) {
        rows.push([`Raid chance (${state.location})`, `${percent(getPoliceRaidChance(state.location, now))} → ${percent(getPoliceRaidChance(state.location, high))}`]);
    }
    if (changed('respectMult')) {
        rows.push(['Respect from sales', `×${now.respectMult} → ×${high.respectMult}`]);
    }
    if (changed('healthPerDay')) {
        rows.push(['Health each day', `${signed(now.healthPerDay)} → ${signed(high.healthPerDay)}`]);
    }
    return rows;
}

function updateTradeHighInfo(drug) {
    const title = document.getElementById('modal-high-title');
    const range = document.getElementById('modal-high-range');
    const comeDownEl = document.getElementById('modal-high-come-down');
    const addictionEl = document.getElementById('modal-high-addiction');
    const toleranceEl = document.getElementById('modal-high-tolerance');
    const bonus = document.getElementById('modal-high-bonus');
    const downside = document.getElementById('modal-high-downside');
    const numbersTitle = document.getElementById('modal-high-numbers-title');
    const numbers = document.getElementById('modal-high-numbers');
    if (!title || !bonus || !downside) return;
    if (numbers) numbers.replaceChildren();
    if (!drug.high) {
        title.textContent = 'NO HIGH';
        if (range) range.textContent = '';
        if (comeDownEl) { comeDownEl.classList.add('hidden'); comeDownEl.textContent = ''; }
        if (addictionEl) { addictionEl.classList.add('hidden'); addictionEl.textContent = ''; }
        if (toleranceEl) toleranceEl.classList.add('hidden');
        bonus.textContent = '';
        downside.textContent = '';
        if (numbersTitle) numbersTitle.classList.add('hidden');
        if (numbers) numbers.classList.add('hidden');
        return;
    }
    title.textContent = `HIGH — ${drug.high.days} ${drug.high.days === 1 ? 'DAY' : 'DAYS'} (USE IN TRAP HOUSE)`;
    if (range) range.textContent = getHighDayRangeText(drug.high.days);
    if (comeDownEl) {
        const comeDownDays = getComeDownDays(drug);
        comeDownEl.textContent = `COME-DOWN — ${comeDownDays} ${comeDownDays === 1 ? 'DAY' : 'DAYS'}`;
        comeDownEl.classList.remove('hidden');
    }
    if (addictionEl) {
        if (isHighlyAddictiveDrug(drug)) {
            addictionEl.textContent = `HIGHLY ADDICTIVE — ${ADDICTION_STREAK_DAYS} DAYS IN A ROW CAN CAUSE ADDICTION`;
            addictionEl.classList.remove('hidden');
        } else {
            addictionEl.textContent = '';
            addictionEl.classList.add('hidden');
        }
    }
    const active = getActiveHigh();
    if (toleranceEl) {
        if (active && active.drug.id === drug.id) {
            const nextDose = Math.min(HIGH_MAX_DOSE, active.dose + 1);
            toleranceEl.textContent = `TOLERANCE — REPEAT DOSE GIVES ${Math.round(getToleranceMultiplier(nextDose) * 100)}% EFFECT`;
            toleranceEl.classList.remove('hidden');
        } else {
            toleranceEl.classList.add('hidden');
            toleranceEl.textContent = '';
        }
    }
    bonus.textContent = `Bonus: ${drug.high.bonus}`;
    downside.textContent = `Downside: ${drug.high.downside}`;
    const rows = getHighNumberRows(drug);
    if (numbersTitle) numbersTitle.classList.toggle('hidden', rows.length === 0);
    if (numbers) {
        numbers.classList.toggle('hidden', rows.length === 0);
        rows.forEach(([label, value]) => {
            const row = document.createElement('p');
            row.className = 'flex justify-between gap-2';
            const labelEl = document.createElement('span');
            labelEl.className = 'text-slate-400';
            labelEl.textContent = label;
            const valueEl = document.createElement('span');
            valueEl.className = 'text-slate-100 font-bold';
            valueEl.textContent = value;
            row.append(labelEl, valueEl);
            numbers.appendChild(row);
        });
    }
}

function adjustQuantity(delta) {
    state.tradeQty = normalizeQuantity(state.tradeQty + delta, state.maxTrade);
    updateTradeModalUI();
}

function onSliderChange() {
    state.tradeQty = normalizeQuantity(document.getElementById('qty-slider').value, state.maxTrade);
    updateTradeModalUI();
}

function setQtyPercent(pct) {
    state.tradeQty = Math.floor(state.maxTrade * pct);
    updateTradeModalUI();
}

function onQtyInput() {
    const input = document.getElementById('trade-qty');
    state.tradeQty = normalizeQuantity(input.value, state.maxTrade);
    updateTradeModalUI(true);
}

function validateQtyInput() {
    const input = document.getElementById('trade-qty');
    state.tradeQty = normalizeQuantity(input.value, state.maxTrade);
    updateTradeModalUI();
}

function executeTrade() {
    const drug = state.activeTradeDrug;
    if (!drug) return;

    const qty = normalizeQuantity(state.tradeQty, state.maxTrade);
    state.tradeQty = qty;
    if (qty <= 0) {
        showGameMessage("Please select a valid quantity!", 'danger');
        return;
    }

    const basePrice = state.prices[drug.id] ?? 0;
    const buyPrice = getBuyPrice(basePrice, drug.id, state.location);
    if (state.tradeMode === 'BUY' && buyPrice === null) {
        const faction = getFactionForLocation(state.location);
        showGameMessage(`${faction ? faction.name : 'The local faction'} is hostile and will not sell to you.`, 'danger');
        return;
    }
    const isSale = state.tradeMode === 'SELL';
    const price = state.tradeMode === 'BUY' ? buyPrice : getSellPrice(basePrice, state.location, getHighModifiers(), drug.id);
    const total = qty * price;
    let tutorialCompletion = null;

    if (state.tradeMode === 'BUY') {
        if (total > state.cash) {
            showGameMessage("Not enough cash!", 'danger');
            return;
        }
        if (getUsedSlots() + qty > state.coatMax) {
            showGameMessage("Not enough trenchcoat space!", 'danger');
            return;
        }
        const availableStock = getCityInventory(state.location, drug.id);
        if (qty > availableStock) {
            showGameMessage(`Only ${availableStock} units available here.`, 'danger');
            return;
        }
        const purchasedOwned = state.purchasedInventory[drug.id] ?? 0;
        if (purchasedOwned + qty > getMaxPurchasedInventory()) {
            showGameMessage(`You can only hold ${getMaxPurchasedInventory()} purchased units of ${drug.name}.`, 'danger');
            return;
        }
        state.cash -= total;
        state.inventory[drug.id] += qty;
        state.purchasedInventory[drug.id] = purchasedOwned + qty;
        if (availableStock !== Infinity) {
            state.cityInventory[state.location][drug.id] = availableStock - qty;
        }
        state.costBasis[drug.id] = (state.costBasis[drug.id] ?? 0) + total;
        // A sale-price high must not let a player buy and resell in this city.
        if (getHighModifiers().sellMult > 1) {
            if (!Array.isArray(state.sellHighLockedCities)) state.sellHighLockedCities = [];
            if (!state.sellHighLockedCities.includes(state.location)) state.sellHighLockedCities.push(state.location);
        }
        if (state.guide) state.guide.bought += qty;
        if (state.tutorial && !state.tutorial.skipped && !state.tutorial.sold) state.tutorial.bought = true;
        if (isFactionExclusiveDrug(drug.id)) {
            adjustFactionReputation(state.location, FACTION_EXCLUSIVE_BUY_GAIN);
        }
    } else {
        const ownedBefore = state.inventory[drug.id] ?? 0;
        if (ownedBefore < qty) {
            showGameMessage("You don't have that many to sell!", 'danger');
            return;
        }
        const basisBefore = state.costBasis[drug.id] ?? 0;
        const costRemoved = ownedBefore > 0 ? Math.round((basisBefore * qty) / ownedBefore) : 0;
        state.cash += total;
        state.inventory[drug.id] -= qty;
        const purchasedOwned = state.purchasedInventory[drug.id] ?? 0;
        // Sell gifted units first. Purchased slots free only after owned units drop below the purchased count.
        state.purchasedInventory[drug.id] = Math.min(purchasedOwned, state.inventory[drug.id]);
        state.costBasis[drug.id] = Math.max(0, basisBefore - costRemoved);
        // The first sale in a dangerous city each day uses up the danger bonus.
        if (isDangerousLocation(state.location)) state.dangerSaleUsed = true;
        const profit = total - costRemoved;
        if (state.guide && profit > 0) state.guide.bestSaleProfit = Math.max(state.guide.bestSaleProfit, profit);
        if (state.tutorial && !state.tutorial.skipped && !state.tutorial.sold && state.tutorial.bought && state.tutorial.traveled) {
            state.tutorial.sold = true;
            state.tutorial.profit = Math.floor(profit);
            tutorialCompletion = profit;
        }
        if (profit > 0) addRespect(Math.floor((profit / RESPECT_PER_PROFIT) * getHighModifiers().respectMult));
        if (profit > 0) recordCareerSale(profit);
    }

    closeTradeModal();
    playGameSound(isSale ? 'sell' : 'buy');
    updateUI();
    if (tutorialCompletion !== null) {
        showGameMessage(
            tutorialCompletion > 0
                ? `First day tutorial complete! You bought, traveled, and sold for a ${formatMoney(tutorialCompletion)} profit.`
                : 'First day tutorial complete! You bought, traveled, and sold. Now try to sell for a profit.',
            tutorialCompletion > 0 ? 'success' : 'info'
        );
    }
    if (isSale && total >= BIG_SALE_THRESHOLD) triggerAvatarReaction('happy');
    saveGame();
    checkAddictionTimers();
}

// State postcard images. List only files that exist, because a missing file
// logs a 404 error in the browser console. A state with no entry here shows the
// cream "Greetings from" text card instead.
const STATE_POSTCARDS = {
    FL: './assets/media/florida-postcard.jpg',
    GA: './assets/media/georgia-postcard.jpg',
    AL: './assets/media/alabama-postcard.jpg',
    TX: './assets/media/texas-postcard.jpg',
    UT: './assets/media/utah-postcard.jpg'
};

// First view of a state postcard uses the full loader. Later views use a
// shorter loader and a Skip button. The reduced-motion option shows Done at once.
const POSTCARD_FIRST_FILL_MS = 2000;
const POSTCARD_FIRST_DONE_MS = 3000;
const POSTCARD_REPEAT_FILL_MS = 450;
const POSTCARD_REPEAT_DONE_MS = 700;

