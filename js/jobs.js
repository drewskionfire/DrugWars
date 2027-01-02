function getJobDestination(destination, currentLocation) {
    if (destination !== currentLocation) return destination;
    const index = LOCATION_NAMES.indexOf(destination);
    return LOCATION_NAMES[(index + 1) % LOCATION_NAMES.length];
}

function getJobDeadline(days) {
    let deadline = state.day + days - 1;
    if (hasDayLimit()) deadline = Math.min(deadline, state.maxDays);
    return Math.max(state.day, deadline);
}

function buildJob(index, { deadlineDay, progress = 0, destination = null, amount = null }) {
    const template = STREET_JOB_POOL[index];
    const job = {
        index,
        id: template.id,
        type: template.type,
        giver: template.giver,
        title: template.title,
        days: template.days,
        rewardCash: template.rewardCash,
        rewardRespect: template.rewardRespect,
        deadlineDay,
        progress
    };
    if (template.type === 'pay') {
        job.amount = amount;
        job.destination = null;
        job.drugId = null;
        job.quantity = 0;
    } else {
        job.amount = null;
        job.destination = destination;
        job.drugId = template.drugId;
        job.quantity = template.quantity;
        job.progress = 0;
    }
    return job;
}

function buildFactionFavorJob(faction, destination, deadlineDay = getJobDeadline(FACTION_FAVOR_POOL[faction.state].days)) {
    const favor = FACTION_FAVOR_POOL[faction.state];
    return {
        index: null,
        favor: true,
        factionState: faction.state,
        id: `favor-${faction.id}`,
        type: 'deliver',
        giver: faction.name,
        title: favor.title,
        days: favor.days,
        rewardCash: favor.rewardCash,
        rewardRespect: favor.rewardRespect,
        deadlineDay,
        progress: 0,
        amount: null,
        destination,
        drugId: favor.drugId,
        quantity: favor.quantity
    };
}

// The local friendly faction gets its favor first. Other friendly factions
// wait in a fixed order, so Daily runs stay the same for every player.
function getAvailableFactionFavor() {
    if (!state.favors) return null;
    const localFaction = getFactionForLocation(state.location);
    const ordered = localFaction
        ? [localFaction, ...FACTIONS.filter(faction => faction !== localFaction)]
        : FACTIONS;
    return ordered.find(faction => !state.favors[faction.state]
        && FACTION_FAVOR_POOL[faction.state]
        && getFactionStatusValue(getFactionReputation(faction)) === FACTION_STATUS.FRIENDLY) || null;
}

function ensureActiveJob() {
    if (state.job || isPlayerDead) return;
    if (state.day < JOB_START_DAY) return;
    if (hasDayLimit() && state.day > state.maxDays) return;
    const favorFaction = getAvailableFactionFavor();
    if (favorFaction) {
        const favor = FACTION_FAVOR_POOL[favorFaction.state];
        state.job = buildFactionFavorJob(favorFaction, getJobDestination(favor.destination, state.location));
        state.favors[favorFaction.state] = true;
        // A missed job notice takes priority over the new favor notice.
        if (!pendingJobMessage) {
            pendingJobMessage = {
                type: 'info',
                message: `${favorFaction.name} trusts you with a favor: ${favor.title}.`
            };
        }
        return;
    }
    for (let step = 0; step < STREET_JOB_POOL.length; step++) {
        const index = (state.jobIndex + step) % STREET_JOB_POOL.length;
        const template = STREET_JOB_POOL[index];
        if (template.type === 'pay' && state.debt < JOB_MIN_PAYMENT) continue;
        state.job = buildJob(index, {
            deadlineDay: getJobDeadline(template.days),
            amount: template.type === 'pay' ? Math.min(template.amount, Math.floor(state.debt)) : null,
            destination: template.type === 'deliver' ? getJobDestination(template.destination, state.location) : null
        });
        state.jobIndex = (index + 1) % STREET_JOB_POOL.length;
        return;
    }
}

function advanceJobDay() {
    if (isPlayerDead) return;
    if (hasDayLimit() && state.day > state.maxDays) return;
    if (state.job && state.day > state.job.deadlineDay) {
        const missed = state.job;
        state.job = null;
        pendingJobMessage = {
            type: 'danger',
            message: `${missed.favor ? 'Favor' : 'Job'} missed: ${missed.title}. ${missed.giver} found someone else.`
        };
    }
    ensureActiveJob();
}

function getJobDaysLeft(job) {
    return Math.max(0, job.deadlineDay - state.day + 1);
}

function getJobDescription(job) {
    if (job.type === 'pay') return `Moe wants ${formatMoney(job.amount)} paid toward your debt.`;
    const drug = findDrug(job.drugId);
    return `Deliver ${job.quantity} ${drug ? drug.name : 'units'} to ${job.destination}.`;
}

function settleJobCompletion() {
    const job = state.job;
    if (!job) return null;
    state.job = null;
    state.cash += job.rewardCash;
    addRespect(job.rewardRespect);
    unlockCareerBadge('job_runner');
    const message = `${job.favor ? 'Favor' : 'Job'} complete: ${job.title}! +${formatMoney(job.rewardCash)} and +${job.rewardRespect} respect.`;
    pendingJobMessage = { type: 'success', message };
    return message;
}

function deliverJob() {
    const job = state.job;
    if (!job || job.type !== 'deliver' || isPlayerDead) return;
    if (state.day > job.deadlineDay) {
        showGameMessage('This job has expired.', 'danger');
        return;
    }
    if (state.location !== job.destination) {
        showGameMessage(`Take the goods to ${job.destination} first.`, 'danger');
        return;
    }
    const owned = state.inventory[job.drugId] ?? 0;
    const drug = findDrug(job.drugId);
    if (owned < job.quantity) {
        showGameMessage(`You need ${job.quantity} ${drug ? drug.name : 'units'} to finish this job.`, 'danger');
        return;
    }
    const basisBefore = state.costBasis[job.drugId] ?? 0;
    const costRemoved = owned > 0 ? Math.round((basisBefore * job.quantity) / owned) : 0;
    state.inventory[job.drugId] = owned - job.quantity;
    state.costBasis[job.drugId] = Math.max(0, basisBefore - costRemoved);
    settleJobCompletion();
    playGameSound('sell');
    triggerAvatarReaction('happy');
    updateUI();
    saveGame();
}

function renderStreetJob() {
    const wrap = document.getElementById('street-job');
    if (!wrap) return;
    const job = state.job;
    const visible = Boolean(job) && !isPlayerDead && state.day >= JOB_START_DAY;
    wrap.classList.toggle('hidden', !visible);
    if (!visible) return;
    wrap.classList.toggle('border-amber-700/50', Boolean(job.favor));
    wrap.classList.toggle('border-cyan-700/50', !job.favor);

    const daysLeft = getJobDaysLeft(job);
    const expired = daysLeft <= 0;
    const drug = job.type === 'deliver' ? findDrug(job.drugId) : null;
    const owned = drug ? (state.inventory[drug.id] ?? 0) : 0;
    const progressValue = job.type === 'pay' ? clamp(job.progress, 0, job.amount) : Math.min(owned, job.quantity);
    const progressMax = job.type === 'pay' ? job.amount : job.quantity;
    const progressPercent = progressMax > 0 ? clamp((progressValue / progressMax) * 100, 0, 100) : 0;

    const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
    };
    setText('job-kind-label', job.favor ? 'FACTION FAVOR' : 'STREET JOB');
    setText('job-giver-name', job.giver);
    setText('job-title', job.title);
    setText('job-desc', getJobDescription(job));
    setText('job-deadline', `DUE DAY ${job.deadlineDay}`);
    setText('job-progress-text', job.type === 'pay'
        ? `${formatMoney(progressValue)} / ${formatMoney(job.amount)}`
        : `Owned ${owned} / ${job.quantity} ${drug ? drug.name : 'units'}`);
    setText('job-reward', `REWARD ${formatMoney(job.rewardCash)} + ${job.rewardRespect} RESP`);
    const barEl = document.getElementById('job-progress-bar');
    if (barEl) barEl.style.width = `${progressPercent}%`;
    const daysEl = document.getElementById('job-days-left');
    if (daysEl) {
        daysEl.textContent = expired ? 'EXPIRED' : daysLeft === 1 ? 'LAST DAY' : `${daysLeft} DAYS LEFT`;
        daysEl.className = `shrink-0 text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded border ${
            expired
                ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                : daysLeft <= 1
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
        }`;
    }

    const actionBtn = document.getElementById('job-action-btn');
    if (!actionBtn) return;
    const baseClass = 'btn-3d w-full mt-2 py-2 rounded-lg text-[10px] font-black tracking-wider uppercase';
    actionBtn.disabled = false;
    actionBtn.onclick = null;
    if (expired) {
        actionBtn.textContent = 'EXPIRED';
        actionBtn.className = `${baseClass} btn-3d-slate text-slate-400`;
        actionBtn.disabled = true;
        actionBtn.dataset.jobAction = 'expired';
    } else if (job.type === 'pay') {
        if (state.debt <= 0) {
            actionBtn.textContent = 'DEBT PAID';
            actionBtn.className = `${baseClass} btn-3d-slate text-slate-400`;
            actionBtn.disabled = true;
            actionBtn.dataset.jobAction = 'blocked';
        } else {
            actionBtn.textContent = 'PAY MOE';
            actionBtn.className = `${baseClass} btn-3d-cyan text-slate-950`;
            actionBtn.onclick = openLoanSharkModal;
            actionBtn.dataset.jobAction = 'pay';
        }
    } else if (state.location !== job.destination) {
        actionBtn.textContent = `TRAVEL TO ${job.destination}`;
        actionBtn.className = `${baseClass} btn-3d-cyan text-slate-950`;
        actionBtn.onclick = openTravelModal;
        actionBtn.dataset.jobAction = 'travel';
    } else if (owned < job.quantity) {
        actionBtn.textContent = `NEED ${job.quantity} ${drug ? drug.name : 'UNITS'}`;
        actionBtn.className = `${baseClass} btn-3d-slate text-slate-400`;
        actionBtn.disabled = true;
        actionBtn.dataset.jobAction = 'blocked';
    } else {
        actionBtn.textContent = `DELIVER FOR ${formatMoney(job.rewardCash)}`;
        actionBtn.className = `${baseClass} btn-3d-emerald text-slate-950`;
        actionBtn.onclick = deliverJob;
        actionBtn.dataset.jobAction = 'deliver';
    }
}

// The price notebook keeps the last buy price the player saw in each visited
// city, with the day it was seen. Sell prices store the city's base sell price
// (danger bonus only), so current faction and high bonuses apply at read time.
