function hideAllPopups() {
    dismissEndOfDayReport();
    MODAL_IDS.forEach(id => {
        document.getElementById(id)?.classList.add('hidden');
    });
    hideModalFirstUseHints();
    clearStreetEncounter();
    resetSantaEventOverlays();
    syncAddictionPauseState();
}

function highlightNav(tab) {
    document.querySelectorAll('#bottom-nav button').forEach(btn => {
        const active = btn.id === `nav-${tab}`;
        btn.classList.toggle('text-accentCyan', active);
        btn.classList.toggle('text-slate-300', !active);
    });
}

const TAB_OPENERS = {
    market: openStreetMarketModal,
    travel: openTravelModal,
    shark: openLoanSharkModal,
    bank: openBankModal,
    clinic: openClinicModal,
    guns: openGunShopModal
};

function setActiveTab(tab) {
    TAB_OPENERS[tab]?.();
}

function triggerFactionAttack() {
    const faction = getFactionForLocation(state.location);
    if (!faction) return;
    dismissEndOfDayReport();
    state.pendingArrival = { type: 'faction' };
    document.getElementById('faction-attack-title').textContent = `${faction.name} AMBUSH!`;
    document.getElementById('faction-attack-desc').textContent = `The ${faction.name} controls ${STATE_NAMES[faction.state] || faction.state} and wants you gone. Pay them off, run, or fight back. They hit twice as hard as the cops.`;
    document.getElementById('faction-attack-hp').textContent = `${state.health}/${state.maxHealth}`;
    document.getElementById('faction-attack-weapon').textContent = state.weapon;
    document.getElementById('faction-attack-cash').textContent = formatMoney(state.cash);
    const runBtn = document.getElementById('faction-run-btn');
    if (runBtn) runBtn.textContent = `TRY TO RUN (${Math.round(getFactionEscapeChance(state.location) * 100)}% Success)`;
    const fightBtn = document.getElementById('faction-fight-btn');
    if (fightBtn) fightBtn.textContent = `FIGHT BACK (${Math.round(getFactionFightOdds() * 100)}% Success, 2X TOUGHER)`;
    const payBtn = document.getElementById('faction-pay-btn');
    if (payBtn) {
        payBtn.textContent = `PAY FINE (${formatMoney(FACTION_AMBUSH_FINE)})`;
        payBtn.disabled = state.cash < FACTION_AMBUSH_FINE;
    }
    document.getElementById('faction-attack-modal').classList.remove('hidden');
    syncAddictionPauseState();
}

function finishFactionEncounter(tookDamage = false, wasShot = false) {
    document.getElementById('faction-attack-modal').classList.add('hidden');
    state.pendingArrival = null;
    if (state.health <= 0) {
        endGame(true, 'faction');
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

function factionAction(choice) {
    if (document.getElementById('faction-attack-modal').classList.contains('hidden')) return;
    const faction = getFactionForLocation(state.location);
    const factionName = faction ? faction.name : 'The local faction';

    if (choice === 'pay') {
        if (state.cash < FACTION_AMBUSH_FINE) {
            showGameMessage(`You need ${formatMoney(FACTION_AMBUSH_FINE)} to pay off the ${factionName}.`, 'danger');
            return;
        }
        state.cash -= FACTION_AMBUSH_FINE;
        recordCareerFine(FACTION_AMBUSH_FINE);
        playGameSound('pay');
        showGameMessage(`You paid the ${factionName} ${formatMoney(FACTION_AMBUSH_FINE)} to walk away.`, 'info');
        finishFactionEncounter();
        return;
    }
    if (choice === 'run') {
        if (gameRandom() < getFactionEscapeChance(state.location)) {
            playGameSound('escape');
            showGameMessage(`You slipped past the ${factionName} and escaped into the night!`, 'success');
        } else {
            const damage = (Math.floor(gameRandom() * 30) + 15) * FACTION_TOUGHNESS;
            state.health = Math.max(0, state.health - damage);
            const fine = Math.floor(state.cash * getPoliceRunFineRate(state.location) * getFineMultiplier());
            state.cash -= fine;
            recordCareerFine(fine);
            playGameSound('hurt');
            showGameMessage(`${factionName} caught you! They beat you for ${damage} damage and seized ${formatMoney(fine)} in cash!`, 'danger');
            finishFactionEncounter(true);
            return;
        }
        finishFactionEncounter();
    } else if (choice === 'fight') {
        if (gameRandom() < getFactionFightOdds()) {
            playGameSound('win');
            showGameMessage(`You held off the ${factionName} and escaped! They will remember this.`, 'success');
            addRespect(FACTION_FIGHT_RESPECT);
            if (state.runStats) state.runStats.factionWins += 1;
            unlockCareerBadge('faction_breaker');
        } else {
            const damage = (Math.floor(gameRandom() * 40) + 20) * FACTION_TOUGHNESS;
            state.health = Math.max(0, state.health - damage);
            const fine = Math.floor(state.cash * getPoliceFightFineRate(state.location) * getFineMultiplier());
            state.cash -= fine;
            recordCareerFine(fine);
            playGameSound('hurt');
            showGameMessage(`${factionName} overpowered you! Took ${damage} damage, lost ${formatMoney(fine)}, and lost half your stash!`, 'danger');
            loseHalfInventory();
            finishFactionEncounter(true, true);
            return;
        }
        finishFactionEncounter();
    }
}

function getFactionPriceTip(faction) {
    const drugId = FACTION_TIP_DRUGS[faction.state];
    const drug = drugId ? findDrug(drugId) : null;
    if (!drug) return '';
    let best = null;
    LOCATION_NAMES.forEach(loc => {
        if (!getAccountedDrugsForLocation(loc).some(item => item.id === drug.id)) return;
        const price = getSellPrice(getLiveBasePrice(drug.id, loc), loc, getHighModifiers(), drug.id);
        if (!best || price > best.price) best = { city: loc, price };
    });
    if (!best) return '';
    const subject = faction.state === 'FL' ? 'The cartel'
        : faction.state === 'GA' ? 'The ministry'
        : faction.state === 'AL' ? 'The front'
        : faction.state === 'UT' ? 'The clan'
        : 'The outlaws';
    return `Hot tip: ${subject} hears ${drug.name} pays best in ${best.city} today (${formatMoney(best.price)}).`;
}

function getFactionFavorText(faction, status) {
    if (status !== FACTION_STATUS.FRIENDLY) {
        return `Reach Friendly status (+${FACTION_FRIENDLY_THRESHOLD} rep) to earn a hot price tip and a one-time favor job.`;
    }
    const tip = getFactionPriceTip(faction);
    const favor = FACTION_FAVOR_POOL[faction.state];
    const job = state.job;
    let favorLine;
    if (job && job.favor && job.factionState === faction.state) {
        favorLine = `Favor job active: ${job.title} by day ${job.deadlineDay}.`;
    } else if (state.favors && state.favors[faction.state]) {
        favorLine = 'Favor job for this run has been given.';
    } else if (state.day < JOB_START_DAY) {
        favorLine = `Your favor job (${favor.title}) starts on day ${JOB_START_DAY}.`;
    } else {
        favorLine = `Your favor job (${favor.title}) starts when your current job ends.`;
    }
    return `${tip} ${favorLine}`;
}

function renderFactionState() {
    const faction = getFactionForLocation(state.location);
    if (!faction) return;
    const reputation = getFactionReputation(faction);
    const status = getFactionStatusValue(reputation);
    const stateName = STATE_NAMES[faction.state] || faction.state;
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

    const panelName = document.getElementById('faction-panel-name');
    const panelBadge = document.getElementById('faction-panel-status');
    if (panelName) panelName.textContent = faction.name;
    if (panelBadge) {
        panelBadge.textContent = status.toUpperCase();
        panelBadge.className = `text-[9px] font-extrabold px-2 py-0.5 rounded-full border ${statusColors[status]}`;
    }

    const headerFactionName = document.getElementById('header-faction-name');
    const headerFactionStatus = document.getElementById('header-faction-status-value');
    if (headerFactionName) headerFactionName.textContent = faction.name;
    if (headerFactionStatus) {
        const headerStatusColors = {
            [FACTION_STATUS.HOSTILE]: 'text-rose-300',
            [FACTION_STATUS.NEUTRAL]: 'text-amber-300',
            [FACTION_STATUS.FRIENDLY]: 'text-emerald-300'
        };
        headerFactionStatus.textContent = status.toUpperCase();
        headerFactionStatus.className = headerStatusColors[status] ?? 'text-slate-300';
    }

    const modalStatus = document.getElementById('faction-modal-status');
    if (modalStatus) {
        modalStatus.textContent = status;
        modalStatus.className = `text-xs font-extrabold px-2.5 py-1 rounded-full border ${statusColors[status]}`;
    }
    const title = document.getElementById('faction-modal-title');
    if (title) title.textContent = faction.name;
    const stateLabel = document.getElementById('faction-modal-state');
    if (stateLabel) stateLabel.textContent = `${stateName} STATE FACTION`;
    const description = document.getElementById('faction-description');
    if (description) description.textContent = faction.description || '';
    const headerImage = document.getElementById('faction-header-image');
    if (headerImage) {
        if (faction.headerImage) {
            if (headerImage.getAttribute('src') !== faction.headerImage) headerImage.src = faction.headerImage;
            headerImage.alt = faction.headerImageAlt || '';
            headerImage.classList.remove('hidden');
        } else {
            headerImage.classList.add('hidden');
        }
    }
    const repText = document.getElementById('faction-rep-text');
    if (repText) repText.textContent = formatFactionReputation(reputation);
    const repScale = document.getElementById('faction-rep-scale');
    if (repScale) {
        repScale.setAttribute('aria-label', `Faction reputation ${formatFactionReputation(reputation)} on a scale from ${FACTION_MIN_REPUTATION} Hostile to +${FACTION_MAX_REPUTATION} Friendly`);
    }
    const repMarker = document.getElementById('faction-rep-marker');
    if (repMarker) {
        repMarker.style.left = `${getFactionReputationScalePercent(reputation)}%`;
        repMarker.className = `absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-4 rounded-full border-2 border-slate-950 shadow ${markerColors[status]}`;
    }

    const defyBlockedByGoods = status === FACTION_STATUS.FRIENDLY && getTotalDrugUnits() > 0;
    const effects = document.getElementById('faction-effects');
    if (effects) {
        const statusRules = status === FACTION_STATUS.HOSTILE
            ? ['They ambush you on every arrival while you carry drugs.', `You can pay a ${formatMoney(FACTION_AMBUSH_FINE)} fine on arrival to pass safely.`, 'Faction fights are 2x tougher than police fights.', 'Their exclusive drug cannot be bought.']
            : status === FACTION_STATUS.FRIENDLY
                ? ['No arrival checks in this state: no police raids and no faction ambushes.', 'Regular goods cost 50% less to buy and sell here.', 'Sell goods in other states for full price.', 'Exclusive drug is 25% off.']
                : ['Only regular police and non-faction encounters.', 'Regular goods use normal prices unless a faction trait changes them.', 'Exclusive drug sells at regular high retail.'];
        if (defyBlockedByGoods) statusRules.push('Sell your goods before you defy a Friendly faction.');
        const rules = statusRules.map(text => ({ kind: 'status', text }));
        const traitRules = getFactionTraitRules(faction);
        traitRules.perks.forEach((text, index) => rules.push({ kind: 'perk', text: index === 0 ? `Perk: ${text}` : text }));
        traitRules.costs.forEach((text, index) => rules.push({ kind: 'cost', text: index === 0 ? `Cost: ${text}` : text }));
        effects.replaceChildren(...rules.map(rule => {
            const item = document.createElement('li');
            item.textContent = rule.text;
            item.dataset.factionRule = rule.kind;
            if (rule.kind === 'perk') item.className = 'text-emerald-300';
            else if (rule.kind === 'cost') item.className = 'text-rose-300';
            return item;
        }));
    }

    const exclusivePrice = getExclusiveDrugPrice(faction, state.location);
    const exclusiveName = document.getElementById('faction-exclusive-name');
    if (exclusiveName) {
        exclusiveName.innerHTML = `<span class="inline-flex items-center gap-1.5">${getDrugIconMarkup(faction.exclusiveDrug, 'w-5 h-5')}<span>${faction.exclusiveDrug.name}</span></span>`;
    }
    const exclusivePriceEl = document.getElementById('faction-exclusive-price');
    if (exclusivePriceEl) {
        if (exclusivePrice === null) {
            exclusivePriceEl.textContent = 'LOCKED — HOSTILE';
        } else if (status === FACTION_STATUS.FRIENDLY) {
            exclusivePriceEl.textContent = `${formatMoney(exclusivePrice)} (25% off ${formatMoney(faction.exclusiveDrug.price)})`;
        } else {
            exclusivePriceEl.textContent = `${formatMoney(exclusivePrice)} high retail`;
        }
    }
    const tributeBtn = document.getElementById('faction-tribute-btn');
    if (tributeBtn) {
        tributeBtn.textContent = `PAY TRIBUTE (${formatMoney(FACTION_TRIBUTE_COST)}) +${FACTION_TRIBUTE_GAIN} REP`;
        tributeBtn.disabled = state.cash < FACTION_TRIBUTE_COST || reputation >= FACTION_MAX_REPUTATION;
    }
    const favorTextEl = document.getElementById('faction-favor-text');
    if (favorTextEl) favorTextEl.textContent = getFactionFavorText(faction, status);
    const benefitTextEl = document.getElementById('faction-benefit-text');
    if (benefitTextEl) benefitTextEl.textContent = getFactionFriendlyBenefitText(faction, status);
    const defyBtn = document.getElementById('faction-defy-btn');
    if (defyBtn) {
        defyBtn.textContent = `DEFY FACTION -${FACTION_DEFY_PENALTY} REP`;
        defyBtn.disabled = reputation <= FACTION_MIN_REPUTATION || defyBlockedByGoods;
    }
}

function openFactionModal() {
    hideAllPopups();
    document.getElementById('faction-modal').classList.remove('hidden');
    showFirstUseHintOnce('factions');
    updateUI();
}

function closeFactionModal() {
    dismissFirstUseHint('factions');
    document.getElementById('faction-modal').classList.add('hidden');
    highlightNav('market');
}

