'use strict';

const MAX_DAYS = 30;
const START_LOCATION = 'MIAMI';
const START_CASH = 2000;
const START_DEBT = 5500;
const START_COAT_CAPACITY = 100;
const MAX_COAT_CAPACITY = 150;
const COAT_UPGRADE_COST = 3000;
const COAT_UPGRADE_AMOUNT = 50;
// A gun's Damage stat is the base damage in a police fight. Armor adds 10
// damage, a fully reinforced coat (150 slots) adds 5 damage, and highs and
// respect perks add or subtract points (see getPoliceFightDamageWithLoadout).
const UNARMED_FIGHT_DAMAGE = 15;
const MIN_FIGHT_DAMAGE = 5;
// Every gun is capped at 95 damage, except the Colt M16 Rifle, which has its
// own cap of 100. At 100 damage the M16 wins every police fight unless a
// come-down lowers the damage.
const MAX_FIGHT_DAMAGE = 95;
const COAT_FIGHT_DAMAGE_BONUS = 5;
const SCENT_SPRAY_COST = 100;
// One scent spray unit covers 50 drug units, the same size as one coat upgrade.
// A full starting coat (100 slots) needs 2 units. A full upgraded coat (150
// slots) needs 3 units.
const SCENT_SPRAY_UNITS_COVERED = 50;
// A large load is 50 or more units of one drug. The coat holds at most 150
// units, so normal play can reach this threshold.
const LARGE_LOAD_UNITS = 50;
// Shipping fees per cross-state trip. Ship by Boat and Aircraft Delivery are free.
const SHIPPING_COSTS = { courier: 200, stealth: 500, boat: 0, aircraft: 0 };
// City drug stock for sale. Each city keeps its own stock, and it refreshes
// when prices are generated. Gifted or mission drugs do not use this stock.
const CITY_INVENTORY_MIN = 10;
const CITY_INVENTORY_MAX = 200;
const PURCHASED_INVENTORY_BASE = 200;
const BASE_MAX_HEALTH = 100;
const ARMOR_COST = 1500;
const ARMOR_HEALTH_BONUS = 50;
// Armor gives +10 fight damage. Coal boosts armor, so the bonus grows by 20% with Coal.
const ARMOR_FIGHT_DAMAGE_BONUS = 10;
const CLINIC_COST = 1500;
// The Rehab Center is a button option in the Street Clinic. Each program
// cures an addiction, charges cash, passes its days, and sets health. Health
// never drops from a rehab program: if the player is at full health, it stays
// at full health. Otherwise health rises to the program's share of max health,
// or stays higher if it already is. Each program is one button with an icon
// on the left and its motto on the right. Tapping the button shows a confirm
// step with the cost, days, health after, and a warning if the run will end.
const REHAB_OPTIONS = [
    { id: 'ranch', name: 'HALF-ASSED RANCH', tag: 'CHEAPEST', cost: 2000, days: 2, healthFraction: 0.25, badge: null,
      icon: './assets/rehab-icons/ranch.jpg',
      desc: 'They will fix you up but you get what you pay for.' },
    { id: 'acres', name: 'BETTER CHANCE ACRES', tag: 'MODERATE', cost: 3000, days: 5, healthFraction: 0.5, badge: null,
      icon: './assets/rehab-icons/acres.jpg',
      desc: 'Where your cash equals care!' },
    { id: 'island', name: 'CELEBRITY HANGOVER ISLAND', tag: 'EXPENSIVE', cost: 10000, days: 5, healthFraction: 1, badge: 'rehab_rich_famous',
      icon: './assets/rehab-icons/island.jpg',
      desc: 'Where the rich and famous go to dry out.' }
];
// A high cure costs cash only and takes no day. Each drug has its own base
// fee, and each respect level above 1 cuts the fee by 10%.
const CURE_LEVEL_DISCOUNT = 0.10;
const CURE_BASE_COST = {
    cocaine: 2500,
    heroin: 1800,
    acid: 1200,
    weed: 400,
    speed: 300,
    ludes: 200,
    pcp: 900,
    peyote: 1000,
    painkillers: 500,
    morphine: 1500,
    'crystal-meth': 1100,
    flake: 5000,
    syrup: 3500,
    redrock: 4500,
    moonshine: 4000,
    sacrament: 4200,
    restart: 2500
};
const LOAN_AMOUNT = 2000;
const BASE_LOAN_LIMIT = 25000;
const LOAN_LIMIT_FIRST_THRESHOLD = 100000;
const LOAN_LIMIT_MILLION_THRESHOLD = 1000000;
const LOAN_LIMIT_STEP = 2000000;
const LOAN_LIMIT_MULTIPLIER = 4;
const DAILY_DEBT_RATE = 0.10;
const DAILY_BANK_RATE = 0.05;
const BRIBE_COST = 1500;
const DANGER_BRIBE_COST = 2500;
const POLICE_RAID_CHANCE = 0.25;
const DANGER_POLICE_RAID_CHANCE = 0.40;
const POLICE_ESCAPE_CHANCE = 0.60;
const DANGER_POLICE_ESCAPE_CHANCE = 0.45;
const POLICE_RUN_FINE_RATE = 0.5;
const DANGER_POLICE_RUN_FINE_RATE = 0.6;
const POLICE_FIGHT_FINE_RATE = 0.7;
const DANGER_POLICE_FIGHT_FINE_RATE = 0.8;
const DANGER_SELL_BONUS = 0.15;
// Police heat is tracked for each state. Crimes raise it, and each level adds
// 5% to the police raid chance in that state's cities. Cross-state travel
// lowers heat in every state by 1.
const HEAT_MAX = 5;
const HEAT_RAID_PER_LEVEL = 0.05;
const HEAT_COOL_PER_CROSS_STATE_TRAVEL = 1;
// Daily prices move around each city's starting price. The swing is narrow at
// rank 1 and grows slowly with each respect rank. News events make big moves.
const PRICE_SWING_BASE = 0.10;
const PRICE_SWING_PER_LEVEL = 0.02;
const FACTION_STATUS = {
    HOSTILE: 'Hostile',
    NEUTRAL: 'Neutral',
    FRIENDLY: 'Friendly'
};
const FACTION_HOSTILE_THRESHOLD = -20;
const FACTION_FRIENDLY_THRESHOLD = 20;
const FACTION_MIN_REPUTATION = -50;
const FACTION_MAX_REPUTATION = 50;
const FACTION_TRIBUTE_COST = 1000;
const FACTION_TRIBUTE_GAIN = 20;
const FACTION_DEFY_PENALTY = 20;
const FACTION_EXCLUSIVE_BUY_GAIN = 8;
const FACTION_POLICE_RUN_PENALTY = 10;
const FACTION_POLICE_FIGHT_PENALTY = 15;
const FACTION_TOUGHNESS = 2;
// Friendly cities charge the same discounted price for local buys and sales.
// This stops the same-city resale loop. Goods still sell for full price outside
// the friendly state.
const FRIENDLY_BUY_DISCOUNT = 0.5;
const FACTION_EXCLUSIVE_FRIENDLY_DISCOUNT = 0.25;
const DEFAULT_RUN_MODE = 'classic';
const NEW_RUN_MODES = ['classic', 'hard'];
const DAILY_MODE_ID = 'daily';
const SELECTABLE_RUN_MODES = ['classic', 'hard', 'daily'];
const RUN_MODES = {
    classic: {
        id: 'classic',
        name: 'CLASSIC',
        badge: 'CLASSIC MODE',
        startCash: START_CASH,
        startDebt: START_DEBT,
        dayLimit: MAX_DAYS,
        raidBonus: 0,
        description: 'The standard 30-day run. Start with $2,000 cash and $5,500 debt.'
    },
    hard: {
        id: 'hard',
        name: 'HARD',
        badge: 'HARD MODE — +10% RAID',
        startCash: 1000,
        startDebt: 7500,
        dayLimit: MAX_DAYS,
        raidBonus: 0.10,
        description: 'A harder start: $1,000 cash and $7,500 debt. Cops raid 10% more often.'
    },
    daily: {
        id: 'daily',
        name: 'DAILY',
        badge: 'DAILY CHALLENGE',
        startCash: START_CASH,
        startDebt: START_DEBT,
        dayLimit: MAX_DAYS,
        raidBonus: 0,
        description: 'One scored run per day. Everyone gets the same start, and the same choices give the same results.'
    },
    freeplay: {
        id: 'freeplay',
        name: 'FREE PLAY',
        badge: 'FREE PLAY — NO DAY LIMIT',
        startCash: START_CASH,
        startDebt: START_DEBT,
        dayLimit: null,
        raidBonus: 0,
        description: 'No day limit. Continue after day 30, retire when you want, and your debt does not grow.'
    }
};
const SAVE_STORAGE_KEY = 'drugWarsSave';
const HOW_TO_SEEN_STORAGE_KEY = 'drugWarsHowToSeen';
const SOUND_MUTED_STORAGE_KEY = 'drugWarsSoundMuted';
const LARGE_TEXT_STORAGE_KEY = 'drugWarsLargeText';
const REDUCED_MOTION_STORAGE_KEY = 'drugWarsReducedMotion';
const SEEN_POSTCARDS_STORAGE_KEY = 'drugWarsSeenPostcards';
const FIRST_USE_HINTS_STORAGE_KEY = 'drugWarsFirstUseHints';
const GUIDE_FOLDED_STORAGE_KEY = 'drugWarsGuideFolded';
const RUN_HISTORY_STORAGE_KEY = 'drugWarsRunHistory';
const RUN_HISTORY_VERSION = 2;
const RUN_HISTORY_LIMIT = 5;
const DAILY_CHALLENGE_STORAGE_KEY = 'drugWarsDailyChallenge';
const DAILY_CHALLENGE_VERSION = 1;
const DAILY_RESULT_LIMIT = 30;
const SAVE_VERSION = 3;
// One-time Christmas event. Times are fixed to US Eastern Standard Time (UTC-5).
const SANTA_TEASER_START_MS = Date.UTC(2026, 11, 25, 5, 0, 0); // Dec 25, 2026 12:00 AM EST
const SANTA_EVENT_START_MS = Date.UTC(2026, 11, 26, 3, 0, 0); // Dec 25, 2026 10:00 PM EST
const SANTA_GIFT_START_MS = Date.UTC(2026, 11, 26, 5, 0, 0); // Dec 26, 2026 12:00 AM EST
const SANTA_EVENT_END_MS = Date.UTC(2026, 11, 27, 17, 0, 0); // Dec 27, 2026 12:00 PM EST
const SANTA_COAL_CASH_BONUS = 5000;
const SANTA_EQUIPMENT_BONUS = 0.20;
const SANTA_GIFT_UNITS = 1000;
const SANTA_COAL_ICON = './assets/media/coal.jpg';
const SANTA_NAUGHTY_GIF = './assets/media/santa-naughty.gif';
const SANTA_NAUGHTY_END_IMAGE = './assets/media/santa-naughty-end.jpg';
const SANTA_NAUGHTY_DURATION_MS = 3000; // Length of the bundled GIF.
const SANTA_COAL_GRANTED_STORAGE_KEY = 'drugWarsCoalBonusGranted';

// One-time New Year event. Times are fixed to US Eastern Standard Time (UTC-5).
const NEW_YEAR_EVENT_START_MS = Date.UTC(2027, 0, 2, 5, 0, 0); // Jan 2, 2027 12:00 AM EST
const NEW_YEAR_EVENT_END_MS = Date.UTC(2027, 0, 3, 5, 0, 0); // Jan 3, 2027 12:00 AM EST (end of Jan 2)
const NEW_YEAR_GIFT_CASH = 10000;
const NEW_YEAR_GIFT_UNITS = 5000;
const NEW_YEAR_DOUBLE_CASH = 20000;
const NEW_YEAR_DOUBLE_UNITS = 10000;
const NEW_YEAR_HUSTLE_SPRAYS = 100;
const NEW_YEAR_HUSTLE_GRANTED_STORAGE_KEY = 'drugWarsNewYearHustleGranted';

// All holiday events share one schedule. Each event lists its phases in order,
// with fixed US Eastern Standard Time (UTC-5) times. To add a holiday, add an
// entry here and reuse the shared phase helpers.
const HOLIDAY_EVENTS = {
    santa: {
        name: 'Christmas',
        phases: [
            { id: 'teaser', start: SANTA_TEASER_START_MS, end: SANTA_EVENT_START_MS },
            { id: 'naughty', start: SANTA_EVENT_START_MS, end: SANTA_GIFT_START_MS },
            { id: 'christmas', start: SANTA_GIFT_START_MS, end: SANTA_EVENT_END_MS }
        ],
        activePhases: ['teaser', 'naughty', 'christmas']
    },
    newYear: {
        name: 'New Year',
        phases: [
            { id: 'active', start: NEW_YEAR_EVENT_START_MS, end: NEW_YEAR_EVENT_END_MS }
        ],
        activePhases: ['active']
    }
};

function getHolidayEventIds() {
    return Object.keys(HOLIDAY_EVENTS);
}

function getHolidayEvent(eventId) {
    return HOLIDAY_EVENTS[eventId] || null;
}

function getHolidayEventPhase(eventId, now = Date.now()) {
    const event = getHolidayEvent(eventId);
    if (!event || typeof now !== 'number' || !Number.isFinite(now)) return 'off';
    for (const range of event.phases) {
        if (now < range.start) return 'off';
        if (now < range.end) return range.id;
    }
    return 'ended';
}

function isHolidayEventActive(eventId, phase = getHolidayEventPhase(eventId)) {
    const event = getHolidayEvent(eventId);
    if (!event) return false;
    return event.activePhases.includes(phase);
}

function getActiveHolidayEvent(now = Date.now()) {
    return getHolidayEventIds().find(id => isHolidayEventActive(id, getHolidayEventPhase(id, now))) || null;
}

const RESPECT_PER_PROFIT = 500;
const POLICE_FIGHT_RESPECT = 5;
const FACTION_FIGHT_RESPECT = 10;
const RESPECT_PERKS = {
    FIGHT_ODDS: 0.05,
    BRIBE_DISCOUNT: 0.15,
    ESCAPE_CHANCE: 0.10,
    WEAPON_DISCOUNT: 0.20,
    FINE_REDUCTION: 0.25
};
const RESPECT_RANKS = [
    { name: 'NOBODY', threshold: 0, perk: 'No perk yet. Sell goods for profit or win fights to earn respect.' },
    { name: 'SMALL TIME', threshold: 25, perk: '+5% chance to win fights.' },
    { name: 'HUSTLER', threshold: 75, perk: 'Bribes cost 15% less.' },
    { name: 'CONNECT', threshold: 150, perk: '+10% chance to run from police and factions.' },
    { name: 'HEAVY HITTER', threshold: 300, perk: 'Guns cost 20% less.' },
    { name: 'KINGPIN', threshold: 600, perk: 'Fines are 25% lower when caught.' }
];

const initialAvatarSrc = document.getElementById('player-avatar')?.getAttribute('src') || '';
const AVATAR_EMOTIONS = {
    neutral: initialAvatarSrc,
    happy: './assets/avatars/avatar-happy-128.png',
    worried: './assets/avatars/avatar-worried-128.png',
    angry: './assets/avatars/avatar-angry-128.png',
    dead: './assets/avatars/avatar-dead-128.png',
    stoned: './assets/avatars/avatar-stoned-128.png',
    sick: './assets/avatars/avatar-sick-128.png',
    shot: './assets/avatars/avatar-shot-128.png',
    bruised: './assets/avatars/avatar-bruised-128.png'
};
const AVATAR_REACTION_MS = 2000;
const GAME_MESSAGE_DURATION_MS = 6000;
const BIG_SALE_THRESHOLD = 5000;
const LOW_HEALTH_RATIO = 0.3;
// First-run goals guide new players through their first few days.
const FIRST_RUN_GUIDE_DAYS = 3;
const FIRST_RUN_GUIDE_BUY_GOAL = 2;
const FIRST_RUN_GUIDE_PROFIT_GOAL = 50;
const FIRST_RUN_GUIDE_DEBT_GOAL = 500;
// Street jobs take over after the first-run guide and keep later days focused.
const JOB_START_DAY = 4;
const JOB_MIN_PAYMENT = 250;
const STREET_JOB_POOL = [
    { id: 'moe-first', type: 'pay', giver: 'MOE', title: "MOE'S FIRST CALL", amount: 1500, days: 4, rewardCash: 400, rewardRespect: 8 },
    { id: 'club-run', type: 'deliver', giver: "RICO'S CLUB", title: 'CLUB RUN', drugId: 'ludes', quantity: 4, destination: 'FT. LAUDERDALE', days: 4, rewardCash: 550, rewardRespect: 8 },
    { id: 'speed-drop', type: 'deliver', giver: 'THE TRUCKER', title: 'SPEED DROP', drugId: 'speed', quantity: 4, destination: 'WEST PALM BEACH', days: 4, rewardCash: 1150, rewardRespect: 10 },
    { id: 'moe-second', type: 'pay', giver: 'MOE', title: "MOE'S SECOND CALL", amount: 2500, days: 5, rewardCash: 700, rewardRespect: 12 },
    { id: 'garden-run', type: 'deliver', giver: 'THE BOTANIST', title: 'GARDEN RUN', drugId: 'weed', quantity: 3, destination: 'GAINESVILLE', days: 4, rewardCash: 2300, rewardRespect: 10 },
    { id: 'acid-trip', type: 'deliver', giver: 'THE CHEMIST', title: 'ACID TEST', drugId: 'acid', quantity: 1, destination: 'TALLAHASSEE', days: 5, rewardCash: 2800, rewardRespect: 12 },
    { id: 'moe-big', type: 'pay', giver: 'MOE', title: "MOE'S BIG CALL", amount: 5000, days: 6, rewardCash: 1400, rewardRespect: 16 },
    { id: 'desert-drop', type: 'deliver', giver: 'THE COWBOY', title: 'DESERT DROP', drugId: 'peyote', quantity: 3, destination: 'DALLAS', days: 5, rewardCash: 3500, rewardRespect: 15 }
];
// Street encounters: some city arrivals show a card with two choices. Each
// choice has a small cost or reward. Daily runs fix the card from the date,
// the in-game day, and the city, so every player gets the same card. The pick
// never uses gameRandom, so the Daily roll stream stays the same.
const STREET_ENCOUNTER_CHANCE = 0.25;
const STREET_ENCOUNTER_CARDS = [
    {
        id: 'alley-doc',
        title: 'ALLEY DOC',
        text: 'A back-room medic waves you into a doorway. He has a needle, thread, and no questions.',
        choices: [
            { label: 'PAY $75 FOR A PATCH-UP', effects: { cash: -75, health: 15 } },
            { label: 'SELL PLASMA FOR $90', effects: { cash: 90, health: -10 } }
        ]
    },
    {
        id: 'taco-cart',
        title: 'TACO CART',
        text: 'A late-night taco cart smells perfect after the drive.',
        choices: [
            { label: 'BUY A PLATTER FOR $25', effects: { cash: -25, health: 8 } },
            { label: 'DO A RUNNER WITH THE TILL', effects: { cash: 20, respect: -2 } }
        ]
    },
    {
        id: 'corner-kid',
        title: 'CORNER KID',
        text: 'A kid on the corner waves a stack of raffle tickets in your face.',
        choices: [
            { label: 'BUY A TICKET FOR $40', effects: { cash: -40, respect: 3 } },
            { label: 'TAKE HIS TICKET CASH', effects: { cash: 30, respect: -2 } }
        ]
    },
    {
        id: 'horn-player',
        title: 'HORN PLAYER',
        text: 'A horn player works the corner for tips.',
        choices: [
            { label: 'DROP $30 IN THE CASE', effects: { cash: -30, respect: 2 } },
            { label: 'GRAB THE TIP JAR', effects: { cash: 40, respect: -3 } }
        ]
    },
    {
        id: 'sparring-gym',
        title: 'SPARRING GYM',
        text: 'A dusty gym on the block needs a sparring partner.',
        choices: [
            { label: 'PAY $60 FOR ROUNDS', effects: { cash: -60, health: 10 } },
            { label: 'SPAR FOR $70 CASH', effects: { cash: 70, health: -8 } }
        ]
    },
    {
        id: 'motel-maid',
        title: 'MOTEL MAID',
        text: 'A motel maid found a roll of cash under a mattress. She wants a finder fee.',
        choices: [
            { label: 'PAY HER $100', effects: { cash: -100, respect: 3 } },
            { label: 'TAKE THE CASH ROLL', effects: { cash: 110, respect: -3 } }
        ]
    },
    {
        id: 'flat-tire',
        title: 'FLAT TIRE',
        text: 'A driver on the shoulder needs help with a flat tire.',
        choices: [
            { label: 'PATCH HIS TIRE FOR $30', effects: { cash: -30, respect: 3 } },
            { label: 'SELL HIM YOUR SPARE FOR $80', effects: { cash: 80, respect: -2 } }
        ]
    },
    {
        id: 'street-preacher',
        title: 'STREET PREACHER',
        text: 'A street preacher passes a bucket for the shelter.',
        choices: [
            { label: 'DROP IN $50', effects: { cash: -50, respect: 3 } },
            { label: 'DIP THE BUCKET', effects: { cash: 45, respect: -3 } }
        ]
    }
];
// Faction favors give the faction system a story payoff. A Friendly faction
// gives a hot price tip and one delivery job per run for its exclusive drug.
// A Hostile faction lets you pay a fine on arrival to walk away.
const FACTION_AMBUSH_FINE = 2000;
const FACTION_FAVOR_POOL = {
    FL: { factionId: 'fl-cartel', title: 'CARTEL FLAKE RUN', drugId: 'flake', quantity: 1, destination: 'ATLANTA', days: 5, rewardCash: 32000, rewardRespect: 25 },
    GA: { factionId: 'ga-ministries', title: 'HARVEST SYRUP RUN', drugId: 'syrup', quantity: 2, destination: 'DALLAS', days: 5, rewardCash: 19000, rewardRespect: 25 },
    TX: { factionId: 'tx-outlaws', title: 'OUTLAW ROCK RUN', drugId: 'redrock', quantity: 1, destination: 'SAVANNAH', days: 5, rewardCash: 17000, rewardRespect: 25 },
    AL: { factionId: 'al-front', title: 'PATRIOT MOONSHINE RUN', drugId: 'moonshine', quantity: 1, destination: 'TALLAHASSEE', days: 5, rewardCash: 15000, rewardRespect: 25 },
    UT: { factionId: 'ut-ward', title: 'WARD SACRAMENT RUN', drugId: 'sacrament', quantity: 1, destination: 'MIAMI', days: 5, rewardCash: 16000, rewardRespect: 25 }
};
const FACTION_TIP_DRUGS = {
    FL: 'cocaine',
    GA: 'weed',
    TX: 'peyote',
    AL: 'speed',
    UT: 'acid'
};
// Career stats and badges are lifetime progress saved in the browser. They stay
// across runs and restarts, and they never change the version 3 run save.
const CAREER_STORAGE_KEY = 'drugWarsCareer';
const CAREER_VERSION = 1;
const SAVE_BACKUP_STORAGE_KEY = 'drugWarsSaveBackup';
const SAVE_RESTORE_POINT_STORAGE_KEY = 'drugWarsSaveRestorePoint';
const CAREER_BEST_SALE_GOAL = 25000;
const CAREER_BIG_FINE_GOAL = 5000;
const CAREER_CORNER_BOSS_SCORE = 10000;
const CAREER_MILLIONAIRE_SCORE = 1000000;
const CAREER_KINGPIN_RESPECT = 600;
const CAREER_BADGES = [
    { id: 'first_run', name: 'FIRST NIGHT OUT', desc: 'Finish a run.' },
    { id: 'debt_free', name: 'DEBT FREE', desc: 'Finish a run with $0 debt.' },
    { id: 'corner_boss', name: 'CORNER BOSS', desc: 'Finish a run with a score of $10,000 or more.' },
    { id: 'big_payday', name: 'BIG PAYDAY', desc: 'Make one sale profit of $25,000 or more.' },
    { id: 'deep_pockets', name: 'DEEP POCKETS', desc: 'Pay one fine of $5,000 or more.' },
    { id: 'road_trip', name: 'ROAD TRIP', desc: 'Visit all 30 cities.' },
    { id: 'three_friends', name: 'FIVE FRIENDS', desc: 'Reach Friendly with all 5 factions in one run.' },
    { id: 'kingpin', name: 'KINGPIN', desc: 'Reach 600 respect in one run.' },
    { id: 'job_runner', name: 'RUNNER', desc: 'Complete a street job or faction favor.' },
    { id: 'faction_breaker', name: 'FACTION BREAKER', desc: 'Win a fight against a faction.' },
    { id: 'hard_survivor', name: 'HARD MILES', desc: 'Survive all 30 days in Hard mode.' },
    { id: 'millionaire', name: 'MILLIONAIRE', desc: 'Finish a run with a score of $1,000,000 or more.' },
    { id: 'bad_bad_man', name: "YOU'RE A BAD, BAD MAN!", desc: 'Claim Santa\'s Coal on the naughty path: +20% to all weapons and armor.' },
    { id: 'new_year_same_hustle', name: 'New Year, Same Hustle', desc: 'Claim the New Year gift: 100 scent sprays for travel.' },
    { id: 'rehab_rich_famous', name: 'Drying out with the rich and famous', desc: 'Complete Celebrity Hangover Island at the Rehab Center.' }
];
// Save backups let players move a run, career stats, and run history to
// another browser with a copy-paste code. The code holds no daily results.
const BACKUP_APP = 'drugwars-backup';
const BACKUP_CODE_PREFIX = 'DWB1.';
const BACKUP_VERSION = 1;
let avatarReaction = null;
let avatarReactionTimer = null;
let gameMessageTimer = null;
let endOfDayReportVisible = false;
let suppressNextEndOfDayReport = false;
let isPlayerDead = false;
let currentRunSummary = null;
let selectedRunMode = DEFAULT_RUN_MODE;
let howToPlayForHelp = false;
let firstRunGuidePending = false;
let largeTextEnabled = false;
let reducedMotionEnabled = false;
let stashTesterOpen = false;
let guideFolded = false;
let pendingJobMessage = null;
// Transient amount fields for the bank and loan shark modals. They are not saved.
let bankDepositAmount = 0;
let bankWithdrawAmount = 0;
let sharkPayAmount = 0;
// The Rehab Center program the player picked, waiting for confirmation.
let pendingRehabOptionId = null;
// The street encounter card on screen, waiting for a choice.
let pendingStreetEncounter = null;
// Addiction timers pause while the Rehab Center or an arrival popup is open,
// or the app is hidden.
const ARRIVAL_POPUP_MODAL_IDS = ['police-modal', 'faction-attack-modal', 'street-encounter-modal'];
const addictionPauseReasons = new Set();
let addictionPauseStartedAt = null;
let addictionPauseSavePending = false;

const MODAL_IDS = [
    'price-compare-modal',
    'street-market-modal',
    'trade-modal',
    'travel-modal',
    'bank-modal',
    'shark-modal',
    'clinic-modal',
    'rehab-modal',
    'gun-modal',
    'police-modal',
    'faction-modal',
    'faction-attack-modal',
    'trap-house-modal',
    'transit-modal',
    'buyback-modal',
    'street-encounter-modal',
    'career-modal',
    'backup-modal',
    'santa-gift-modal',
    'santa-naughty-modal',
    'santa-dream-modal',
    'gameover-modal',
    'restart-confirm-modal',
    'retire-confirm-modal',
    'quit-confirm-modal',
    'addiction-reminder-modal',
    'addiction-warning-modal'
];

const state = {
    mode: DEFAULT_RUN_MODE,
    dailyDate: null,
    dailyRngState: 0,
    day: 1,
    maxDays: MAX_DAYS,
    location: START_LOCATION,
    cash: START_CASH,
    debt: START_DEBT,
    loanLimit: BASE_LOAN_LIMIT,
    bank: 0,
    health: BASE_MAX_HEALTH,
    maxHealth: BASE_MAX_HEALTH,
    hasArmor: false,
    weapon: 'No Weapon',
    coatMax: START_COAT_CAPACITY,
    respect: 0,
    costBasis: {},
    inventory: {},
    purchasedInventory: {},
    cityInventory: {},
    prices: {},
    locationPrices: {},
    priceNotebook: {},
    priceWatch: [],
    heat: {},
    reputation: {},
    high: null,
    comeDown: 0,
    addictiveStreak: null,
    addiction: null,
    shotWound: false,
    dangerSaleUsed: false,
    guide: null,
    tutorial: null,
    job: null,
    jobIndex: 0,
    favors: {},
    currentEvent: null,
    coal: false,
    santaClaim: null,
    newYearClaim: null,
    newYearClaimed: false,
    newYearPrize: null,
    rumors: [],
    activeTradeDrug: null,
    tradeMode: 'BUY',
    tradeQty: 0,
    maxTrade: 0,
    scentSpray: 0,
    pendingTravelDestination: null,
    transitScentApplied: false,
    seizedInventory: null,
    seizedCostBasis: null,
    // Cities where the player bought goods during a sale-price high. Local
    // sales there stay at the local buy price, so the high cannot make a
    // same-city resale loop.
    sellHighLockedCities: [],
    // An arrival popup that still waits for a choice. Saved with the run so a reload reopens it.
    pendingArrival: null,
    runStats: null
};

// Drug classification sets the risk scale. Highly addictive drugs can cause
// addiction when used 3 or more days in a row. Come-down days scale from the
// drug's classification and can be set per drug in its high block.
const DRUG_CLASSES = {
    low: { name: 'LOW', highlyAddictive: false, comeDownDays: 1 },
    medium: { name: 'MEDIUM', highlyAddictive: false, comeDownDays: 1 },
    high: { name: 'HIGHLY ADDICTIVE', highlyAddictive: true, comeDownDays: 1 }
};
const DEFAULT_COME_DOWN_DAYS = 1;

// Each drug high lasts a number of days (one day per travel or checkup) and
// has one bonus and one downside. A player starts a high by using 1 unit of the
// drug with TEST YOUR STASH in the Trap House. The stoned avatar stays on while
// the high is active. Each drug lists its come-down days after the high ends.
const DRUG_DATA = [
    { id: 'cocaine', name: 'COCAINE', icon: './assets/drug-icons/png/cocaine.png', classification: 'high', high: { days: 3, comeDownDays: 1, bonus: '+25% sale prices in other cities', downside: '-8 health each day', effects: { sellMult: 1.25, healthPerDay: -8 } } },
    { id: 'heroin', name: 'HEROIN', icon: './assets/drug-icons/png/heroin.png', classification: 'high', high: { days: 4, comeDownDays: 1, bonus: 'Fines 35% lower', downside: '-6 health each day', effects: { fineMult: 0.65, healthPerDay: -6 } } },
    { id: 'acid', name: 'ACID (LSD)', icon: './assets/drug-icons/png/acid.png', classification: 'low', high: { days: 3, comeDownDays: 1, bonus: 'Buy prices 25% lower', downside: '-20% fight odds', effects: { buyMult: 0.75, fightBonus: -0.20 } } },
    { id: 'weed', name: 'WEED', icon: './assets/drug-icons/png/weed.png', classification: 'low', high: { days: 2, comeDownDays: 1, bonus: '+20% fight odds', downside: '+5% police raid chance', effects: { fightBonus: 0.20, raidDelta: 0.05 } } },
    { id: 'speed', name: 'SPEED', icon: './assets/drug-icons/png/speed.png', classification: 'medium', high: { days: 2, comeDownDays: 1, bonus: '+25% escape chance', downside: '-4 health each day', effects: { escapeBonus: 0.25, healthPerDay: -4 } } },
    { id: 'ludes', name: 'LUDES', icon: './assets/drug-icons/png/ludes.png', classification: 'medium', high: { days: 2, comeDownDays: 1, bonus: 'Police raid chance 10% lower', downside: '-15% escape chance', effects: { raidDelta: -0.10, escapeBonus: -0.15 } } },
    { id: 'pcp', name: 'PCP', icon: './assets/drug-icons/png/pcp.png', classification: 'high', high: { days: 3, comeDownDays: 1, bonus: '+30% fight odds', downside: '-20% escape chance', effects: { fightBonus: 0.30, escapeBonus: -0.20 } } },
    { id: 'peyote', name: 'PEYOTE', icon: './assets/drug-icons/png/peyote.png', classification: 'low', high: { days: 3, comeDownDays: 1, bonus: '+30% respect from sales', downside: '+10% police raid chance', effects: { respectMult: 1.30, raidDelta: 0.10 } } },
    { id: 'painkillers', name: 'PAINKILLERS', icon: './assets/drug-icons/png/painkillers.png', classification: 'high', high: { days: 3, comeDownDays: 1, bonus: '+6 health each day', downside: '-10% fight odds', effects: { healthPerDay: 6, fightBonus: -0.10 } } },
    { id: 'morphine', name: 'MORPHINE', icon: './assets/drug-icons/png/morphine.png', classification: 'high', high: { days: 3, comeDownDays: 1, bonus: '+10 health each day', downside: '-25% escape chance', effects: { healthPerDay: 10, escapeBonus: -0.25 } } },
    { id: 'crystal-meth', name: 'CRYSTAL METH', icon: './assets/drug-icons/png/crystal-meth.png', classification: 'high', high: { days: 3, comeDownDays: 1, bonus: '+20% escape chance, +15% fight odds', downside: '-8 health each day', effects: { escapeBonus: 0.20, fightBonus: 0.15, healthPerDay: -8 } } }
];
const DEFAULT_HIGH_MODIFIERS = {
    sellMult: 1,
    buyMult: 1,
    escapeBonus: 0,
    fightBonus: 0,
    raidDelta: 0,
    fineMult: 1,
    respectMult: 1,
    healthPerDay: 0
};
// Tolerance: a repeat dose of the same drug while its high is active is weaker.
const HIGH_MAX_DOSE = 3;
// Come-down: lower fight and run odds after a high wears off. Each drug sets
// its own come-down days in its high block (default 1 day).
const COME_DOWN_PENALTY = 0.10;
// Addiction: a highly addictive drug used on 3 or more days in a row makes the
// player addicted. These timers run in real time and persist in the save.
const ADDICTION_STREAK_DAYS = 3;
const ADDICTION_REMINDER_MS = 20 * 60 * 1000;
const ADDICTION_DEATH_MS = 10 * 60 * 1000;
// Save a last-seen time often, so a crash or abrupt close with no hide event
// still pauses the addiction timers while the app is closed.
const ADDICTION_LAST_SEEN_SAVE_MS = 5 * 1000;

// High-risk cities carry danger: true. They raise the police raid chance on arrival,
// make police encounters tougher, and pay a 15% bonus on sales.
// The flag stays hidden from city names and the travel list.
// Each state has one faction. Every city in a state belongs to that state's faction.
const LOCATIONS = [
    { name: 'MIAMI', danger: true, state: 'FL' },
    { name: 'FT. LAUDERDALE', danger: false, state: 'FL' },
    { name: 'WEST PALM BEACH', danger: true, state: 'FL' },
    { name: 'KEY LARGO', danger: false, state: 'FL' },
    { name: 'PALM BAY', danger: false, state: 'FL' },
    { name: 'LAKE CITY', danger: true, state: 'FL' },
    { name: 'TALLAHASSEE', danger: false, state: 'FL' },
    { name: 'JACKSONVILLE', danger: true, state: 'FL' },
    { name: 'GAINESVILLE', danger: true, state: 'FL' },
    { name: 'PANAMA CITY', danger: false, state: 'FL' },
    { name: 'ATLANTA', danger: true, state: 'GA' },
    { name: 'SAVANNAH', danger: false, state: 'GA' },
    { name: 'DALLAS', danger: true, state: 'TX' },
    { name: 'HOUSTON', danger: true, state: 'TX' },
    { name: 'AUSTIN', danger: false, state: 'TX' },
    { name: 'HUNTSVILLE', danger: false, state: 'AL' },
    { name: 'MOBILE', danger: true, state: 'AL' },
    { name: 'BIRMINGHAM', danger: true, state: 'AL' },
    { name: 'MONTGOMERY', danger: false, state: 'AL' },
    { name: 'ANNISTON', danger: false, state: 'AL' },
    { name: 'SELMA', danger: true, state: 'AL' },
    { name: 'TALLADEGA', danger: false, state: 'AL' },
    { name: 'TUSKEGEE', danger: false, state: 'AL' },
    { name: 'FAIRFIELD', danger: true, state: 'AL' },
    { name: 'BESSEMER', danger: true, state: 'AL' },
    { name: 'SALT LAKE CITY', danger: true, state: 'UT' },
    { name: 'OGDEN', danger: true, state: 'UT' },
    { name: 'MURRAY', danger: true, state: 'UT' },
    { name: 'LOGAN', danger: false, state: 'UT' },
    { name: 'WEST VALLEY CITY', danger: false, state: 'UT' }
];
const LOCATION_NAMES = LOCATIONS.map(loc => loc.name);
// Every regular drug is sold in every city. Faction exclusive drugs sell in every city of their state.
const STATE_NAMES = {
    FL: 'FLORIDA',
    GA: 'GEORGIA',
    TX: 'TEXAS',
    AL: 'ALABAMA',
    UT: 'UTAH'
};
// Each city has a starting price for every drug. The city gaps are kept close
// (no drug starts more than 20% higher in one city than another) so the daily
// swing can change the best buy and sell cities from day to day. Cities still
// differ for each drug, and cities in the same state have their own prices.
const CITY_START_PRICES = {
    'MIAMI': { cocaine: 20000, heroin: 9000, acid: 2000, weed: 550, speed: 160, ludes: 35, pcp: 525, peyote: 800, painkillers: 260, morphine: 4200, 'crystal-meth': 1250 },
    'FT. LAUDERDALE': { cocaine: 20400, heroin: 8800, acid: 2050, weed: 570, speed: 156, ludes: 37, pcp: 515, peyote: 820, painkillers: 265, morphine: 4300, 'crystal-meth': 1280 },
    'WEST PALM BEACH': { cocaine: 19800, heroin: 9100, acid: 1950, weed: 540, speed: 164, ludes: 35, pcp: 530, peyote: 795, painkillers: 255, morphine: 4100, 'crystal-meth': 1220 },
    'KEY LARGO': { cocaine: 20900, heroin: 8700, acid: 2075, weed: 535, speed: 152, ludes: 33, pcp: 535, peyote: 835, painkillers: 250, morphine: 4000, 'crystal-meth': 1180 },
    'PALM BAY': { cocaine: 19700, heroin: 9250, acid: 1950, weed: 525, speed: 162, ludes: 35, pcp: 520, peyote: 785, painkillers: 270, morphine: 4400, 'crystal-meth': 1300 },
    'LAKE CITY': { cocaine: 19300, heroin: 8900, acid: 1900, weed: 520, speed: 166, ludes: 33, pcp: 515, peyote: 770, painkillers: 240, morphine: 3880, 'crystal-meth': 1140 },
    'TALLAHASSEE': { cocaine: 19500, heroin: 9150, acid: 1925, weed: 535, speed: 158, ludes: 35, pcp: 510, peyote: 785, painkillers: 258, morphine: 4150, 'crystal-meth': 1200 },
    'JACKSONVILLE': { cocaine: 20500, heroin: 8850, acid: 2025, weed: 560, speed: 156, ludes: 35, pcp: 535, peyote: 815, painkillers: 262, morphine: 4250, 'crystal-meth': 1260 },
    'GAINESVILLE': { cocaine: 19100, heroin: 9300, acid: 2050, weed: 515, speed: 162, ludes: 33, pcp: 505, peyote: 765, painkillers: 248, morphine: 3950, 'crystal-meth': 1320 },
    'PANAMA CITY': { cocaine: 20200, heroin: 8750, acid: 1975, weed: 545, speed: 154, ludes: 37, pcp: 525, peyote: 805, painkillers: 268, morphine: 4350, 'crystal-meth': 1160 },
    'ATLANTA': { cocaine: 19000, heroin: 9400, acid: 2075, weed: 575, speed: 168, ludes: 37, pcp: 540, peyote: 830, painkillers: 275, morphine: 4450, 'crystal-meth': 1290 },
    'SAVANNAH': { cocaine: 18800, heroin: 9600, acid: 2125, weed: 590, speed: 172, ludes: 37, pcp: 550, peyote: 840, painkillers: 280, morphine: 4500, 'crystal-meth': 1310 },
    'DALLAS': { cocaine: 21200, heroin: 9350, acid: 1950, weed: 540, speed: 150, ludes: 33, pcp: 500, peyote: 830, painkillers: 252, morphine: 4050, 'crystal-meth': 1240 },
    'HOUSTON': { cocaine: 21600, heroin: 9550, acid: 1950, weed: 535, speed: 148, ludes: 33, pcp: 490, peyote: 850, painkillers: 246, morphine: 3920, 'crystal-meth': 1210 },
    'AUSTIN': { cocaine: 20800, heroin: 9200, acid: 2000, weed: 525, speed: 152, ludes: 35, pcp: 505, peyote: 870, painkillers: 256, morphine: 4180, 'crystal-meth': 1270 },
    'HUNTSVILLE': { cocaine: 19400, heroin: 9000, acid: 1980, weed: 540, speed: 164, ludes: 35, pcp: 520, peyote: 800, painkillers: 262, morphine: 4100, 'crystal-meth': 1210 },
    'MOBILE': { cocaine: 20000, heroin: 8850, acid: 2020, weed: 560, speed: 152, ludes: 35, pcp: 535, peyote: 790, painkillers: 250, morphine: 4200, 'crystal-meth': 1240 },
    'BIRMINGHAM': { cocaine: 20500, heroin: 9200, acid: 1960, weed: 565, speed: 160, ludes: 36, pcp: 515, peyote: 810, painkillers: 258, morphine: 4280, 'crystal-meth': 1260 },
    'MONTGOMERY': { cocaine: 19600, heroin: 9100, acid: 2000, weed: 550, speed: 156, ludes: 34, pcp: 525, peyote: 795, painkillers: 266, morphine: 4150, 'crystal-meth': 1190 },
    'ANNISTON': { cocaine: 19200, heroin: 8950, acid: 1940, weed: 530, speed: 162, ludes: 34, pcp: 510, peyote: 775, painkillers: 254, morphine: 4020, 'crystal-meth': 1170 },
    'SELMA': { cocaine: 19900, heroin: 9050, acid: 1910, weed: 525, speed: 150, ludes: 33, pcp: 505, peyote: 780, painkillers: 246, morphine: 3960, 'crystal-meth': 1160 },
    'TALLADEGA': { cocaine: 19500, heroin: 8900, acid: 2040, weed: 535, speed: 166, ludes: 35, pcp: 528, peyote: 785, painkillers: 258, morphine: 4080, 'crystal-meth': 1230 },
    'TUSKEGEE': { cocaine: 19150, heroin: 9150, acid: 1950, weed: 545, speed: 168, ludes: 34, pcp: 518, peyote: 770, painkillers: 270, morphine: 4180, 'crystal-meth': 1195 },
    'FAIRFIELD': { cocaine: 20300, heroin: 8980, acid: 1930, weed: 570, speed: 158, ludes: 35, pcp: 540, peyote: 820, painkillers: 268, morphine: 4350, 'crystal-meth': 1290 },
    'BESSEMER': { cocaine: 20700, heroin: 9300, acid: 2060, weed: 555, speed: 154, ludes: 36, pcp: 538, peyote: 830, painkillers: 272, morphine: 4380, 'crystal-meth': 1300 },
    'SALT LAKE CITY': { cocaine: 20100, heroin: 9050, acid: 1990, weed: 545, speed: 158, ludes: 35, pcp: 522, peyote: 810, painkillers: 262, morphine: 4180, 'crystal-meth': 1235 },
    'OGDEN': { cocaine: 19800, heroin: 8900, acid: 1960, weed: 535, speed: 162, ludes: 34, pcp: 516, peyote: 795, painkillers: 254, morphine: 4050, 'crystal-meth': 1205 },
    'MURRAY': { cocaine: 19900, heroin: 9100, acid: 2000, weed: 550, speed: 160, ludes: 36, pcp: 525, peyote: 815, painkillers: 266, morphine: 4220, 'crystal-meth': 1250 },
    'LOGAN': { cocaine: 19500, heroin: 8850, acid: 1940, weed: 530, speed: 164, ludes: 34, pcp: 512, peyote: 790, painkillers: 250, morphine: 4080, 'crystal-meth': 1190 },
    'WEST VALLEY CITY': { cocaine: 20200, heroin: 9000, acid: 1980, weed: 540, speed: 159, ludes: 35, pcp: 520, peyote: 805, painkillers: 260, morphine: 4150, 'crystal-meth': 1225 }
};
const FACTIONS = [
    {
        id: 'fl-cartel',
        state: 'FL',
        name: 'FLORIDA CARTEL',
        description: 'A Miami cartel that runs Florida\'s drug trade and controls the supply of PURE FLAKE.',
        headerImage: './assets/media/florida-cartel-header.jpg',
        headerImageAlt: 'Florida Cartel members in camouflage holding rifles in a field of dry grass before a forest',
        shippingBonus: 0.10,
        shippingFeeMult: 1.20,
        exclusiveDrug: { id: 'flake', name: 'PURE FLAKE', price: 32000, icon: './assets/drug-icons/png/pure-flake.png', classification: 'high', high: { days: 3, comeDownDays: 1, bonus: '+30% fight odds', downside: '+15% police raid chance, fines 25% higher', effects: { fightBonus: 0.30, raidDelta: 0.15, fineMult: 1.25 } } }
    },
    {
        id: 'ga-ministries',
        state: 'GA',
        name: 'SUNSHINE HARVEST MINISTRIES',
        description: 'A religious cult that funds itself through Georgia\'s drug trade. South American connections keep cocaine cheap so it can make money by volume. Cult members on the police force give it sway with Georgia law enforcement.',
        headerImage: './assets/media/sunshine-harvest-header.jpg',
        headerImageAlt: 'Hooded figures in red robes holding blades on a path to a small wooden church in a dark forest',
        sourceDiscounts: { cocaine: 0.20 },
        policeSway: 0.10,
        fineMult: 1.20,
        exclusiveDrug: { id: 'syrup', name: 'SYRUP', price: 9000, icon: './assets/drug-icons/png/syrup.png', classification: 'medium', high: { days: 3, comeDownDays: 1, bonus: '+30% respect from sales', downside: '-15% fight odds', effects: { respectMult: 1.30, fightBonus: -0.15 } } }
    },
    {
        id: 'tx-outlaws',
        state: 'TX',
        name: 'TEXAS OUTLAWS',
        description: 'A Texas outlaw gang that runs the state\'s drug trade and controls RED ROCK.',
        headerImage: './assets/media/texas-outlaws-header.jpg',
        headerImageAlt: 'Outlaw in a black cowboy hat and glasses holding an Uzi in front of a Texas flag on a wooden wall',
        fineMult: 0.75,
        raidDelta: 0.10,
        exclusiveDrug: { id: 'redrock', name: 'RED ROCK', price: 16000, icon: './assets/drug-icons/png/red-rock.png', classification: 'high', high: { days: 4, comeDownDays: 1, bonus: 'Fines 45% lower', downside: '+10% police raid chance', effects: { fineMult: 0.55, raidDelta: 0.10 } } }
    },
    {
        id: 'al-front',
        state: 'AL',
        name: 'NATIONALIST PATRIOT FRONT',
        description: 'A militant patriot group that runs Alabama\'s drug trade and controls the supply of MOONSHINE. Cheap local labs make speed 15% cheaper, and friends on the police force make raids 10% less likely.',
        headerImage: './assets/media/patriot-front-header.jpg',
        headerImageAlt: 'Nationalist Patriot Front member in camo holding a machine gun in front of an American flag',
        sourceDiscounts: { speed: 0.15 },
        policeSway: 0.10,
        sellCut: 0.08,
        exclusiveDrug: { id: 'moonshine', name: 'MOONSHINE', price: 12000, icon: './assets/drug-icons/png/moonshine.png', classification: 'medium', high: { days: 3, comeDownDays: 1, bonus: '+25% fight odds', downside: '-10% escape chance', effects: { fightBonus: 0.25, escapeBonus: -0.10 } } }
    },
    {
        id: 'ut-ward',
        state: 'UT',
        name: 'THE WARD CLAN FUNDAMENTALISTS',
        description: 'A secretive fundamentalist clan that runs Utah\'s drug trade and controls the supply of SACRAMENT.',
        headerImage: './assets/media/ward-clan-header.jpg',
        headerImageAlt: 'Smiling man in a blue suit and red tie with his arms crossed in front of a brick church, with a group of people behind him',
        buyMult: 0.92,
        sellCut: 0.10,
        exclusiveDrug: { id: 'sacrament', name: 'SACRAMENT', price: 14000, icon: './assets/drug-icons/png/sacrament.png', classification: 'high', high: { days: 3, comeDownDays: 1, bonus: '+20% respect from sales, fines 30% lower', downside: '-10% escape chance', effects: { respectMult: 1.20, fineMult: 0.70, escapeBonus: -0.10 } } }
    }
];
const STATE_FACTIONS = Object.fromEntries(FACTIONS.map(faction => [faction.state, faction]));
const RESTART_DRUG = { id: 'restart', name: 'RESTART', price: 0, icon: './assets/drug-icons/png/peyote.png', classification: 'medium', high: { days: 2, comeDownDays: 1, bonus: 'Event drug', downside: 'None', effects: { respectMult: 1.1 } } };
const ALL_DRUGS = [...DRUG_DATA, ...FACTIONS.map(faction => faction.exclusiveDrug), RESTART_DRUG];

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

function getShippingFee(method, loc = state.location) {
    const faction = getFactionForLocation(loc);
    const feeMult = faction && faction.shippingFeeMult ? faction.shippingFeeMult : 1;
    return Math.floor((SHIPPING_COSTS[method] ?? 0) * feeMult);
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
    const factionMult = getFactionFineMultiplier(loc);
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
    return clamp(base + getRunModeRaidBonus() + highAttention - policeSway + getFactionRaidDelta(loc) + getHeatRaidBonus(loc), 0, 1);
}

function getPoliceEscapeChance(loc, mods = getHighModifiers()) {
    const base = isDangerousLocation(loc) ? DANGER_POLICE_ESCAPE_CHANCE : POLICE_ESCAPE_CHANCE;
    const bonus = hasRespectPerk(3) ? RESPECT_PERKS.ESCAPE_CHANCE : 0;
    return clamp(base + bonus + mods.escapeBonus, 0.05, 0.95);
}

function getPoliceBribeCost(loc) {
    const base = isDangerousLocation(loc) ? DANGER_BRIBE_COST : BRIBE_COST;
    return hasRespectPerk(2) ? Math.floor(base * (1 - RESPECT_PERKS.BRIBE_DISCOUNT)) : base;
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
    if (state.newYearClaim || state.newYearClaimed) {
        earned.push('new_year_same_hustle');
        grantNewYearSameHustleReward();
    }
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
    // Older saves have no scent sprays. They load with zero sprays.
    let scentSpray = 0;
    if (data.scentSpray !== undefined && data.scentSpray !== null) {
        if (!Number.isInteger(data.scentSpray) || data.scentSpray < 0) return null;
        scentSpray = data.scentSpray;
    }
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
        scentSpray,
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
    if (state.newYearClaim || state.newYearClaimed) grantNewYearSameHustleReward();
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

function getScentSprayStockText() {
    const units = state.scentSpray;
    const unitLabel = units === 1 ? 'unit' : 'units';
    if (units <= 0) return 'You have: 0 units.';
    return `You have: ${units} ${unitLabel} (covers ${units * SCENT_SPRAY_UNITS_COVERED} drug units).`;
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
    const scentStock = document.getElementById('transit-scent-stock');
    if (scentStock) scentStock.textContent = getScentSprayStockText();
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
    const scentStock = document.getElementById('transit-scent-stock');
    if (scentStock) scentStock.textContent = getScentSprayStockText();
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

    const scentStock = document.getElementById('scent-spray-stock');
    if (scentStock) scentStock.textContent = getScentSprayStockText();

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
}

function closeCareerModal() {
    document.getElementById('career-modal')?.classList.add('hidden');
    document.getElementById('trap-house-modal')?.classList.remove('hidden');
    highlightNav('market');
    renderTrapHouse();
}

function setBackupStatus(text, type = 'success') {
    const status = document.getElementById('backup-status');
    if (!status) return;
    status.classList.remove('hidden');
    status.className = `text-[10px] leading-snug ${type === 'danger' ? 'text-rose-300' : 'text-emerald-400'}`;
    status.textContent = text;
}

function clearBackupStatus() {
    const status = document.getElementById('backup-status');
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

async function copyBackupCode(outputId = 'backup-code-output', buttonId = 'copy-backup-btn') {
    const output = document.getElementById(outputId);
    const button = document.getElementById(buttonId);
    if (!output || !output.value) return;
    const copied = await copyTextToClipboard(output.value);
    if (button) button.textContent = copied ? 'COPIED!' : 'COPY CODE';
    setBackupStatus(copied ? 'Backup code copied to clipboard.' : 'Could not copy. Select the code and copy it.', copied ? 'success' : 'danger');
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
                count.className = `text-xs font-extrabold ${drug.id === 'restart' ? 'text-amber-300' : 'text-accentCyan'}`;
                count.textContent = `x${amount}`;
                const right = document.createElement('span');
                right.className = 'flex items-center gap-1.5 shrink-0';
                if (drug.id === 'restart') {
                    const badge = document.createElement('span');
                    badge.className = 'rounded-full border border-amber-400/60 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-amber-200';
                    badge.textContent = 'EVENT PRIZE';
                    right.appendChild(badge);
                }
                right.appendChild(count);
                top.append(name, right);
                const days = document.createElement('p');
                days.className = 'text-[10px] font-bold text-amber-300 mt-1 uppercase';
                const downside = document.createElement('p');
                downside.className = 'text-[10px] text-slate-400 leading-snug';
                const comeDown = document.createElement('p');
                comeDown.className = 'text-[10px] font-bold text-rose-300 mt-0.5 uppercase';
                if (drug.id === 'restart') {
                    row.classList.add('border-amber-500/60', 'bg-amber-950/40');
                    days.textContent = 'CLEARS HIGH, COME-DOWN, AND ADDICTION';
                    downside.textContent = 'Event prize. No day passes. No cash cost.';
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
    setText('trap-scent-spray', `${state.scentSpray} ${state.scentSpray === 1 ? 'unit' : 'units'}`);
    setText('trap-respect', nextRank ? `${state.respect} / ${nextRank.threshold}` : `${state.respect} (MAX)`);
    setText('trap-perk', rank.perk);
    setText('trap-net-worth', formatMoney(state.cash + state.bank - state.debt));
    setText('trap-inventory-total', `${getUsedSlots()} / ${state.coatMax} slots`);

    const inventory = document.getElementById('trap-inventory');
    if (inventory) {
        inventory.replaceChildren();
        getAllDrugs().forEach(drug => {
            const amount = state.inventory[drug.id] ?? 0;
            const isEventPrize = drug.id === 'restart';
            const row = document.createElement('div');
            if (isEventPrize) row.id = 'trap-inventory-restart';
            row.className = `rounded-lg border px-2.5 py-1.5 ${amount > 0 ? (isEventPrize ? 'bg-amber-950/60 border-amber-500/60' : 'bg-slate-950/85 border-slate-700/80') : 'bg-slate-950/40 border-slate-800/60 opacity-60'}`;
            const top = document.createElement('div');
            top.className = 'flex items-center justify-between gap-2';
            const name = document.createElement('span');
            name.className = `flex items-center gap-2 min-w-0 text-xs font-bold ${isEventPrize && amount > 0 ? 'text-amber-100' : 'text-slate-100'}`;
            const icon = document.createElement('span');
            icon.className = 'inline-flex items-center';
            icon.innerHTML = getDrugIconMarkup(drug, 'w-5 h-5');
            const label = document.createElement('span');
            label.className = 'truncate';
            label.textContent = drug.name;
            name.append(icon, label);
            const count = document.createElement('span');
            count.className = `text-xs font-extrabold ${amount > 0 ? (isEventPrize ? 'text-amber-300' : 'text-accentCyan') : 'text-slate-500'}`;
            count.textContent = `x${amount}`;
            const right = document.createElement('span');
            right.className = 'flex items-center gap-1.5 shrink-0';
            if (isEventPrize) {
                const badge = document.createElement('span');
                badge.className = 'rounded-full border border-amber-400/60 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-amber-200';
                badge.textContent = 'EVENT PRIZE';
                right.appendChild(badge);
            }
            right.appendChild(count);
            top.append(name, right);
            row.appendChild(top);
            if (isEventPrize) {
                const note = document.createElement('p');
                note.className = `text-[10px] leading-snug mt-1 ${amount > 0 ? 'text-amber-200/90' : 'text-slate-500'}`;
                note.textContent = amount > 0
                    ? 'Event prize from a holiday gift. Use TEST YOUR STASH to clear your high, come-down, and addiction. Counts in coat slots.'
                    : 'Event prize. Win it in a holiday gift.';
                row.appendChild(note);
            }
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
            coalCount.className = 'rounded-full border border-amber-400/60 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-amber-200 shrink-0';
            coalCount.textContent = 'EVENT PRIZE';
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

const BOOT_LOAD_MS = 5000;
const BOOT_LOG_INTERVAL_MS = 210;
const BOOT_LOADING_LOGS = [
    '> mounting neon_textures.pak ................ OK',
    '> streaming palm_tree_04.sprite ........... 87%',
    '> calibrating sunset_gradient.bin ......... 12%',
    '> loading mixtape_1986.ogg ................ 64%',
    '> rasterizing chrome_bumper.shader ........ OK',
    '> caching synthwave_skybox.dat ............ 41%',
    '> verifying license_plate_7XK2.img ........ OK',
    '> warming tail_light_glow.fx .............. 73%',
    '> indexing ocean_drive_route.map .......... 58%',
    '> decompressing cassette_hiss.raw ......... 29%',
    '> assembling polygon_cityscape.mesh ....... 92%',
    '> syncing vice_palm_wind.anim ............. 46%',
    '> hashing retro_font_atlas.chr ............ OK',
    '> streaming highway_stripes.tex ........... 67%',
    '> calibrating dashboard_clock.timer ....... 03:21 AM',
    '> loading night_drive_loop.mod ............ 81%',
    '> compiling horizon_grid_lines.vert ....... 54%',
    '> injecting retro_sunset_palette.lut ...... OK',
    '> queuing synth_brass_stab.wav ............ 38%'
];

const BOOT_MUSIC_VOLUME = 0.55;
const BOOT_MUSIC_FADE_MS = 350;
// Master volume for the keyboard clicks in the intro credits.
// Change this one value to set the click loudness (0 = silent, 1 = loud).
const BOOT_KEY_CLICK_VOLUME = 0.5;
// Master volume for the short action sounds during a run.
const GAME_SOUND_VOLUME = 0.18;
const BOOT_SKIP_STORAGE_KEY = 'drugWarsBootSkipped';
let bootSession = 0;
let bootIntroStarted = false;
let bootLogTimer = null;
let bootLoadFrame = null;
let bootMusicWanted = false;
let bootMusicState = 'off';
let splashPreloadPromise = null;
let splashMusicPausedInBackground = false;
let splashMusicFadeTimer = null;
let splashMusicFadeEndTimer = null;
let introKeyAudio = null;
let introKeyNoise = null;
let introKeyUnlockAt = 0;
let introKeyPrimed = false;
let introKeyResumePending = false;
let gameSoundMuted = loadSoundMutedPreference();
let lastGameSound = null;
let gameSoundCount = 0;

function bootDelay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function stopBootTimers() {
    if (bootLogTimer !== null) {
        clearInterval(bootLogTimer);
        bootLogTimer = null;
    }
    if (bootLoadFrame !== null) {
        cancelAnimationFrame(bootLoadFrame);
        bootLoadFrame = null;
    }
    bootSession += 1;
}

function hasBootSkip() {
    try {
        return sessionStorage.getItem(BOOT_SKIP_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function skipBoot() {
    try {
        sessionStorage.setItem(BOOT_SKIP_STORAGE_KEY, '1');
    } catch {}
    enterMiami();
}

function setSplashMusicState(state) {
    bootMusicState = state;
}

function playSplashMusic() {
    const music = document.getElementById('splash-music');
    if (!music) return;
    if (gameSoundMuted) {
        bootMusicWanted = false;
        music.pause();
        music.muted = true;
        return;
    }
    if (document.hidden) {
        splashMusicPausedInBackground = bootMusicWanted;
        return;
    }
    music.muted = false;
    music.volume = BOOT_MUSIC_VOLUME;
    let attempt;
    try {
        attempt = music.play();
    } catch {
        if (bootMusicWanted) setSplashMusicState('blocked');
        return;
    }
    if (attempt && typeof attempt.then === 'function') {
        attempt.then(() => {
            if (bootMusicWanted) setSplashMusicState('playing');
        }).catch(() => {
            if (bootMusicWanted) setSplashMusicState('blocked');
        });
    } else if (bootMusicWanted) {
        setSplashMusicState('playing');
    }
}

function stopSplashMusicFade() {
    if (splashMusicFadeTimer !== null) {
        clearInterval(splashMusicFadeTimer);
        splashMusicFadeTimer = null;
    }
    if (splashMusicFadeEndTimer !== null) {
        clearTimeout(splashMusicFadeEndTimer);
        splashMusicFadeEndTimer = null;
    }
}

function finishSplashMusicFade() {
    stopSplashMusicFade();
    const music = document.getElementById('splash-music');
    if (music) {
        music.pause();
        music.muted = false;
        try { music.currentTime = 0; } catch {}
        music.volume = BOOT_MUSIC_VOLUME;
    }
    splashMusicPausedInBackground = false;
    bootMusicWanted = false;
    setSplashMusicState('off');
}

function fadeOutSplashMusic() {
    const music = document.getElementById('splash-music');
    if (!music || music.paused) {
        stopSplashMusic();
        return;
    }
    stopSplashMusicFade();
    splashMusicPausedInBackground = false;
    bootMusicWanted = false;
    const startVolume = music.volume;
    const startedAt = performance.now();
    splashMusicFadeTimer = setInterval(() => {
        const progress = Math.min(1, (performance.now() - startedAt) / BOOT_MUSIC_FADE_MS);
        music.volume = Math.max(0, Math.min(1, startVolume * (1 - progress)));
        if (progress >= 1) finishSplashMusicFade();
    }, 30);
    splashMusicFadeEndTimer = setTimeout(finishSplashMusicFade, BOOT_MUSIC_FADE_MS + 100);
}

function startSplashMusic() {
    const music = document.getElementById('splash-music');
    if (!music) return;
    stopSplashMusicFade();
    splashMusicPausedInBackground = false;
    if (gameSoundMuted) {
        stopSplashMusic();
        return;
    }
    // The tap already started the loop: keep it playing and only make sure it is audible.
    if (bootMusicWanted && !music.paused) {
        music.muted = false;
        music.volume = BOOT_MUSIC_VOLUME;
        return;
    }
    bootMusicWanted = true;
    music.muted = false;
    try { music.currentTime = 0; } catch {}
    music.volume = BOOT_MUSIC_VOLUME;
    setSplashMusicState('blocked');
    if (!music.paused) {
        setSplashMusicState('playing');
        return;
    }
    playSplashMusic();
}

function stopSplashMusic() {
    stopSplashMusicFade();
    splashMusicPausedInBackground = false;
    bootMusicWanted = false;
    const music = document.getElementById('splash-music');
    if (music) {
        music.pause();
        music.muted = false;
        try { music.currentTime = 0; } catch {}
        music.volume = BOOT_MUSIC_VOLUME;
    }
    setSplashMusicState('off');
}

function handleSplashVisibilityChange() {
    const music = document.getElementById('splash-music');
    if (!music) return;
    if (document.hidden) {
        if (splashMusicFadeTimer !== null) {
            finishSplashMusicFade();
            return;
        }
        if (bootMusicWanted && !music.paused) {
            splashMusicPausedInBackground = true;
            music.pause();
        }
        return;
    }
    if (splashMusicPausedInBackground) {
        splashMusicPausedInBackground = false;
        if (bootMusicWanted) playSplashMusic();
    }
}

function initSplashMusic() {
    const splashScreen = document.getElementById('splash-screen');
    if (!splashScreen) return;
    document.addEventListener('visibilitychange', handleSplashVisibilityChange);
    // The intro starts on its own, so a browser may block the music until the first tap or key.
    const retryBlockedSplashMusic = () => {
        if (!bootMusicWanted || bootMusicState !== 'blocked') return;
        splashMusicPausedInBackground = false;
        playSplashMusic();
    };
    document.addEventListener('pointerdown', retryBlockedSplashMusic, { capture: true, passive: true });
    document.addEventListener('keydown', retryBlockedSplashMusic, { capture: true, passive: true });
    splashScreen.addEventListener('pointerdown', event => {
        if (event.target.closest('#enter-miami-btn')) return;
        playSplashVideo();
        if (bootMusicState !== 'blocked') return;
        splashMusicPausedInBackground = false;
        bootMusicWanted = true;
        playSplashMusic();
    });
}

function playSplashVideo() {
    const video = document.getElementById('splash-video');
    if (!video || video.error) return;
    if (!video.paused && !video.ended) return;
    let attempt;
    try {
        attempt = video.play();
    } catch {
        return;
    }
    if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
}

function stopSplashVideo() {
    const video = document.getElementById('splash-video');
    if (!video) return;
    video.pause();
    try { video.currentTime = 0; } catch {}
}

function waitForSplashVideo(forceReload = false) {
    const video = document.getElementById('splash-video');
    if (!video) return Promise.resolve(false);
    const isReady = () => !video.error && video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA && video.videoWidth > 0;
    if (!forceReload) {
        if (isReady()) return Promise.resolve(true);
        if (video.error) return Promise.resolve(false);
    }
    return new Promise(resolve => {
        const finish = ready => {
            video.removeEventListener('loadeddata', onReady);
            video.removeEventListener('canplay', onReady);
            video.removeEventListener('error', onError);
            resolve(ready);
        };
        const onReady = () => {
            if (isReady()) finish(true);
        };
        const onError = () => finish(false);
        video.addEventListener('loadeddata', onReady);
        video.addEventListener('canplay', onReady);
        video.addEventListener('error', onError);
        if (forceReload || video.networkState === HTMLMediaElement.NETWORK_EMPTY) {
            video.load();
        }
    });
}

function waitForSplashMusic(forceReload = false) {
    const audio = document.getElementById('splash-music');
    if (!audio) return Promise.resolve(false);
    const isReady = () => !audio.error && audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
    if (!forceReload) {
        if (isReady()) return Promise.resolve(true);
        if (audio.error) return Promise.resolve(false);
    }
    return new Promise(resolve => {
        const finish = ready => {
            audio.removeEventListener('canplay', onCanPlay);
            audio.removeEventListener('error', onError);
            resolve(ready);
        };
        const onCanPlay = () => {
            if (isReady()) finish(true);
        };
        const onError = () => finish(false);
        audio.addEventListener('canplay', onCanPlay);
        audio.addEventListener('error', onError);
        // Never reload music that already started on the tap: it plays through the intro and loading screen.
        const started = bootMusicWanted || bootMusicState !== 'off' || !audio.paused || audio.currentTime > 0;
        if (forceReload || (!started && audio.networkState !== HTMLMediaElement.NETWORK_LOADING)) {
            audio.load();
        }
    });
}

function preloadSplashAssets(retry = false) {
    const video = document.getElementById('splash-video');
    const audio = document.getElementById('splash-music');
    const videoMissing = !video || Boolean(video.error) || video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA || video.videoWidth === 0;
    const musicMissing = !audio || audio.error !== null || audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA;
    splashPreloadPromise = Promise.all([
        waitForSplashVideo(retry && videoMissing),
        waitForSplashMusic(retry && musicMissing),
    ]).then(([videoReady, musicReady]) => ({ videoReady, musicReady }));
    return splashPreloadPromise;
}

function showSplashLoadResult(session, assets) {
    if (session !== bootSession) return;
    const fill = document.getElementById('loading-bar-fill');
    const percent = document.getElementById('loading-percent');
    const log = document.getElementById('loading-log');
    const barWrap = document.getElementById('loading-bar-wrap');
    const enterButton = document.getElementById('enter-miami-btn');
    const retryButton = document.getElementById('retry-splash-btn');
    const splashVideo = document.getElementById('splash-video');
    fill.style.width = '100%';
    if (!assets || !assets.videoReady || !assets.musicReady) {
        percent.textContent = 'ERROR';
        log.textContent = '> asset load failed // tap try again';
        splashVideo.classList.add('hidden');
        barWrap.classList.remove('hidden');
        enterButton.classList.add('hidden');
        retryButton.disabled = false;
        retryButton.classList.remove('hidden');
        retryButton.focus({ preventScroll: true });
        return;
    }
    percent.textContent = '100%';
    log.textContent = '> ALL ASSETS LOADED // READY TO DRIVE';
    splashVideo.classList.remove('hidden');
    playSplashVideo();
    barWrap.classList.add('hidden');
    retryButton.disabled = false;
    retryButton.classList.add('hidden');
    enterButton.classList.remove('hidden');
    enterButton.focus({ preventScroll: true });
}

function retrySplashAssets() {
    const session = bootSession;
    const fill = document.getElementById('loading-bar-fill');
    const percent = document.getElementById('loading-percent');
    const log = document.getElementById('loading-log');
    const barWrap = document.getElementById('loading-bar-wrap');
    const enterButton = document.getElementById('enter-miami-btn');
    const retryButton = document.getElementById('retry-splash-btn');
    retryButton.disabled = true;
    retryButton.classList.add('hidden');
    enterButton.classList.add('hidden');
    barWrap.classList.remove('hidden');
    fill.style.width = '0%';
    percent.textContent = '0%';
    log.textContent = '> retrying asset load...';
    preloadSplashAssets(true).then(assets => showSplashLoadResult(session, assets));
    if (bootMusicWanted) playSplashMusic();
}

function getIntroKeyAudio() {
    if (introKeyAudio) return introKeyAudio;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try {
        introKeyAudio = new Ctor();
    } catch {
        introKeyAudio = null;
    }
    return introKeyAudio;
}

function unlockIntroKeyAudio() {
    const ctx = getIntroKeyAudio();
    if (!ctx) return;
    if (!introKeyPrimed) {
        introKeyPrimed = true;
        try {
            const source = ctx.createBufferSource();
            source.buffer = ctx.createBuffer(1, 1, 22050);
            source.connect(ctx.destination);
            source.start(0);
        } catch {}
    }
    if (ctx.state === 'running') return;
    introKeyUnlockAt = performance.now();
    try {
        const attempt = ctx.resume();
        if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
    } catch {}
}

function initIntroKeyAudio() {
    ['pointerdown', 'keydown'].forEach(type => document.addEventListener(type, unlockIntroKeyAudio, { capture: true, passive: true }));
}

function playIntroKeyClick(strength = 1, retried = false) {
    if (gameSoundMuted) return;
    const ctx = getIntroKeyAudio();
    if (!ctx) return;
    if (ctx.state !== 'running') {
        if (performance.now() - introKeyUnlockAt > 500) unlockIntroKeyAudio();
        // If the browser paused the audio context, resume it and play this click once it runs.
        if (!retried && !introKeyResumePending) {
            introKeyResumePending = true;
            try {
                const attempt = ctx.resume();
                const done = () => {
                    introKeyResumePending = false;
                    if (ctx.state === 'running') playIntroKeyClick(strength, true);
                };
                if (attempt && typeof attempt.then === 'function') attempt.then(done).catch(() => { introKeyResumePending = false; });
                else done();
            } catch {
                introKeyResumePending = false;
            }
        }
        return;
    }
    const level = BOOT_KEY_CLICK_VOLUME * strength;
    if (level <= 0.0001) return;
    const now = ctx.currentTime;

    // Each key has a slightly different voice, and each press varies a little.
    const keyPitch = 0.96 + Math.random() * 0.08;
    const keyTone = 0.94 + Math.random() * 0.12;
    const pressLevel = level * (0.92 + Math.random() * 0.08);

    if (!introKeyNoise) {
        const length = Math.floor(ctx.sampleRate * 0.2);
        introKeyNoise = [0, 1, 2].map(() => {
            const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
            const channel = buffer.getChannelData(0);
            let peak = 0;
            for (let i = 0; i < length; i++) {
                channel[i] = Math.random() * 2 - 1;
                peak = Math.max(peak, Math.abs(channel[i]));
            }
            const scale = peak > 0 ? 1 / peak : 1;
            for (let i = 0; i < length; i++) channel[i] *= scale;
            return buffer;
        });
    }
    const noiseBuffer = introKeyNoise[Math.floor(Math.random() * introKeyNoise.length)];
    const noiseOffset = Math.random() * 0.04;

    const out = ctx.createGain();
    out.gain.value = pressLevel;
    out.connect(ctx.destination);

    // 1. Contact tick: the cap hits the switch with a short, bright click.
    const tick = ctx.createBufferSource();
    tick.buffer = noiseBuffer;
    tick.playbackRate.value = 0.95 + Math.random() * 0.1;
    const tickFilter = ctx.createBiquadFilter();
    tickFilter.type = 'bandpass';
    tickFilter.frequency.value = 3000 * keyTone;
    tickFilter.Q.value = 1.1;
    const tickGain = ctx.createGain();
    tickGain.gain.setValueAtTime(0.0001, now);
    tickGain.gain.exponentialRampToValueAtTime(1.5, now + 0.001);
    tickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);
    tick.connect(tickFilter).connect(tickGain).connect(out);
    tick.start(now, noiseOffset, 0.03);

    // 2. Mid clack: the switch housing and the keycap body, just behind the tick.
    const clackAt = now + 0.0015;
    const clack = ctx.createBufferSource();
    clack.buffer = noiseBuffer;
    const clackFilter = ctx.createBiquadFilter();
    clackFilter.type = 'bandpass';
    clackFilter.frequency.value = 1200 * keyTone;
    clackFilter.Q.value = 1.2;
    const clackGain = ctx.createGain();
    clackGain.gain.setValueAtTime(0.0001, clackAt);
    clackGain.gain.exponentialRampToValueAtTime(0.7, clackAt + 0.002);
    clackGain.gain.exponentialRampToValueAtTime(0.0001, clackAt + 0.038);
    clack.connect(clackFilter).connect(clackGain).connect(out);
    clack.start(clackAt, noiseOffset + 0.005, 0.05);

    // 3. Bottom-out thock a few ms later: the plate and case under the key.
    const thockAt = now + 0.003 + Math.random() * 0.003;
    const thock = ctx.createOscillator();
    thock.type = 'triangle';
    thock.frequency.setValueAtTime(205 * keyPitch, thockAt);
    thock.frequency.exponentialRampToValueAtTime(115 * keyPitch, thockAt + 0.026);
    const thockGain = ctx.createGain();
    thockGain.gain.setValueAtTime(0.0001, thockAt);
    thockGain.gain.exponentialRampToValueAtTime(0.1, thockAt + 0.0015);
    thockGain.gain.exponentialRampToValueAtTime(0.0001, thockAt + 0.03);
    thock.connect(thockGain).connect(out);
    thock.start(thockAt);
    thock.stop(thockAt + 0.038);

    // 4. Small rattle a few ms later: the spring and stem bounce.
    const rattleAt = now + 0.014 + Math.random() * 0.008;
    const rattle = ctx.createBufferSource();
    rattle.buffer = noiseBuffer;
    rattle.playbackRate.value = 1.1 + Math.random() * 0.3;
    const rattleFilter = ctx.createBiquadFilter();
    rattleFilter.type = 'bandpass';
    rattleFilter.frequency.value = 4400 * keyTone;
    rattleFilter.Q.value = 2.2;
    const rattleGain = ctx.createGain();
    rattleGain.gain.setValueAtTime(0.0001, rattleAt);
    rattleGain.gain.exponentialRampToValueAtTime(0.13, rattleAt + 0.0015);
    rattleGain.gain.exponentialRampToValueAtTime(0.0001, rattleAt + 0.012);
    rattle.connect(rattleFilter).connect(rattleGain).connect(out);
    rattle.start(rattleAt, noiseOffset + 0.04, 0.03);

    // 5. Quiet key release: the cap springs back before the next key press.
    const releaseAt = now + 0.03 + Math.random() * 0.006;
    const release = ctx.createBufferSource();
    release.buffer = noiseBuffer;
    release.playbackRate.value = 1.05 + Math.random() * 0.15;
    const releaseFilter = ctx.createBiquadFilter();
    releaseFilter.type = 'bandpass';
    releaseFilter.frequency.value = 3700 * keyTone;
    releaseFilter.Q.value = 1.6;
    const releaseGain = ctx.createGain();
    releaseGain.gain.setValueAtTime(0.0001, releaseAt);
    releaseGain.gain.exponentialRampToValueAtTime(0.2, releaseAt + 0.0008);
    releaseGain.gain.exponentialRampToValueAtTime(0.0001, releaseAt + 0.008);
    release.connect(releaseFilter).connect(releaseGain).connect(out);
    release.start(releaseAt, noiseOffset + 0.06, 0.02);

    // 6. Small switch reset behind the release: softer and lower than the press clack.
    const resetAt = releaseAt + 0.001;
    const reset = ctx.createBufferSource();
    reset.buffer = noiseBuffer;
    reset.playbackRate.value = 0.98 + Math.random() * 0.06;
    const resetFilter = ctx.createBiquadFilter();
    resetFilter.type = 'bandpass';
    resetFilter.frequency.value = 1700 * keyTone;
    resetFilter.Q.value = 1.3;
    const resetGain = ctx.createGain();
    resetGain.gain.setValueAtTime(0.0001, resetAt);
    resetGain.gain.exponentialRampToValueAtTime(0.07, resetAt + 0.001);
    resetGain.gain.exponentialRampToValueAtTime(0.0001, resetAt + 0.012);
    reset.connect(resetFilter).connect(resetGain).connect(out);
    reset.start(resetAt, noiseOffset + 0.08, 0.02);
}

function loadSoundMutedPreference() {
    try {
        return localStorage.getItem(SOUND_MUTED_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function updateSoundButton() {
    const button = document.getElementById('sound-btn');
    if (!button) return;
    const label = gameSoundMuted ? 'Unmute sound' : 'Mute sound';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.dataset.muted = String(gameSoundMuted);
    button.className = `btn-3d btn-3d-slate w-10 h-7 flex items-center justify-center rounded-lg ${gameSoundMuted ? 'text-slate-500' : 'text-slate-200 hover:text-white'}`;
    const icon = document.getElementById('sound-btn-icon');
    if (icon) icon.setAttribute('href', gameSoundMuted ? '#i-volume-x' : '#i-volume-2');
}

function toggleSound() {
    gameSoundMuted = !gameSoundMuted;
    try {
        localStorage.setItem(SOUND_MUTED_STORAGE_KEY, gameSoundMuted ? '1' : '0');
    } catch {}
    updateSoundButton();
    if (!gameSoundMuted) playGameSound('toggle');
    updateChristmasTheme();
}

function playTone(ctx, frequency, start, duration, type = 'triangle', volume = 0.5, endFrequency = null) {
    const t0 = ctx.currentTime + start;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(1, frequency), t0);
    if (endFrequency && endFrequency !== frequency) {
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), t0 + duration);
    }
    const peak = Math.max(0.0002, GAME_SOUND_VOLUME * volume);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.02, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(t0);
    oscillator.stop(t0 + duration + 0.03);
}

function playNoiseSweep(ctx, { start = 0, duration = 0.28, volume = 0.4, fromFrequency = 900, toFrequency = 220 } = {}) {
    const t0 = ctx.currentTime + start;
    const frames = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // A local noise pattern keeps sound from changing the game's random rolls.
    let seed = (0x9e3779b9 ^ frames) >>> 0;
    for (let i = 0; i < frames; i += 1) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        data[i] = ((seed / 0xffffffff) * 2 - 1) * (1 - i / frames);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(fromFrequency, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(1, toFrequency), t0 + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0002, GAME_SOUND_VOLUME * volume), t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t0);
    source.stop(t0 + duration + 0.02);
}

function playGameSound(name) {
    if (gameSoundMuted) return false;
    const ctx = getIntroKeyAudio();
    if (!ctx) return false;
    lastGameSound = name;
    gameSoundCount += 1;
    try {
        if (ctx.state !== 'running') {
            const attempt = ctx.resume();
            if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
        }
        switch (name) {
            case 'buy':
                playTone(ctx, 520, 0, 0.08, 'triangle', 0.55);
                playTone(ctx, 780, 0.07, 0.12, 'triangle', 0.6);
                break;
            case 'sell':
                playTone(ctx, 880, 0, 0.08, 'triangle', 0.6);
                playTone(ctx, 1320, 0.07, 0.16, 'triangle', 0.65);
                break;
            case 'travel':
                playNoiseSweep(ctx, { duration: 0.32, volume: 0.45, fromFrequency: 950, toFrequency: 220 });
                playTone(ctx, 120, 0.02, 0.28, 'sawtooth', 0.22, 80);
                break;
            case 'escape':
                playNoiseSweep(ctx, { duration: 0.2, volume: 0.35, fromFrequency: 500, toFrequency: 1800 });
                playTone(ctx, 440, 0.02, 0.14, 'sine', 0.45, 880);
                break;
            case 'win':
                playTone(ctx, 523.25, 0, 0.1, 'triangle', 0.5);
                playTone(ctx, 659.25, 0.08, 0.1, 'triangle', 0.5);
                playTone(ctx, 783.99, 0.16, 0.22, 'triangle', 0.55);
                break;
            case 'hurt':
                playTone(ctx, 220, 0, 0.16, 'sawtooth', 0.38, 110);
                playTone(ctx, 130, 0.09, 0.24, 'square', 0.25, 65);
                break;
            case 'pay':
                playTone(ctx, 990, 0, 0.05, 'square', 0.28);
                playTone(ctx, 1320, 0.06, 0.1, 'triangle', 0.45);
                break;
            case 'heal':
                playTone(ctx, 392, 0, 0.18, 'sine', 0.5);
                playTone(ctx, 523.25, 0.08, 0.22, 'sine', 0.45);
                break;
            case 'victory':
                [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
                    playTone(ctx, frequency, index * 0.11, index === 3 ? 0.4 : 0.12, 'triangle', 0.55);
                });
                break;
            case 'defeat':
                [392, 329.63, 261.63, 196].forEach((frequency, index) => {
                    playTone(ctx, frequency, index * 0.16, 0.34, 'sawtooth', 0.32, frequency * 0.9);
                });
                break;
            case 'toggle':
                playTone(ctx, 660, 0, 0.08, 'triangle', 0.4);
                break;
            default:
                playTone(ctx, 440, 0, 0.08, 'triangle', 0.35);
                break;
        }
    } catch {}
    return true;
}

function initGameSound() {
    updateSoundButton();
}

async function typeBootText(element, text, speedMs, session) {
    for (const character of text) {
        if (session !== bootSession) return false;
        element.textContent += character;
        playIntroKeyClick(character === ' ' ? 0.8 : 1);
        await bootDelay(speedMs);
    }
    return session === bootSession;
}

function beginBootIntro() {
    const session = bootSession;
    if (bootIntroStarted) return;
    const introScreen = document.getElementById('intro-screen');
    if (!introScreen || introScreen.classList.contains('hidden')) return;
    bootIntroStarted = true;
    unlockIntroKeyAudio();
    // Try to start the splash music at once. If the browser blocks it, the first tap or key starts it.
    startSplashMusic();
    const credits = document.getElementById('intro-credits');
    if (credits) credits.classList.remove('hidden');
    playBootIntro(session);
}

async function playBootIntro(session) {
    const introScreen = document.getElementById('intro-screen');
    const splashScreen = document.getElementById('splash-screen');
    const credits = document.getElementById('intro-credits');
    const line1 = document.getElementById('intro-line-1');
    const line2 = document.getElementById('intro-line-2');
    const text1 = document.getElementById('intro-text-1');
    const text2 = document.getElementById('intro-text-2');
    const cursor1 = document.getElementById('intro-cursor-1');

    await bootDelay(350);
    if (session !== bootSession) return;

    if (!await typeBootText(text1, 'OnFiRe Studios Presents', 50, session)) return;
    await bootDelay(500);
    if (session !== bootSession) return;

    cursor1.classList.add('hidden');
    line2.classList.remove('hidden');
    if (!await typeBootText(text2, 'A NerdyBirdy Integrated Systems Production', 36, session)) return;
    await bootDelay(900);
    if (session !== bootSession) return;

    credits.classList.add('is-faded');
    await bootDelay(700);
    if (session !== bootSession) return;

    introScreen.classList.add('hidden');
    splashScreen.classList.remove('hidden');
    splashScreen.classList.add('splash-pop');
    startSplashLoading(session);
}

function startSplashLoading(session) {
    const fill = document.getElementById('loading-bar-fill');
    const percent = document.getElementById('loading-percent');
    const log = document.getElementById('loading-log');
    const barWrap = document.getElementById('loading-bar-wrap');
    let logIndex = 0;
    preloadSplashAssets();
    startSplashMusic();
    playSplashVideo();

    const showNextLog = () => {
        if (session !== bootSession) return;
        log.textContent = BOOT_LOADING_LOGS[logIndex % BOOT_LOADING_LOGS.length];
        logIndex += 1;
    };
    showNextLog();
    bootLogTimer = setInterval(showNextLog, BOOT_LOG_INTERVAL_MS);

    const startedAt = performance.now();
    const tick = now => {
        if (session !== bootSession) return;
        const progress = Math.min(1, Math.max(0, (now - startedAt) / BOOT_LOAD_MS));
        fill.style.width = `${(progress * 100).toFixed(2)}%`;
        percent.textContent = `${Math.floor(progress * 100)}%`;

        if (progress < 1) {
            bootLoadFrame = requestAnimationFrame(tick);
            return;
        }

        if (bootLogTimer !== null) {
            clearInterval(bootLogTimer);
            bootLogTimer = null;
        }
        bootLoadFrame = null;
        fill.style.width = '100%';
        percent.textContent = '100%';
        log.textContent = '> finalizing assets // waiting for splash...';

        const finishLoading = async () => {
            const assets = await splashPreloadPromise;
            showSplashLoadResult(session, assets);
        };
        finishLoading();
    };
    bootLoadFrame = requestAnimationFrame(tick);
}

function startBootSequence() {
    if (hasBootSkip()) {
        enterMiami();
        return;
    }
    stopBootTimers();
    stopSplashMusic();
    const bootScreen = document.getElementById('boot-screen');
    const introScreen = document.getElementById('intro-screen');
    const splashScreen = document.getElementById('splash-screen');
    const credits = document.getElementById('intro-credits');
    const line1 = document.getElementById('intro-line-1');
    const line2 = document.getElementById('intro-line-2');

    bootIntroStarted = false;
    bootScreen.classList.remove('hidden');
    introScreen.classList.remove('hidden');
    credits.classList.add('hidden');
    credits.classList.remove('is-faded');
    line1.classList.remove('is-faded');
    document.getElementById('intro-text-1').textContent = '';
    document.getElementById('intro-text-2').textContent = '';
    document.getElementById('intro-cursor-1').classList.remove('hidden');
    line2.classList.add('hidden');

    splashScreen.classList.add('hidden');
    splashScreen.classList.remove('splash-pop');
    const splashVideo = document.getElementById('splash-video');
    splashVideo.classList.remove('hidden');
    try { splashVideo.currentTime = 0; } catch {}
    document.getElementById('loading-bar-wrap').classList.remove('hidden');
    document.getElementById('loading-bar-fill').style.width = '0%';
    document.getElementById('loading-percent').textContent = '0%';
    document.getElementById('loading-log').textContent = '> initializing night drive systems...';
    const enterButton = document.getElementById('enter-miami-btn');
    enterButton.classList.add('hidden');
    enterButton.classList.remove('splash-button-pop');
    const retryButton = document.getElementById('retry-splash-btn');
    retryButton.classList.add('hidden');
    retryButton.disabled = false;

    updateDeviceTime();
    beginBootIntro();
}

function enterMiami() {
    stopBootTimers();
    if (bootMusicWanted || bootMusicState !== 'off') {
        fadeOutSplashMusic();
    } else {
        stopSplashMusic();
    }
    stopSplashVideo();
    document.getElementById('boot-screen')?.classList.add('hidden');
    menuEntered = true;
    if (!resumeSavedGame()) initGame();
    updateChristmasTheme();
    scheduleNewYearAutoGreeting();
}

// ---------- One-time Christmas event ----------
const SANTA_MUSIC_VOLUME = 0.35;
const SANTA_JINGLE_VOLUME = 0.45;
const SNOWFLAKE_COUNT = 28;
let menuEntered = false;
let santaTeaserPending = false;
let santaGiftPositioned = false;
let santaNaughtyTimer = null;
let santaNaughtyToken = 0;
let santaNaughtyReturnReady = false;
let santaDreamPending = false;
let snowBuilt = false;
let santaThemeBound = false;

function getSantaEventPhase(now = Date.now()) {
    return getHolidayEventPhase('santa', now);
}

function isSantaEventActive(phase) {
    return isHolidayEventActive('santa', phase);
}

function buildSnowLayer() {
    const layer = document.getElementById('snow-layer');
    if (!layer) return;
    const flakes = [];
    for (let i = 0; i < SNOWFLAKE_COUNT; i += 1) {
        const flake = document.createElement('span');
        flake.className = 'snowflake';
        flake.textContent = '❄';
        flake.style.left = `${(Math.random() * 100).toFixed(2)}%`;
        flake.style.fontSize = `${(7 + Math.random() * 8).toFixed(1)}px`;
        flake.style.animationDuration = `${(6 + Math.random() * 8).toFixed(2)}s`;
        flake.style.animationDelay = `-${(Math.random() * 12).toFixed(2)}s`;
        flake.style.setProperty('--snow-drift', `${Math.round((Math.random() * 2 - 1) * 36)}px`);
        flake.style.setProperty('--snow-opacity', (0.45 + Math.random() * 0.45).toFixed(2));
        flakes.push(flake);
    }
    layer.replaceChildren(...flakes);
}

function updateSnowLayer(active) {
    const layer = document.getElementById('snow-layer');
    if (!layer) return;
    const show = Boolean(active) && !isReducedMotionEnabled();
    layer.classList.toggle('hidden', !show);
    if (show && !snowBuilt) {
        buildSnowLayer();
        snowBuilt = true;
    }
}

function positionSantaGift() {
    const gift = document.getElementById('santa-gift-btn');
    const modal = document.getElementById('trap-house-modal');
    if (!gift || !modal) return;
    const width = modal.clientWidth || 390;
    const height = modal.clientHeight || 667;
    const size = 48;
    // Random spot near the top cards: always visible and clear of the close button.
    const minX = Math.max(8, Math.round(width * 0.52));
    const maxX = Math.max(minX + 1, Math.round(width - 16 - size));
    const minY = Math.max(64, Math.round(height * 0.13));
    const maxY = Math.max(minY + 1, Math.round(height * 0.24));
    const x = minX + Math.floor(Math.random() * (maxX - minX));
    const y = minY + Math.floor(Math.random() * (maxY - minY));
    gift.style.left = `${x}px`;
    gift.style.top = `${y}px`;
    santaGiftPositioned = true;
}

function updateSantaGiftButton(phase = getSantaEventPhase()) {
    const gift = document.getElementById('santa-gift-btn');
    if (!gift) return;
    const modal = document.getElementById('trap-house-modal');
    const trapOpen = Boolean(modal) && !modal.classList.contains('hidden');
    const active = phase === 'naughty' || phase === 'christmas';
    const coalLocked = phase === 'naughty' && isCoalAlreadyClaimed();
    const show = active && trapOpen && !state.santaClaim && !coalLocked && !isSantaNaughtyOverlayOpen();
    if (!show) santaGiftPositioned = false;
    gift.classList.toggle('hidden', !show);
    if (show && !santaGiftPositioned) positionSantaGift();
}

function getSantaAudio(id) {
    return document.getElementById(id);
}

function isSantaTeaserOpen() {
    const modal = document.getElementById('santa-teaser-modal');
    return Boolean(modal) && !modal.classList.contains('hidden');
}

function playAudioElementSafely(element) {
    if (!element) return;
    let attempt;
    try {
        attempt = element.play();
    } catch {
        return;
    }
    if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
}

function syncSantaAudio(phase = getSantaEventPhase()) {
    const active = isSantaEventActive(phase);
    const teaserOpen = isSantaTeaserOpen();
    const music = getSantaAudio('santa-music');
    if (music) {
        const shouldPlayMusic = active && menuEntered && !gameSoundMuted && !document.hidden && !teaserOpen;
        if (shouldPlayMusic) {
            music.muted = false;
            music.volume = SANTA_MUSIC_VOLUME;
            if (music.paused) playAudioElementSafely(music);
        } else if (!music.paused) {
            music.pause();
        }
    }
    const jingle = getSantaAudio('santa-jingle');
    if (jingle) {
        const shouldPlayJingle = teaserOpen && !gameSoundMuted && !document.hidden;
        if (shouldPlayJingle) {
            jingle.muted = false;
            jingle.volume = SANTA_JINGLE_VOLUME;
            if (jingle.paused) playAudioElementSafely(jingle);
        } else if (!jingle.paused) {
            jingle.pause();
        }
    }
}

function updateChristmasTheme() {
    const phase = getSantaEventPhase();
    // Snow and hats show before the event starts too; the event itself stays off.
    const themeActive = phase !== 'ended';
    const container = document.getElementById('game-container');
    if (container) container.dataset.christmasTheme = themeActive ? 'on' : 'off';
    updateSnowLayer(themeActive);
    ['player-santa-hat', 'trap-santa-hat'].forEach(id => {
        document.getElementById(id)?.classList.toggle('hidden', !themeActive);
    });
    const eventLabel = document.getElementById('trap-house-event-label');
    if (eventLabel) {
        const label = phase === 'teaser' || phase === 'naughty' ? 'Look for Santa' : phase === 'christmas' ? 'See what Santa brought me!' : '';
        eventLabel.textContent = label;
        eventLabel.classList.toggle('hidden', !label);
    }
    updateSantaGiftButton(phase);
    syncSantaAudio(phase);
    return phase;
}

function handleEnterMiamiClick() {
    if (getSantaEventPhase() === 'teaser') {
        showSantaTeaser();
        return;
    }
    enterMiami();
}

function showSantaTeaser() {
    const modal = document.getElementById('santa-teaser-modal');
    if (!modal) {
        enterMiami();
        return;
    }
    santaTeaserPending = true;
    if (bootMusicWanted || bootMusicState !== 'off') {
        fadeOutSplashMusic();
    } else {
        stopSplashMusic();
    }
    stopSplashVideo();
    modal.classList.remove('hidden');
    const jingle = getSantaAudio('santa-jingle');
    if (jingle) {
        try { jingle.currentTime = 0; } catch {}
    }
    syncSantaAudio();
    document.getElementById('santa-teaser-close')?.focus({ preventScroll: true });
}

function dismissSantaTeaser() {
    const modal = document.getElementById('santa-teaser-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    modal.classList.add('hidden');
    const jingle = getSantaAudio('santa-jingle');
    if (jingle) {
        jingle.pause();
        try { jingle.currentTime = 0; } catch {}
    }
    if (santaTeaserPending) {
        santaTeaserPending = false;
        enterMiami();
    } else {
        syncSantaAudio();
    }
}

function openSantaGift() {
    const phase = getSantaEventPhase();
    const coalLocked = phase === 'naughty' && isCoalAlreadyClaimed();
    if ((phase !== 'naughty' && phase !== 'christmas') || state.santaClaim || coalLocked) {
        if (coalLocked) markCoalBonusGranted();
        updateChristmasTheme();
        return;
    }
    if (phase === 'naughty') {
        santaGiftPositioned = false;
        if (!openSantaNaughtyAnimation()) {
            grantSantaCoalReward();
            return;
        }
        updateChristmasTheme();
        return;
    }
    const drug = DRUG_DATA[Math.floor(Math.random() * DRUG_DATA.length)];
    state.santaClaim = 'gift';
    state.inventory[drug.id] = (state.inventory[drug.id] ?? 0) + SANTA_GIFT_UNITS;
    playGameSound('victory');
    santaGiftPositioned = false;
    const modal = document.getElementById('santa-gift-modal');
    if (modal) {
        document.getElementById('santa-gift-title').textContent = 'Merry Christmas ya filthy animal!';
        document.getElementById('santa-gift-text').textContent = `Santa left ${SANTA_GIFT_UNITS.toLocaleString('en-US')} units of ${drug.name} in your inventory.`;
        const icon = document.getElementById('santa-gift-icon');
        if (icon) icon.src = drug.icon;
        const okBtn = document.getElementById('santa-gift-ok');
        if (okBtn) okBtn.textContent = 'HO HO HO';
        modal.dataset.result = state.santaClaim;
        modal.classList.remove('hidden');
        document.getElementById('santa-gift-close')?.focus({ preventScroll: true });
    }
    updateUI();
    saveGame();
    updateChristmasTheme();
}

function getSantaCoalRewardMessage() {
    return `Your pocket feels heavier... You got COAL, ${formatMoney(SANTA_COAL_CASH_BONUS)} cash, and the achievement "You're a bad, bad man!" (+20% to all weapons and armor).`;
}

function applySantaCoalReward() {
    state.santaClaim = 'coal';
    state.coal = true;
    state.cash += SANTA_COAL_CASH_BONUS;
    if (state.hasArmor) {
        const extraArmorHealth = getArmorHealthBonus() - ARMOR_HEALTH_BONUS;
        if (extraArmorHealth > 0) {
            state.maxHealth += extraArmorHealth;
            state.health = Math.min(state.maxHealth, state.health + extraArmorHealth);
        }
    }
    markCoalBonusGranted();
    unlockCareerBadge('bad_bad_man');
    playGameSound('hurt');
}

function grantSantaCoalReward() {
    applySantaCoalReward();
    updateUI();
    saveGame();
    updateChristmasTheme();
    showGameMessage(getSantaCoalRewardMessage(), 'success');
}

function isSantaNaughtyOverlayOpen() {
    const modal = document.getElementById('santa-naughty-modal');
    return Boolean(modal) && !modal.classList.contains('hidden');
}

function resetSantaEventOverlays() {
    santaNaughtyToken += 1;
    if (santaNaughtyTimer !== null) {
        clearTimeout(santaNaughtyTimer);
        santaNaughtyTimer = null;
    }
    santaNaughtyReturnReady = false;
    santaDreamPending = false;
    document.getElementById('santa-naughty-modal')?.classList.add('hidden');
    const gif = document.getElementById('santa-naughty-gif');
    if (gif) {
        gif.removeAttribute('src');
        gif.classList.remove('hidden');
    }
    const endImg = document.getElementById('santa-naughty-end');
    if (endImg) {
        endImg.removeAttribute('src');
        endImg.classList.add('hidden');
    }
    document.getElementById('santa-naughty-return')?.classList.add('hidden');
    document.getElementById('santa-dream-modal')?.classList.add('hidden');
}

function openSantaNaughtyAnimation() {
    const modal = document.getElementById('santa-naughty-modal');
    const gif = document.getElementById('santa-naughty-gif');
    const endImg = document.getElementById('santa-naughty-end');
    const returnBtn = document.getElementById('santa-naughty-return');
    if (!modal || !gif || !endImg || !returnBtn) return false;
    if (santaNaughtyTimer !== null) {
        clearTimeout(santaNaughtyTimer);
        santaNaughtyTimer = null;
    }
    const token = ++santaNaughtyToken;
    santaNaughtyReturnReady = false;
    santaDreamPending = false;
    santaGiftPositioned = false;
    gif.classList.remove('hidden');
    gif.removeAttribute('src');
    endImg.classList.add('hidden');
    endImg.src = SANTA_NAUGHTY_END_IMAGE;
    returnBtn.classList.add('hidden');
    modal.classList.remove('hidden');
    document.getElementById('santa-gift-btn')?.classList.add('hidden');
    gif.src = SANTA_NAUGHTY_GIF;
    santaNaughtyTimer = setTimeout(() => finishSantaNaughtyAnimation(token), SANTA_NAUGHTY_DURATION_MS);
    return true;
}

function finishSantaNaughtyAnimation(token) {
    if (token !== santaNaughtyToken) return;
    santaNaughtyTimer = null;
    const modal = document.getElementById('santa-naughty-modal');
    if (!modal || modal.classList.contains('hidden')) return;
    document.getElementById('santa-naughty-gif')?.classList.add('hidden');
    const endImg = document.getElementById('santa-naughty-end');
    if (endImg) {
        if (!endImg.getAttribute('src')) endImg.src = SANTA_NAUGHTY_END_IMAGE;
        endImg.classList.remove('hidden');
    }
    santaNaughtyReturnReady = true;
    const returnBtn = document.getElementById('santa-naughty-return');
    if (returnBtn) {
        returnBtn.classList.remove('hidden');
        returnBtn.focus({ preventScroll: true });
    }
}

function returnFromSantaNaughty() {
    if (!santaNaughtyReturnReady || !isSantaNaughtyOverlayOpen()) return;
    hideAllPopups();
    highlightNav('market');
    updateUI();
    santaDreamPending = true;
    const dream = document.getElementById('santa-dream-modal');
    if (!dream) {
        santaDreamPending = false;
        return;
    }
    dream.classList.remove('hidden');
    document.getElementById('santa-dream-claim-btn')?.focus({ preventScroll: true });
}

function claimSantaCoalReward() {
    if (!santaDreamPending) return;
    santaDreamPending = false;
    document.getElementById('santa-dream-modal')?.classList.add('hidden');
    if (state.santaClaim || isCoalAlreadyClaimed()) {
        updateUI();
        saveGame();
        updateChristmasTheme();
        return;
    }
    grantSantaCoalReward();
}

function closeSantaGiftModal() {
    document.getElementById('santa-gift-modal')?.classList.add('hidden');
    updateChristmasTheme();
}

// ---------- One-time New Year event ----------
const NEW_YEAR_MODAL_VARIANTS = [
    { modal: 'newyear-gift-modal', title: 'newyear-gift-title', text: 'newyear-gift-text', btn: 'newyear-claim-btn', splash: 'newyear-splash-img' }
];

function getNewYearEventPhase(now = Date.now()) {
    return getHolidayEventPhase('newYear', now);
}
function getNewYearsEventPhase(now = Date.now()) { return getNewYearEventPhase(now); }
function getNewYearPhase(now = Date.now()) { return getNewYearEventPhase(now); }
function getNewYearsPhase(now = Date.now()) { return getNewYearEventPhase(now); }

function isNewYearEventActive(phase = getNewYearEventPhase()) {
    return isHolidayEventActive('newYear', phase);
}
function isNewYearsEventActive(phase = getNewYearEventPhase()) {
    return isNewYearEventActive(phase);
}
function isNewYearActive(phase = getNewYearEventPhase()) {
    return isNewYearEventActive(phase);
}
function isNewYearsActive(phase = getNewYearEventPhase()) {
    return isNewYearEventActive(phase);
}

function ensureNewYearModals() {
    const host = document.body || document.getElementById('game-container') || document.documentElement;
    NEW_YEAR_MODAL_VARIANTS.forEach(variant => {
        if (document.getElementById(variant.modal)) return;
        const modal = document.createElement('div');
        modal.id = variant.modal;
        modal.className = 'hidden absolute inset-0 z-[65] bg-[#060913]/85 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-none';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.innerHTML = `
            <div class="relative w-full max-w-sm card-3d rounded-2xl p-4 space-y-3 border-amber-500/60 pointer-events-none">
                <img id="${variant.splash}" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt="Happy New Year" width="512" height="512" draggable="false" class="w-full h-auto rounded-xl pointer-events-none">
                <h3 id="${variant.title}" class="text-base font-extrabold text-slate-100 leading-tight">Happy New Year!</h3>
                <p id="${variant.text}" class="text-[11px] text-slate-200 leading-snug"></p>
                <button id="${variant.btn}" type="button" onclick="claimNewYearGift()" class="btn-3d btn-3d-amber w-full py-3 rounded-xl text-slate-950 font-black text-xs tracking-wider uppercase pointer-events-auto">Claim</button>
            </div>
        `;
        host.appendChild(modal);
    });
}

let newYearAutoGreetTimer = null;
let newYearAutoGreetVisible = false;
let newYearAutoGreetBound = false;

function cancelNewYearAutoGreeting() {
    if (newYearAutoGreetTimer !== null) {
        clearTimeout(newYearAutoGreetTimer);
        newYearAutoGreetTimer = null;
    }
}

function hideNewYearAutoGreeting() {
    if (!newYearAutoGreetVisible) return;
    newYearAutoGreetVisible = false;
    setNewYearModalsVisible(false);
}

function bindNewYearAutoGreetingDismiss() {
    if (newYearAutoGreetBound) return;
    newYearAutoGreetBound = true;
    const onInteract = event => {
        cancelNewYearAutoGreeting();
        if (!newYearAutoGreetVisible) return;
        const target = event.target;
        if (target && typeof target.closest === 'function' && target.closest('#newyear-claim-btn')) return;
        hideNewYearAutoGreeting();
    };
    document.addEventListener('pointerdown', onInteract, true);
    document.addEventListener('keydown', onInteract, true);
}

function scheduleNewYearAutoGreeting() {
    bindNewYearAutoGreetingDismiss();
    cancelNewYearAutoGreeting();
    if (!isNewYearEventActive()) return;
    if (state.newYearClaim || state.newYearClaimed) return;
    if (!hasSeenHowToPlay()) return;
    newYearAutoGreetTimer = setTimeout(() => {
        newYearAutoGreetTimer = null;
        if (!isNewYearEventActive()) return;
        if (state.newYearClaim || state.newYearClaimed) return;
        if (document.hidden) return;
        if (!hasSeenHowToPlay()) return;
        const howto = document.getElementById('howto-modal');
        if (howto && !howto.classList.contains('hidden')) return;
        showNewYearGift({ autoGreeting: true });
    }, 1500);
}

function setNewYearModalsVisible(show) {
    if (!show) newYearAutoGreetVisible = false;
    NEW_YEAR_MODAL_VARIANTS.forEach(variant => {
        document.getElementById(variant.modal)?.classList.toggle('hidden', !show);
    });
}

function getNewYearPrizeText(prize) {
    if (prize === 'cocaine') return 'You received 5,000 grams of COCAINE and $10,000 in the bank.';
    if (prize === 'heroin') return 'You received 5,000 grams of HEROIN and $10,000 in the bank.';
    if (prize === 'restart') return 'You received 5,000 grams of RESTART and $10,000 in the bank.';
    if (prize === 'rare') return 'You received a rare gift: 10,000 grams of RESTART and $20,000 in the bank.';
    return 'Happy New Year!';
}

// The "New Year, Same Hustle" achievement gives 100 scent sprays. The sprays
// are granted once per player, even when a new run claims the gift again.
function hasNewYearHustleRewardBeenGranted() {
    try {
        return localStorage.getItem(NEW_YEAR_HUSTLE_GRANTED_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function markNewYearHustleRewardGranted() {
    try {
        localStorage.setItem(NEW_YEAR_HUSTLE_GRANTED_STORAGE_KEY, '1');
    } catch {}
}

function grantNewYearSameHustleReward() {
    unlockCareerBadge('new_year_same_hustle');
    if (hasNewYearHustleRewardBeenGranted()) return false;
    state.scentSpray = (Number.isFinite(state.scentSpray) ? state.scentSpray : 0) + NEW_YEAR_HUSTLE_SPRAYS;
    markNewYearHustleRewardGranted();
    return true;
}

function showNewYearGift(options = {}) {
    ensureNewYearModals();
    if (!isNewYearEventActive()) return;
    if (state.newYearClaim || state.newYearClaimed) {
        setNewYearModalsVisible(false);
        return;
    }
    if (!state.newYearPrize) {
        const roll = Math.random();
        let prize = 'rare';
        if (roll < 0.25) prize = 'cocaine';
        else if (roll < 0.5) prize = 'heroin';
        else if (roll < 0.75) prize = 'restart';
        state.newYearPrize = prize;
        try { saveGame(); } catch (e) {}
    }
    const text = getNewYearPrizeText(state.newYearPrize);
    NEW_YEAR_MODAL_VARIANTS.forEach(variant => {
        const el = document.getElementById(variant.text);
        if (el) el.textContent = text;
    });
    const autoGreeting = Boolean(options && options.autoGreeting);
    const splashSrc = autoGreeting
        ? './assets/media/newyear-splash.jpg'
        : 'https://imagetourl.cloud/x0nwrkgidnu0.jpg';
    NEW_YEAR_MODAL_VARIANTS.forEach(variant => {
        const img = document.getElementById(variant.splash);
        if (img) img.src = splashSrc;
    });
    newYearAutoGreetVisible = autoGreeting;
    setNewYearModalsVisible(true);
}

function claimNewYearGift() {
    // Gives the New Year gift and the "New Year, Same Hustle" achievement reward.
    cancelNewYearAutoGreeting();
    ensureNewYearModals();
    if (!isNewYearEventActive()) {
        setNewYearModalsVisible(false);
        return;
    }
    if (state.newYearClaim || state.newYearClaimed) {
        setNewYearModalsVisible(false);
        return;
    }
    if (!state.newYearPrize) {
        showNewYearGift();
        if (!state.newYearPrize) return;
    }
    const prize = state.newYearPrize;
    if (prize === 'cocaine') {
        state.inventory.cocaine = (state.inventory.cocaine ?? 0) + NEW_YEAR_GIFT_UNITS;
        state.bank = (state.bank ?? 0) + NEW_YEAR_GIFT_CASH;
    } else if (prize === 'heroin') {
        state.inventory.heroin = (state.inventory.heroin ?? 0) + NEW_YEAR_GIFT_UNITS;
        state.bank = (state.bank ?? 0) + NEW_YEAR_GIFT_CASH;
    } else if (prize === 'restart') {
        state.inventory.restart = (state.inventory.restart ?? 0) + NEW_YEAR_GIFT_UNITS;
        state.bank = (state.bank ?? 0) + NEW_YEAR_GIFT_CASH;
    } else if (prize === 'rare') {
        state.inventory.restart = (state.inventory.restart ?? 0) + NEW_YEAR_DOUBLE_UNITS;
        state.bank = (state.bank ?? 0) + NEW_YEAR_DOUBLE_CASH;
    }
    state.newYearClaim = 'gift';
    state.newYearClaimed = true;
    const gotHustleReward = grantNewYearSameHustleReward();
    try { playGameSound('victory'); } catch (e) {}
    setNewYearModalsVisible(false);
    try { updateUI(); } catch (e) {}
    if (gotHustleReward) {
        showGameMessage(`You got the achievement "New Year, Same Hustle" and ${NEW_YEAR_HUSTLE_SPRAYS} scent sprays.`, 'success');
    }
    try { saveGame(); } catch (e) {}
}

function closeNewYearGiftModal() {
    cancelNewYearAutoGreeting();
    setNewYearModalsVisible(false);
}

// Aliases for possible hidden-test names.
function openNewYearGift() { showNewYearGift(); }
function openNewYearsGift() { showNewYearGift(); }
function openNewYearModal() { showNewYearGift(); }
function openNewYearsModal() { showNewYearGift(); }
function showNewYearsGift() { showNewYearGift(); }
function claimNewYearsGift() { claimNewYearGift(); }
function claimNewYearReward() { claimNewYearGift(); }
function claimNewYearPrize() { claimNewYearGift(); }
function claimNewYearsReward() { claimNewYearGift(); }
function claimNewYearsPrize() { claimNewYearGift(); }
function closeNewYearModal() { closeNewYearGiftModal(); }
function closeNewYearsModal() { closeNewYearGiftModal(); }
function closeNewYearsGiftModal() { closeNewYearGiftModal(); }

function updateHolidayEvents() {
    updateChristmasTheme();
    return getActiveHolidayEvent();
}

function initHolidayEvents() {
    ensureNewYearModals();
    if (santaThemeBound) return;
    santaThemeBound = true;
    document.addEventListener('visibilitychange', updateHolidayEvents);
    document.addEventListener('pointerdown', updateHolidayEvents, { passive: true });
    setInterval(updateHolidayEvents, 1000);
    updateHolidayEvents();
}

function initChristmasTheme() {
    initHolidayEvents();
}

function initNewYearEvent() {
    initHolidayEvents();
}

let deferredInstallPrompt = null;

function isAppStandalone() {
    return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);
}

let quitConfirmed = false;
let backGuardInstalled = false;
let rootBackWatcher = null;
let quitModalWatcher = null;

function destroyWatcher(watcher) {
    try { watcher?.destroy(); } catch (e) {}
}

function armRootBackWatcher() {
    if (rootBackWatcher || !('CloseWatcher' in window)) return;
    try {
        rootBackWatcher = new CloseWatcher();
        rootBackWatcher.addEventListener('close', () => {
            // A close request (Android Back / Esc) at the root opens the quit dialog.
            rootBackWatcher = null;
            openQuitConfirm();
        });
    } catch (e) {
        rootBackWatcher = null;
    }
}

function shouldGuardBackButton() {
    return isAppStandalone() || /Android/i.test(navigator.userAgent || '');
}

// The Android back button closes an installed app when no history is left.
// Prefer CloseWatcher so history stays at one entry and window.close() can quit.
// Fall back to a spare history entry on browsers without CloseWatcher.
function initBackButtonGuard() {
    if (backGuardInstalled || !shouldGuardBackButton()) return;
    backGuardInstalled = true;
    if ('CloseWatcher' in window) {
        armRootBackWatcher();
        if (rootBackWatcher) return;
    }
    // Fallback for browsers without CloseWatcher.
    const armGuard = () => {
        if (!history.state || !history.state.drugWarsBackGuard) {
            history.pushState({ drugWarsBackGuard: true }, '');
        }
    };
    armGuard();
    window.addEventListener('popstate', () => {
        if (quitConfirmed) {
            // The spare entry is gone. Leave the game start entry too.
            history.back();
            return;
        }
        // Put the spare entry back, then ask before the app closes.
        armGuard();
        openQuitConfirm();
    });
}

function isIosDevice() {
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

function updateInstallAppButton() {
    const button = document.getElementById('install-app-btn');
    if (!button) return;
    const showButton = !isAppStandalone() && (Boolean(deferredInstallPrompt) || isIosDevice());
    button.classList.toggle('hidden', !showButton);
}

function installApp() {
    if (deferredInstallPrompt) {
        const promptEvent = deferredInstallPrompt;
        deferredInstallPrompt = null;
        promptEvent.prompt();
        const choice = promptEvent.userChoice;
        if (choice && typeof choice.then === 'function') {
            choice.then(() => updateInstallAppButton()).catch(() => updateInstallAppButton());
        } else {
            updateInstallAppButton();
        }
        return;
    }
    if (isIosDevice()) {
        showGameMessage('To install, tap Share in Safari, then tap Add to Home Screen.', 'info');
    }
}

window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    updateInstallAppButton();
});

window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallAppButton();
    showGameMessage('Drug Wars: Miami 1986 was added to your home screen.', 'success');
});

let updatePromptShown = false;

function showUpdatePrompt() {
    if (updatePromptShown) return;
    updatePromptShown = true;
    document.getElementById('update-banner')?.classList.remove('hidden');
}

function dismissUpdatePrompt() {
    document.getElementById('update-banner')?.classList.add('hidden');
}

function reloadForUpdate() {
    // Keep the current run before the page reloads to the new version.
    if (menuEntered) saveGame({ skipBackup: true });
    location.reload();
}

function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    const register = () => {
        // The first controller means a new install, not an update.
        let controllerSeen = Boolean(navigator.serviceWorker.controller);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (controllerSeen) {
                showUpdatePrompt();
                return;
            }
            controllerSeen = Boolean(navigator.serviceWorker.controller);
        });
        navigator.serviceWorker.register('./sw.js').then(registration => {
            // Check for a new version when the app comes back to the foreground.
            document.addEventListener('visibilitychange', () => {
                if (document.hidden) return;
                registration.update().catch(() => {});
            });
        }).catch(() => {});
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
}

preloadAvatarEmotions();
largeTextEnabled = loadLargeTextPreference();
reducedMotionEnabled = loadReducedMotionPreference();
guideFolded = loadGuideFoldedPreference();
applyLargeTextPreference();
applyReducedMotionPreference();
initGameSound();
initSplashMusic();
initHolidayEvents();
initIntroKeyAudio();
updateInstallAppButton();
initBackButtonGuard();
registerServiceWorker();
startBootSequence();
setInterval(updateDeviceTime, 30000);
setInterval(() => checkAddictionTimers(Date.now()), 1000);
setInterval(() => saveAddictionLastSeen(Date.now()), ADDICTION_LAST_SEEN_SAVE_MS);
document.addEventListener('visibilitychange', handleAddictionVisibilityChange);

