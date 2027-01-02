function openBankModal() {
    hideAllPopups();
    document.getElementById('bank-modal').classList.remove('hidden');
    document.getElementById('bank-cash-display').textContent = formatMoney(state.cash);
    document.getElementById('bank-bal-display').textContent = formatMoney(state.bank);
    highlightNav('bank');
    bankDepositAmount = state.cash;
    bankWithdrawAmount = state.bank;
    syncBankAmountInputs();
    renderBankState();
}

function closeBankModal() {
    document.getElementById('bank-modal').classList.add('hidden');
    highlightNav('market');
}

function syncBankAmountInputs() {
    const depositInput = document.getElementById('bank-deposit-amount');
    const withdrawInput = document.getElementById('bank-withdraw-amount');
    if (depositInput) depositInput.value = String(bankDepositAmount);
    if (withdrawInput) withdrawInput.value = String(bankWithdrawAmount);
}

function onBankAmountInput(type) {
    const isDeposit = type === 'deposit';
    const input = document.getElementById(isDeposit ? 'bank-deposit-amount' : 'bank-withdraw-amount');
    const amount = normalizeMoneyAmount(input.value, isDeposit ? state.cash : state.bank);
    if (isDeposit) bankDepositAmount = amount;
    else bankWithdrawAmount = amount;
    renderBankState();
}

function validateBankAmount(type) {
    const isDeposit = type === 'deposit';
    const input = document.getElementById(isDeposit ? 'bank-deposit-amount' : 'bank-withdraw-amount');
    const amount = normalizeMoneyAmount(input.value, isDeposit ? state.cash : state.bank);
    if (isDeposit) bankDepositAmount = amount;
    else bankWithdrawAmount = amount;
    input.value = String(amount);
    renderBankState();
}

function renderBankState() {
    const subtitle = document.getElementById('bank-subtitle');
    if (subtitle) {
        subtitle.textContent = state.mode === RUN_MODES.freeplay.id
            ? 'Secure your cash • No interest in Free Play'
            : 'Secure your cash • Earn 5% daily interest';
    }
    const depositBtn = document.getElementById('bank-deposit-btn');
    const withdrawBtn = document.getElementById('bank-withdraw-btn');
    const deposit = normalizeMoneyAmount(bankDepositAmount, state.cash);
    const withdraw = normalizeMoneyAmount(bankWithdrawAmount, state.bank);
    if (depositBtn) {
        depositBtn.disabled = deposit <= 0;
        depositBtn.textContent = deposit > 0 ? `DEPOSIT ${formatMoney(deposit)}` : 'DEPOSIT';
    }
    if (withdrawBtn) {
        withdrawBtn.disabled = withdraw <= 0;
        withdrawBtn.textContent = withdraw > 0 ? `WITHDRAW ${formatMoney(withdraw)}` : 'WITHDRAW';
    }
}

function bankTransaction(type) {
    const deposit = normalizeMoneyAmount(bankDepositAmount, state.cash);
    const withdraw = normalizeMoneyAmount(bankWithdrawAmount, state.bank);
    if (type === 'deposit') {
        if (deposit <= 0) return;
        state.cash -= deposit;
        state.bank += deposit;
    } else if (type === 'withdraw') {
        if (withdraw <= 0) return;
        state.bank -= withdraw;
        state.cash += withdraw;
    } else {
        return;
    }
    playGameSound('pay');
    updateUI();
    openBankModal();
    saveGame();
}

function openLoanSharkModal() {
    hideAllPopups();
    document.getElementById('shark-modal').classList.remove('hidden');
    showFirstUseHintOnce('loan-shark');
    document.getElementById('shark-debt-display').textContent = formatMoney(state.debt);
    document.getElementById('shark-cash-display').textContent = formatMoney(state.cash);
    highlightNav('shark');
    sharkPayAmount = Math.min(state.cash, state.debt);
    const input = document.getElementById('shark-amount');
    if (input) input.value = String(sharkPayAmount);
    renderSharkState();
}

function onSharkAmountInput() {
    const input = document.getElementById('shark-amount');
    sharkPayAmount = normalizeMoneyAmount(input.value, Math.min(state.cash, state.debt));
    renderSharkState();
}

function validateSharkAmount() {
    const input = document.getElementById('shark-amount');
    sharkPayAmount = normalizeMoneyAmount(input.value, Math.min(state.cash, state.debt));
    input.value = String(sharkPayAmount);
    renderSharkState();
}

function closeLoanSharkModal() {
    dismissFirstUseHint('loan-shark');
    document.getElementById('shark-modal').classList.add('hidden');
    highlightNav('market');
}

function getLoanLimitForAssets(assets) {
    let limit = BASE_LOAN_LIMIT;
    if (assets > LOAN_LIMIT_FIRST_THRESHOLD) limit *= LOAN_LIMIT_MULTIPLIER;
    if (assets >= LOAN_LIMIT_MILLION_THRESHOLD) {
        const steps = 1 + Math.floor((assets - LOAN_LIMIT_MILLION_THRESHOLD) / LOAN_LIMIT_STEP);
        limit *= Math.pow(LOAN_LIMIT_MULTIPLIER, steps);
    }
    return limit;
}

function updateLoanLimit() {
    const limit = getLoanLimitForAssets(state.cash + state.bank);
    if (limit > state.loanLimit) state.loanLimit = limit;
    return state.loanLimit;
}

function getLoanRoom() {
    return Math.max(0, updateLoanLimit() - state.debt);
}

function getBorrowAmount() {
    return Math.min(LOAN_AMOUNT, getLoanRoom());
}

function renderSharkState() {
    const payBtn = document.getElementById('pay-shark-btn');
    const payLabel = document.getElementById('pay-shark-label');
    if (!payBtn || !payLabel) return;

    const maxPayment = Math.max(0, Math.min(state.cash, state.debt));
    const payAmount = normalizeMoneyAmount(sharkPayAmount, maxPayment);
    const maxEl = document.getElementById('shark-pay-max');
    if (maxEl) maxEl.textContent = `You can pay up to ${formatMoney(maxPayment)}`;

    if (state.debt <= 0) {
        payLabel.textContent = 'NO DEBT';
        payBtn.disabled = true;
    } else if (state.cash <= 0) {
        payLabel.textContent = 'NO CASH';
        payBtn.disabled = true;
    } else if (payAmount <= 0) {
        payLabel.textContent = 'ENTER AMOUNT';
        payBtn.disabled = true;
    } else {
        payLabel.textContent = `PAY ${formatMoney(payAmount)}`;
        payBtn.disabled = false;
    }

    const limit = updateLoanLimit();
    const room = Math.max(0, limit - state.debt);
    const limitEl = document.getElementById('shark-limit-display');
    const availableEl = document.getElementById('shark-available-display');
    const borrowBtn = document.getElementById('borrow-shark-btn');
    const borrowLabel = document.getElementById('borrow-shark-label');
    if (limitEl) limitEl.textContent = formatMoney(limit);
    if (availableEl) availableEl.textContent = formatMoney(room);
    if (borrowBtn && borrowLabel) {
        if (room <= 0) {
            borrowLabel.textContent = 'LOAN MAXED';
            borrowBtn.disabled = true;
        } else {
            borrowLabel.textContent = `BORROW ${formatMoney(Math.min(LOAN_AMOUNT, room))}`;
            borrowBtn.disabled = false;
        }
    }
}

function payLoanShark() {
    if (state.debt <= 0) {
        showGameMessage("You have no debt!", 'info');
        return;
    }
    if (state.cash <= 0) {
        showGameMessage("You don't have any cash to pay the shark!", 'danger');
        return;
    }
    const payment = normalizeMoneyAmount(sharkPayAmount, Math.min(state.cash, state.debt));
    if (payment <= 0) {
        showGameMessage('Enter an amount to pay the shark!', 'danger');
        return;
    }
    state.cash -= payment;
    state.debt -= payment;
    if (state.guide) state.guide.debtPaid += payment;
    if (state.job && state.job.type === 'pay') {
        state.job.progress = Math.min(state.job.amount, state.job.progress + payment);
        if (state.job.progress >= state.job.amount) settleJobCompletion();
    }
    const clearedDebt = state.debt <= 0;
    playGameSound('pay');
    updateUI();
    openLoanSharkModal();
    if (clearedDebt) triggerAvatarReaction('happy');
    saveGame();
}

function borrowLoanShark() {
    const amount = getBorrowAmount();
    if (amount <= 0) return;
    state.cash += amount;
    state.debt += amount;
    playGameSound('pay');
    updateUI();
    openLoanSharkModal();
    saveGame();
}

function getCureCost(drugId) {
    return Math.round(CURE_BASE_COST[drugId] * (1 - CURE_LEVEL_DISCOUNT * getRespectRankIndex()));
}

function createCureFeeRow(drug, cost) {
    const row = document.createElement('div');
    row.className = 'flex justify-between gap-1';
    row.dataset.drugId = drug.id;
    const name = document.createElement('span');
    name.className = 'text-slate-400';
    name.textContent = drug.name;
    const fee = document.createElement('span');
    fee.className = 'font-bold text-rose-300';
    fee.textContent = formatMoney(cost);
    row.append(name, fee);
    return row;
}

function getClinicCureAvailability() {
    const active = getActiveHigh();
    const cost = active ? getCureCost(active.drug.id) : 0;
    if (!active) {
        return { canUse: false, active: null, cost, label: 'NO ACTIVE HIGH', note: 'No active high to cure.' };
    }
    if (state.cash < cost) {
        return {
            canUse: false,
            active,
            cost,
            label: 'NOT ENOUGH CASH',
            note: `You need ${formatMoney(cost)} in cash to cure your ${active.drug.name} high.`
        };
    }
    return {
        canUse: true,
        active,
        cost,
        label: `CURE HIGH — ${formatMoney(cost)}`,
        note: 'No day passes. The cure removes your active high at once.'
    };
}

function getClinicAvailability() {
    if (state.health >= state.maxHealth) {
        return { canUse: false, label: 'HEALTH IS FULL', note: 'Your health is already full. No checkup needed.' };
    }
    if (state.cash < CLINIC_COST) {
        return { canUse: false, label: 'NOT ENOUGH CASH', note: `You need ${formatMoney(CLINIC_COST)} in cash for a checkup.` };
    }
    return {
        canUse: true,
        label: `FULL CHECKUP — ${formatMoney(CLINIC_COST)} + 1 DAY`,
        note: isLastRunDay()
            ? 'Today is the last day. The checkup heals you, spends the last day, and ends the run.'
            : state.mode === RUN_MODES.freeplay.id
                ? 'One day passes: debt does not grow, bank pays no interest, and any high or come-down advances.'
                : 'One day passes: debt grows 10%, bank earns 5%, and any high or come-down advances.'
    };
}

function openClinicModal() {
    hideAllPopups();
    document.getElementById('clinic-modal').classList.remove('hidden');
    highlightNav('clinic');
    renderClinicState();
}

function closeClinicModal() {
    document.getElementById('clinic-modal').classList.add('hidden');
    highlightNav('market');
}

function renderClinicState() {
    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };
    setText('clinic-cost', formatMoney(CLINIC_COST));
    setText('clinic-hp-current', `${state.health}/${state.maxHealth}`);
    setText('clinic-hp-after', `${state.maxHealth}/${state.maxHealth}`);
    setText('clinic-cash-after', state.cash >= CLINIC_COST ? formatMoney(state.cash - CLINIC_COST) : '—');
    const debtAfterVisit = state.mode === RUN_MODES.freeplay.id ? state.debt : Math.floor(state.debt * (1 + DAILY_DEBT_RATE));
    setText('clinic-debt-after', formatMoney(debtAfterVisit));
    const availability = getClinicAvailability();
    setText('clinic-heal-label', availability.label);
    setText('clinic-note', availability.note);
    const healBtn = document.getElementById('clinic-heal-btn');
    if (healBtn) healBtn.disabled = !availability.canUse;

    const addiction = getAddictionInfo();
    setText('clinic-rehab-status', addiction ? `ADDICTED TO ${addiction.drug.name}` : 'NOT ADDICTED');

    const cure = getClinicCureAvailability();
    setText('clinic-cure-high', cure.active
        ? `${cure.active.drug.name} — ${cure.active.remaining} ${cure.active.remaining === 1 ? 'day' : 'days'} left`
        : 'None');
    setText('clinic-cure-level', `LEVEL ${getRespectRankIndex() + 1} • ${getRespectRank().name}`);
    setText('clinic-cure-cost', cure.active ? formatMoney(cure.cost) : '—');
    setText('clinic-cure-cash-after', cure.canUse ? formatMoney(state.cash - cure.cost) : '—');
    setText('clinic-cure-note', cure.note);
    setText('clinic-cure-label', cure.label);
    const cureBtn = document.getElementById('clinic-cure-btn');
    if (cureBtn) cureBtn.disabled = !cure.canUse;
    const feeList = document.getElementById('clinic-cure-fee-list');
    if (feeList) {
        feeList.replaceChildren(...getAllDrugs().map(drug => createCureFeeRow(drug, getCureCost(drug.id))));
    }
}

function useClinic() {
    if (!getClinicAvailability().canUse) return;
    state.cash -= CLINIC_COST;
    advanceDay(false);
    state.health = state.maxHealth;
    state.shotWound = false;
    closeClinicModal();
    clearAvatarReaction();
    updatePlayerAvatar();
    playGameSound('heal');
    if (isPastLastRunDay()) {
        endGame();
        return;
    }
    // Show the report after the checkup so health is the healed value.
    showEndOfDayReport();
    generatePrices();
    updateUI();
    saveGame();
}

function useClinicCure() {
    const availability = getClinicCureAvailability();
    if (!availability.canUse) return;
    const { active, cost } = availability;
    state.cash -= cost;
    state.high = null;
    state.comeDown = 0;
    state.shotWound = false;
    closeClinicModal();
    clearAvatarReaction();
    updatePlayerAvatar();
    playGameSound('heal');
    updateUI();
    showGameMessage(`Cured your ${active.drug.name} high for ${formatMoney(cost)}. No day passes.`, 'success');
    saveGame();
}

function getRehabOption(optionId) {
    return REHAB_OPTIONS.find(option => option.id === optionId) || null;
}

// Health after a number of passed days, including the daily health change
// from the high that is active now. The high stops changing health when its
// remaining days run out.
function getProjectedHealthAfterHighDays(days, health = state.health, maxHealth = state.maxHealth) {
    const active = getActiveHigh();
    if (!active || days <= 0) return health;
    const activeDays = Math.min(days, active.remaining);
    const healthPerDay = getToleranceEffects(active.drug, active.dose).healthPerDay || 0;
    if (healthPerDay < 0) return Math.max(1, health + healthPerDay * activeDays);
    if (healthPerDay > 0) return Math.min(maxHealth, health + healthPerDay * activeDays);
    return health;
}

function getRehabHealthAfter(option, health = getProjectedHealthAfterHighDays(option.days), maxHealth = state.maxHealth) {
    if (health >= maxHealth) return maxHealth;
    const target = Math.ceil(maxHealth * option.healthFraction);
    return Math.min(maxHealth, Math.max(health, target));
}

function getRehabAvailability(option) {
    const info = getAddictionInfo();
    if (!info) {
        return { canUse: false, label: 'NOT ADDICTED' };
    }
    if (state.cash < option.cost) {
        return { canUse: false, label: 'NOT ENOUGH CASH' };
    }
    return { canUse: true, label: `CURE ADDICTION — ${formatMoney(option.cost)}` };
}

function getRehabNote() {
    if (!getAddictionInfo()) return 'You are not addicted. No rehab needed.';
    return 'Tap a program button to see its cost, days, and health after. Confirm to cure your addiction. Each program charges cash, passes its days, and returns you to the main screen. Health never drops from a rehab program.';
}

function getRehabEndsRun(option) {
    return hasDayLimit() && state.day + option.days > state.maxDays;
}

function getRehabMissesJobDeadline(option) {
    return Boolean(state.job && option && state.job.deadlineDay < state.day + option.days);
}

function getRehabDaysText(option) {
    const daysText = `${option.days} ${option.days === 1 ? 'day' : 'days'}`;
    return getRehabEndsRun(option) ? `${daysText} • ends the run` : daysText;
}

function createRehabOptionButton(option) {
    const availability = getRehabAvailability(option);
    const badge = option.badge ? getCareerBadge(option.badge) : null;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.rehabOption = option.id;
    btn.className = 'rehab-option btn-3d';
    btn.disabled = !availability.canUse;
    btn.addEventListener('click', () => requestRehabOption(option.id));

    const icon = document.createElement('img');
    icon.className = 'rehab-icon';
    icon.src = option.icon;
    icon.width = 64;
    icon.height = 64;
    icon.alt = '';
    icon.setAttribute('aria-hidden', 'true');
    icon.draggable = false;
    icon.dataset.rehabIcon = option.id;

    const body = document.createElement('span');
    body.className = 'flex-1 min-w-0 flex flex-col gap-2';

    const head = document.createElement('span');
    head.className = 'flex items-start justify-between gap-2';
    const titleWrap = document.createElement('span');
    titleWrap.className = 'min-w-0';
    const name = document.createElement('span');
    name.className = 'block font-extrabold text-slate-100 text-xs tracking-wide';
    name.textContent = option.name;
    const tag = document.createElement('span');
    tag.className = 'block text-[9px] font-black uppercase tracking-wide text-amber-300';
    tag.textContent = option.tag;
    titleWrap.append(name, tag);
    const price = document.createElement('span');
    price.className = 'font-bold text-rose-300 text-sm shrink-0';
    price.textContent = formatMoney(option.cost);
    head.append(titleWrap, price);

    const desc = document.createElement('span');
    desc.className = 'block text-[10px] text-slate-300 leading-snug';
    desc.dataset.rehabDesc = option.id;
    desc.textContent = option.desc;

    const rows = document.createElement('span');
    rows.className = 'block space-y-1.5 border-t border-slate-700/70 pt-2';
    const addRow = (label, value, dataAttr) => {
        const row = document.createElement('span');
        row.className = 'flex justify-between items-center gap-2';
        const key = document.createElement('span');
        key.className = 'text-slate-400';
        key.textContent = label;
        const val = document.createElement('span');
        val.className = 'font-bold text-slate-200 text-right';
        val.textContent = value;
        val.dataset.rehabField = dataAttr;
        row.append(key, val);
        rows.appendChild(row);
    };
    addRow('Time:', getRehabDaysText(option), 'days');
    addRow('Health after:', `${getRehabHealthAfter(option)}/${state.maxHealth}`, 'hp-after');
    addRow('Cash after:', availability.canUse ? formatMoney(state.cash - option.cost) : '—', 'cash-after');
    body.append(head, desc, rows);

    if (badge) {
        const badgeNote = document.createElement('span');
        badgeNote.className = 'block text-[9px] font-bold text-amber-300 leading-snug';
        badgeNote.textContent = `Awards the one-time badge: ${badge.name}.`;
        body.appendChild(badgeNote);
    }

    const cta = document.createElement('span');
    cta.className = 'rehab-option-cta text-[10px] font-black tracking-wider uppercase';
    cta.dataset.rehabStatus = option.id;
    cta.textContent = availability.label;
    body.appendChild(cta);

    btn.append(icon, body);
    return btn;
}

function renderRehabState() {
    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };
    const info = getAddictionInfo();
    setText('rehab-addiction', info ? info.drug.name : 'None');
    setText('rehab-health', `${state.health}/${state.maxHealth}`);
    setText('rehab-cash', formatMoney(state.cash));
    const list = document.getElementById('rehab-options');
    const confirmBox = document.getElementById('rehab-confirm');
    const note = document.getElementById('rehab-note');
    const pendingOption = pendingRehabOptionId ? getRehabOption(pendingRehabOptionId) : null;
    const showConfirm = Boolean(info && pendingOption && getRehabAvailability(pendingOption).canUse);
    if (!showConfirm) {
        pendingRehabOptionId = null;
        setText('rehab-note', getRehabNote());
        if (note) note.classList.remove('hidden');
        if (confirmBox) confirmBox.classList.add('hidden');
        if (list) {
            list.replaceChildren(...REHAB_OPTIONS.map(createRehabOptionButton));
            list.classList.remove('hidden');
        }
        return;
    }
    if (list) list.classList.add('hidden');
    if (note) note.classList.add('hidden');
    if (confirmBox) confirmBox.classList.remove('hidden');
    setText('rehab-confirm-title', pendingOption.name);
    setText('rehab-confirm-motto', pendingOption.desc);
    setText('rehab-confirm-cost', formatMoney(pendingOption.cost));
    setText('rehab-confirm-days', getRehabDaysText(pendingOption));
    setText('rehab-confirm-hp', `${getRehabHealthAfter(pendingOption)}/${state.maxHealth}`);
    setText('rehab-confirm-yes', `CONFIRM — ${formatMoney(pendingOption.cost)}`);
    const warning = document.getElementById('rehab-confirm-warning');
    if (warning) {
        const endsRun = getRehabEndsRun(pendingOption);
        const missesJob = getRehabMissesJobDeadline(pendingOption);
        const warnings = [];
        if (endsRun) warnings.push(`Warning: this program passes day ${state.maxDays} and ends the run.`);
        if (missesJob) {
            const kind = state.job && state.job.favor ? 'favor' : 'job';
            warnings.push(`Warning: this program will miss your ${kind} deadline.`);
        }
        warning.textContent = warnings.join(' ');
        warning.classList.toggle('hidden', warnings.length === 0);
    }
    document.getElementById('rehab-confirm-cancel')?.focus();
}

function openRehabModal() {
    pendingRehabOptionId = null;
    hideAllPopups();
    document.getElementById('rehab-modal').classList.remove('hidden');
    syncAddictionPauseState();
    highlightNav('clinic');
    renderRehabState();
}

function closeRehabModal() {
    pendingRehabOptionId = null;
    document.getElementById('rehab-modal').classList.add('hidden');
    highlightNav('market');
    checkAddictionTimers();
}

function requestRehabOption(optionId) {
    const option = getRehabOption(optionId);
    if (!option || !getRehabAvailability(option).canUse) return;
    pendingRehabOptionId = option.id;
    renderRehabState();
}

function cancelRehabOption() {
    const optionId = pendingRehabOptionId;
    pendingRehabOptionId = null;
    renderRehabState();
    if (optionId) {
        document.querySelector(`#rehab-options [data-rehab-option="${optionId}"]`)?.focus();
    }
}

function confirmRehabOption() {
    const option = getRehabOption(pendingRehabOptionId);
    if (!option || !getRehabAvailability(option).canUse) {
        pendingRehabOptionId = null;
        renderRehabState();
        return;
    }
    pendingRehabOptionId = null;
    chooseRehabOption(option.id);
}

function chooseRehabOption(optionId) {
    const option = getRehabOption(optionId);
    if (!option || !getRehabAvailability(option).canUse) return;
    const info = getAddictionInfo();
    if (!info) return;
    const healthAfter = getRehabHealthAfter(option);
    state.cash -= option.cost;
    let missedJobMessage = null;
    for (let i = 0; i < option.days; i += 1) {
        advanceDay(false);
        if (pendingJobMessage && pendingJobMessage.type === 'danger' && /missed/i.test(pendingJobMessage.message)) {
            missedJobMessage = pendingJobMessage.message;
        }
    }
    state.health = healthAfter;
    state.shotWound = false;
    const cured = cureAddiction();
    if (!cured) return;
    const badgeAwarded = option.badge ? unlockCareerBadge(option.badge) : false;
    const badge = option.badge ? getCareerBadge(option.badge) : null;
    hideAllPopups();
    highlightNav('market');
    clearAvatarReaction();
    updatePlayerAvatar();
    playGameSound('heal');
    if (isPastLastRunDay()) {
        endGame();
        return;
    }
    generatePrices();
    updateUI();
    saveGame();
    const badgeLine = badgeAwarded && badge ? ` Badge earned: ${badge.name}.` : '';
    const daysText = `${option.days} ${option.days === 1 ? 'day' : 'days'}`;
    if (missedJobMessage) {
        showGameMessage(missedJobMessage, 'danger');
    } else {
        showGameMessage(`Completed ${option.name}. ${daysText} passed. Your ${info.drug.name} addiction is cured.${badgeLine}`, 'success');
    }
}

function openGunShopModal() {
    hideAllPopups();
    document.getElementById('gun-modal').classList.remove('hidden');
    showFirstUseHintOnce('gun-shop');
    highlightNav('guns');
    renderWeaponShopState();
}

function closeGunShopModal() {
    dismissFirstUseHint('gun-shop');
    document.getElementById('gun-modal').classList.add('hidden');
    highlightNav('market');
}

function weaponRank(name) {
    const index = WEAPONS.findIndex(weapon => weapon.name === name);
    return index === -1 ? 0 : index + 1;
}

function getWeaponCost(weapon) {
    return hasRespectPerk(4) ? Math.floor(weapon.cost * (1 - RESPECT_PERKS.WEAPON_DISCOUNT)) : weapon.cost;
}

function renderOddsLine(oddsEl, beforeOdds, afterOdds) {
    if (!oddsEl) return;
    const values = document.createElement('span');
    values.className = 'whitespace-nowrap';
    values.textContent = `${formatOddsPercent(beforeOdds)} → ${formatOddsPercent(afterOdds)}`;
    oddsEl.textContent = 'Fight odds: ';
    oddsEl.append(values);
}

function renderWeaponShopState() {
    const currentRank = weaponRank(state.weapon);
    const beforeOdds = getPoliceFightOdds();

    WEAPONS.forEach(weapon => {
        const button = document.getElementById(weapon.buttonId);
        if (!button) return;
        const rank = weaponRank(weapon.name);
        const priceEl = document.getElementById(weapon.priceId);
        if (priceEl) priceEl.textContent = formatMoney(getWeaponCost(weapon));
        const damageEl = document.getElementById(weapon.damageId);
        if (damageEl) damageEl.textContent = `Damage: ${weapon.damage}`;

        if (rank === currentRank) {
            button.textContent = 'OWNED';
            button.disabled = true;
        } else if (rank < currentRank) {
            button.textContent = 'LOWER TIER';
            button.disabled = true;
        } else {
            const cost = getWeaponCost(weapon);
            const canAfford = state.cash >= cost;
            button.textContent = canAfford ? 'BUY' : formatShortfallLabel(cost);
            button.disabled = !canAfford;
        }
    });

    renderOddsLine(document.getElementById('armor-odds'), beforeOdds, getPoliceFightOddsWithLoadout({ hasArmor: true }));
    renderOddsLine(document.getElementById('coat-odds'), beforeOdds, getPoliceFightOddsWithLoadout({ coatMax: MAX_COAT_CAPACITY }));

    const armorBtn = document.getElementById('armor-btn');
    if (armorBtn) {
        const canAffordArmor = state.cash >= ARMOR_COST;
        armorBtn.textContent = state.hasArmor ? 'OWNED' : (canAffordArmor ? 'BUY' : formatShortfallLabel(ARMOR_COST));
        armorBtn.disabled = state.hasArmor || !canAffordArmor;
    }

    const coatBtn = document.getElementById('coat-btn');
    if (coatBtn) {
        const coatMaxed = state.coatMax >= MAX_COAT_CAPACITY;
        const canAffordCoat = state.cash >= COAT_UPGRADE_COST;
        coatBtn.textContent = coatMaxed ? 'MAXED' : (canAffordCoat ? 'BUY' : formatShortfallLabel(COAT_UPGRADE_COST));
        coatBtn.disabled = coatMaxed || !canAffordCoat;
    }

    const scentBtn = document.getElementById('scent-spray-btn');
    if (scentBtn) {
        const canAffordScent = state.cash >= SCENT_SPRAY_COST;
        scentBtn.textContent = canAffordScent ? 'BUY 1' : formatShortfallLabel(SCENT_SPRAY_COST);
        scentBtn.disabled = !canAffordScent;
    }
}

function buyWeapon(name) {
    const weapon = WEAPONS.find(item => item.name === name);
    if (!weapon) return;

    if (weaponRank(state.weapon) >= weaponRank(name)) {
        showGameMessage("You already own that weapon or a better one.", 'info');
        return;
    }
    const cost = getWeaponCost(weapon);
    if (state.cash < cost) {
        showGameMessage("Not enough cash!", 'danger');
        return;
    }

    state.cash -= cost;
    state.weapon = weapon.name;
    playGameSound('buy');
    showGameMessage(`Purchased ${weapon.label}! Damage: ${weapon.damage}.`, 'success');
    renderWeaponShopState();
    updateUI();
    saveGame();
}

function buyArmor() {
    if (state.hasArmor) {
        showGameMessage("You already own Kevlar Body Armor.", 'info');
        return;
    }
    if (state.cash < ARMOR_COST) {
        showGameMessage("Not enough cash!", 'danger');
        return;
    }
    const armorHealthBonus = getArmorHealthBonus();
    state.cash -= ARMOR_COST;
    state.hasArmor = true;
    state.maxHealth += armorHealthBonus;
    state.health = Math.min(state.maxHealth, state.health + armorHealthBonus);
    playGameSound('buy');
    showGameMessage(`Body Armor equipped! Max health is now ${state.maxHealth}.`, 'success');
    renderWeaponShopState();
    updateUI();
    saveGame();
}

function buyCoatUpgrade() {
    if (state.coatMax >= MAX_COAT_CAPACITY) {
        showGameMessage("Your trenchcoat is already fully reinforced.", 'info');
        return;
    }
    if (state.cash < COAT_UPGRADE_COST) {
        showGameMessage("Not enough cash!", 'danger');
        return;
    }
    state.cash -= COAT_UPGRADE_COST;
    state.coatMax = Math.min(MAX_COAT_CAPACITY, state.coatMax + COAT_UPGRADE_AMOUNT);
    playGameSound('buy');
    showGameMessage(`Trenchcoat reinforced! Carry capacity expanded to ${state.coatMax} slots.`, 'success');
    renderWeaponShopState();
    updateUI();
    saveGame();
}

function buyScentSpray(units = 1) {
    const amount = Math.max(1, Math.floor(units));
    const cost = SCENT_SPRAY_COST * amount;
    if (state.cash < cost) {
        showGameMessage('Not enough cash!', 'danger');
        return;
    }
    state.cash -= cost;
    state.scentSpray += amount;
    playGameSound('buy');
    showGameMessage(`Purchased ${amount} unit(s) of scent spray.`, 'success');
    renderWeaponShopState();
    updateUI();
    saveGame();
}

