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
// Each faction grants one extra benefit in its own state while Friendly
// (+20 rep or higher). The terms are shown in the faction panel and How to Play.
const FACTION_FRIENDLY_BENEFITS = {
    FL: { summary: 'Cartel protection: police bribes cost 25% less here.', bribeMult: 0.75 },
    GA: { summary: 'Cult sway: fines are 25% lower here.', fineMult: 0.75 },
    TX: { summary: 'Outlaw backup: running from police succeeds 10% more often here.', escapeBonus: 0.10 },
    AL: { summary: 'Patriot lookouts: police raids are 10% less likely here.', raidDelta: -0.10 },
    UT: { summary: 'Clan routes: shipping fees from this state are 50% lower.', shippingFeeMult: 0.5 }
};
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
const NEW_YEAR_EVENT_START_MS = Date.UTC(2027, 0, 1, 5, 0, 0); // Jan 1, 2027 12:00 AM EST
const NEW_YEAR_EVENT_END_MS = Date.UTC(2027, 0, 2, 5, 0, 0); // Jan 2, 2027 12:00 AM EST (end of Jan 1)
const NEW_YEAR_GIFT_CASH = 10000;
const NEW_YEAR_GIFT_UNITS = 5000;
const NEW_YEAR_DOUBLE_CASH = 20000;
const NEW_YEAR_DOUBLE_UNITS = 10000;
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
