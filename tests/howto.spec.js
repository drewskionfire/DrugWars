const { test, expect } = require('@playwright/test');

const HOW_TO_KEY = 'drugWarsHowToSeen';

test.beforeEach(async ({ page }) => {
  page._dialogs = [];
  page._errors = [];

  page.on('dialog', async dialog => {
    page._dialogs.push(dialog.message());
    await dialog.accept();
  });
  page.on('pageerror', error => page._errors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    if (message.type() === 'error') page._errors.push(`console: ${message.text()}`);
  });

  await page.addInitScript(() => {
    Math.random = () => 0.5;
    try {
      sessionStorage.setItem('drugWarsBootSkipped', '1');
    } catch {}
  });
});

test.afterEach(async ({ page }) => {
  expect(page._dialogs, 'unexpected browser dialog').toEqual([]);
  expect(page._errors, 'browser errors').toEqual([]);
});

test('first run shows the how-to-play panel once and Start Playing opens the game', async ({ page }) => {
  await page.goto('/');

  const modal = page.locator('#howto-modal');
  await expect(modal).toBeVisible();
  await expect(page.locator('#howto-title')).toHaveText('HOW TO PLAY');
  await expect(modal).toContainText('Your score is cash + bank - debt');
  await expect(modal).toContainText('Each trip or checkup uses 1 day.');
  await expect(modal).toContainText('Daily runs always use a ±10% price swing, no matter your respect rank.');
  await expect(modal).toContainText('You start $5,500 in debt in Classic and Daily, and $7,500 in debt in Hard.');
  await expect(modal).toContainText('Debt grows 10% each day in Classic, Hard, and Daily. In Free Play, debt does not grow.');
  await expect(modal).toContainText("Moe's loan limit starts at $25,000");
  await expect(modal).toContainText('It rises 4x when cash + bank passes $100,000');
  await expect(modal).toContainText('It rises 4x again at $1,000,000, then 4x for each extra $2,000,000');
  await expect(modal).toContainText('The limit never drops');
  await expect(modal).toContainText('You can borrow up to the limit minus your debt');
  await expect(modal).toContainText('Pay any amount you choose from the DEBT tile or the SHARK tab.');
  await expect(modal).toContainText('Deposit or withdraw any amount you choose in the BANK tab.');
  await expect(modal).toContainText('Money in the bank grows 5% each day in Classic, Hard, and Daily.');
  await expect(modal).toContainText('In Free Play, the bank pays no interest.');
  await expect(modal).toContainText('Cash in your pocket does not earn interest.');
  await expect(modal).toContainText('Your bank balance counts toward your final score and your loan limit.');
  await expect(modal).toContainText('Tap CLINIC in the bottom menu to visit the Street Clinic');
  await expect(modal).toContainText('$1,500 and 1 day');
  await expect(modal).toContainText('The day still adds debt interest, adds bank interest, and advances your high or come-down.');
  await expect(modal).toContainText('In Free Play, the day adds no debt interest and no bank interest.');
  await expect(modal).toContainText('Free Play has no day limit. Your debt does not grow. Tap RETIRE in the Trap House to end the run.');
  await expect(modal).toContainText('Combat damage can drop your health to 0, and 0 health ends the run.');
  await expect(modal).toContainText('On day 30, travel and a checkup both spend the last day and end the run.');
  await expect(modal).toContainText('You can also cure an active drug high at the Street Clinic for cash only; no day passes.');
  await expect(modal).toContainText('The cure fee depends on the drug and your level, and each level above 1 cuts the fee by 10%.');
  await expect(modal).toContainText('The clinic shows the fee for every drug at your level.');
  await expect(modal).toContainText('A cure removes the high at once, heals no health, and starts no come-down.');
  await expect(modal).toContainText('Police raids are 25% likely in a safe city and 40% likely in a dangerous city.');
  await expect(modal).toContainText('Hard mode adds 10%.');
  await expect(modal).toContainText('A high that raises the raid chance does not raise it in a state where the local faction protects you from police.');
  await expect(modal).toContainText('Other highs can still lower the raid chance there.');
  await expect(modal).toContainText('Running works 60% of the time in a safe city and 45% in a dangerous city.');
  await expect(modal).toContainText('A bribe costs $1,500 in a safe city and $2,500 in a dangerous city.');
  await expect(modal).toContainText('It always works if you have the cash.');
  await expect(modal).toContainText('The bribe button is disabled when you do not have enough cash.');
  await expect(modal).toContainText('the fine takes a share of your cash only, never your bank');
  await expect(modal).toContainText('50% of your cash after a failed run in a safe city, 60% in a dangerous city, 70% after a lost fight in a safe city, and 80% in a dangerous city.');
  await expect(modal).toContainText('A lost fight also costs half your stash.');
  await expect(modal).toContainText('Faction fights use the same fine rates and are 2x tougher than police fights.');
  await expect(modal).toContainText('Winning a police fight gives +5 respect.');
  await expect(modal).toContainText('Winning a faction fight gives +10 respect.');
  await expect(modal).toContainText('Each crime raises police heat in the state: +1 when police catch you or you win a fight against them.');
  await expect(modal).toContainText("Each heat level adds 5% to the raid chance in that state's cities, up to 25% at heat 5.");
  await expect(modal).toContainText('A trip to another state lowers heat in every state by 1.');
  await expect(modal).toContainText('Bribes and clean escapes do not raise heat.');
  await expect(page.locator('#howto-heat-text')).toContainText('Police heat is tracked for each state, from 0 to 5.');
  await expect(page.locator('#howto-heat-text')).toContainText('The stats panel shows the heat for your state, and the travel list marks heated states.');
  await expect(page.locator('#text-size-toggle')).toHaveText('LARGE TEXT: OFF');
  await expect(page.locator('#howto-display-options')).toBeVisible();
  await expect(page.locator('#reduce-motion-toggle')).toHaveText('REDUCED MOTION: OFF');
  await expect(page.locator('#howto-display-text')).toContainText('Tap LARGE TEXT or REDUCED MOTION at the top of this panel to make the small labels bigger or cut screen motion.');
  await expect(page.locator('#howto-display-text')).toContainText('tap the arrow on FIRST RUN GOALS to fold the goal list, and tap it again to show the list.');
  await expect(page.locator('#howto-display-text')).toContainText('All three settings stay on this device.');
  await expect(modal).toContainText('SMALL TIME (25 respect)');
  await expect(modal).toContainText('CONNECT (150 respect): +10% chance to run from police and factions.');
  await expect(modal).toContainText('KINGPIN (600 respect)');
  await expect(modal).toContainText('You earn respect from sales and won fights: 1 respect for each $500 of profit on a sale (rounded down), +5 for a won police fight, and +10 for a won faction fight.');
  await expect(modal).toContainText('The FLORIDA CARTEL runs Florida, SUNSHINE HARVEST MINISTRIES runs Georgia, the TEXAS OUTLAWS run Texas, the NATIONALIST PATRIOT FRONT runs Alabama, and THE WARD CLAN FUNDAMENTALISTS run Utah.');
  await expect(modal).toContainText('Each state has one faction and one exclusive drug.');
  await expect(modal).toContainText('Sunshine Harvest Ministries is a religious cult with South American drug sources and members on the police force.');
  await expect(modal).toContainText('In Georgia, cocaine costs 20% less to buy and sells for 20% less, and police raids are 10% less likely.');
  await expect(modal).toContainText('In Alabama, speed costs 15% less to buy and sells for 15% less, and police raids are 10% less likely.');
  await expect(modal).toContainText('Pay $1,000 tribute (+20 rep) or defy them (-20 rep)');
  await expect(modal).toContainText('Each faction has a reputation from -50 to +50, shown as a colored bar in the faction panel and Trap House.');
  await expect(modal).toContainText('From -19 to +19 the faction is Neutral.');
  await expect(modal).toContainText('At -20 or lower it is Hostile: you cannot buy their exclusive drug, and they ambush you on every arrival in their state while you carry drugs.');
  await expect(modal).toContainText('At +20 or higher it is Friendly');
  await expect(modal).toContainText('regular goods cost 50% less to buy and sell in their cities');
  await expect(modal).toContainText('local sales pay the same low price as local buys');
  await expect(modal).toContainText('You cannot defy a Friendly faction while you carry drugs in its state.');
  await expect(modal).toContainText('Sell goods in other states for full price.');
  await expect(modal).toContainText('City starting prices are close together, so the daily swing can change the best buy and sell cities.');
  await expect(modal).toContainText('Every regular drug is sold in every city. Each state faction also sells its own exclusive drug in its state. Compare Prices shows today\'s buy price for every regular drug in all 30 cities, with arrows against your current city.');
  await expect(modal).toContainText('In PRICE RADAR you can set a price watch: pick a city and a target sell price for a drug, then tap WATCH.');
  await expect(modal).toContainText("Each watch chip shows today's live sell price.");
  await expect(modal).toContainText('When you are in that city and its sell price is at or above your target, the watch is marked MET and the news ticker shows a note.');
  await expect(modal).toContainText('Sale-price highs pay in other cities, not in the city where the high started.');
  await expect(modal).toContainText('Buy-price highs cut buy prices in every city, so local sales also pay the local buy price while they last.');
  await expect(modal).toContainText('The danger bonus does not apply to a local sale that pays the local buy price.');
  await expect(modal).toContainText('Each day spent, by travel or a checkup, uses 1 high day.');
  await expect(modal).toContainText('Buying a drug does not get you high.');
  await expect(modal).toContainText('Open the Trap House and tap TEST YOUR STASH to use 1 unit of a drug you carry.');
  await expect(modal).toContainText('Using the same drug again while its high is active is weaker: 50% effect at dose 2 and 25% effect at dose 3 (the max dose).');
  await expect(modal).toContainText('Using a different drug replaces the current high.');
  await expect(modal).toContainText("When a high ends, you have a come-down for that drug's listed come-down days (1 day for every drug): fight damage and escape chance drop 10%.");
  await expect(modal).toContainText('Highly addictive drugs (marked HIGHLY ADDICTIVE on the trade sheet and in TEST YOUR STASH) can make you Addicted if you use them 3 or more days in a row.');
  await expect(modal).toContainText('While addicted, a reminder comes every 20 minutes to take more.');
  await expect(modal).toContainText('If you run out of the drug, a warning gives you 10 minutes to buy more or reach a Rehab Center; if you do not, your health drops to 0 and the run ends.');
  await expect(modal).toContainText('Only a Rehab Center can cure an addiction.');
  await expect(modal).toContainText('Only a Rehab Center can cure an addiction; open the Street Clinic and tap REHAB CENTER to choose a program.');
  await expect(modal).toContainText('Tap CLINIC in the bottom menu and then tap REHAB CENTER to pick one of three programs.');
  await expect(modal).toContainText('Half-Assed Ranch costs $2,000 and 2 days.');
  await expect(modal).toContainText('Better Chance Acres costs $3,000 and 5 days.');
  await expect(modal).toContainText('Celebrity Hangover Island costs $10,000 and 5 days, and gives the one-time "Drying out with the rich and famous" badge.');
  await expect(modal).toContainText('Every program cures your addiction at once, charges the cash, passes its days, and returns you to the main screen.');
  await expect(modal).toContainText('If a program passes day 30, the run ends.');
  await expect(modal).toContainText('If you are at full health, rehab keeps you at full health.');
  await expect(modal).toContainText('If you are not at full health, Half-Assed Ranch restores you to a quarter of max health, Better Chance Acres restores you to half of max health, and Celebrity Hangover Island restores you to max health.');
  await expect(modal).toContainText('Your health never drops from a rehab program.');
  await expect(modal).toContainText('You can also open the Rehab Center from the addiction warning modal.');
  await expect(modal).toContainText('Each program is one button with an icon on the left and its motto on the right.');
  await expect(modal).toContainText('Half-Assed Ranch: "They will fix you up but you get what you pay for."');
  await expect(modal).toContainText('Better Chance Acres: "Where your cash equals care!"');
  await expect(modal).toContainText('Celebrity Hangover Island: "Where the rich and famous go to dry out."');
  await expect(modal).toContainText('Tap the program button to see the cost, days, health after, and a warning if the run will end. Then tap CONFIRM to start the cure.');
  await expect(modal).toContainText('Earn up to 14 badges');
  await expect(modal).toContainText('Drug downsides never lower health below 1.');
  await expect(modal).toContainText('You can cure an active high at the Street Clinic for cash only; no day passes, and the fee depends on the drug and your level.');
  await expect(modal).toContainText('Traveling with no drugs has no checks and no negative encounters.');
  await expect(modal).toContainText('Some city arrivals show a street encounter card with two choices.');
  await expect(modal).toContainText('Each choice has a small cost or reward in cash, health, or respect.');
  await expect(modal).toContainText('Daily runs fix the card by date, day, and city for every player, and a street encounter never changes the Daily rolls.');
  await expect(modal).toContainText('In a Hostile state, the faction ambushes you on every arrival while you carry drugs.');
  await expect(modal).toContainText('Friendly states have no arrival checks: no police raids and no faction ambushes.');
  await expect(modal).toContainText('Crossing a state line with drugs opens a shipping screen.');
  await expect(modal).toContainText('Courier costs $200 and works 60% of the time.');
  await expect(modal).toContainText('Stealth Delivery costs $500 and always works.');
  await expect(modal).toContainText('A large load of 50 or more units of one drug uses Ship by Boat (free, 75% success) or Aircraft Delivery (free, 100% success).');
  await expect(modal).toContainText('A failed shipment is seized by police (you can buy it back) or partly stolen by rivals (they leave 25% to 75%).');
  await expect(modal).toContainText('Scent Spray costs $100 per unit in the Gun Shop.');
  await expect(modal).toContainText('One unit covers 50 drug units.');
  await expect(modal).toContainText('A full 100-slot coat needs 2 units; a full 150-slot coat needs 3 units.');
  await expect(modal).toContainText('Using scent spray on a shipment spends the units needed and makes the shipment succeed.');
  await expect(modal).toContainText('Each gun has a Damage stat: .38 Special ($800) 40 damage, 9mm Handgun ($2,200) 55 damage, Uzi ($3,200) 65 damage, MAC 10 ($3,900) 70 damage, 12 Gauge Shotgun ($4,500) 75 damage, SXP 20 Gauge Tactical Shotgun ($5,500) 90 damage, and Colt M16 Rifle ($6,500) 100 damage.');
  await expect(modal).toContainText('With no weapon, you have 15 damage.');
  await expect(modal).toContainText('In a police fight, you win when a roll from 1 to 100 is at or below your damage.');
  await expect(modal).toContainText('Armor adds 10 damage, a full coat adds 5 damage, and the SMALL TIME perk adds 5 damage.');
  await expect(modal).toContainText('Some highs add or subtract damage, and a come-down subtracts 10 damage.');
  await expect(modal).toContainText('Every other gun is capped at 95 damage, so the M16 wins every police fight unless a come-down lowers your damage.');
  await expect(modal).toContainText('You can buy only a higher tier than the one you own.');
  await expect(modal).toContainText('Kevlar Body Armor ($1,500) adds 50 max HP and 50 health once.');
  await expect(modal).toContainText('Your coat starts with 100 carry slots.');
  await expect(modal).toContainText('A Reinforced Trenchcoat ($3,000) adds 50 carry slots once, up to 150 slots.');

  // A reload before Start Playing does not save the run, so the panel returns.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(modal).toBeVisible();
  expect(await page.evaluate(key => localStorage.getItem(key), HOW_TO_KEY)).toBeNull();

  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();
  expect(await page.evaluate(key => localStorage.getItem(key), HOW_TO_KEY)).toBe('1');

  // Reloading resumes the saved run and does not show the panel again.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(modal).toBeHidden();

  // A new run after the first one also keeps the panel closed.
  await page.locator('button[aria-label="Restart Game"]').click();
  await expect(page.locator('#restart-confirm-modal')).toBeVisible();
  await page.locator('#restart-confirm-btn').click();
  await expect(page.locator('#restart-confirm-modal')).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 1 / 30');
  await expect(modal).toBeHidden();
});

test('a resumed save never shows the panel, even without the seen flag', async ({ page }) => {
  await page.goto('/');
  const modal = page.locator('#howto-modal');
  await expect(modal).toBeVisible();

  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();

  // Save a run, then clear the how-to flag. A resumed run is not a first run.
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'FT. LAUDERDALE' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await page.evaluate(key => localStorage.removeItem(key), HOW_TO_KEY);

  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  await expect(modal).toBeHidden();
});

test('Help button reopens How to Play during a run and keeps the run as it is', async ({ page }) => {
  await page.goto('/');
  const modal = page.locator('#howto-modal');
  await expect(modal).toBeVisible();
  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();

  // Advance the run so a restart would be easy to see.
  await page.locator('#nav-travel').click();
  await expect(page.locator('#travel-modal')).toBeVisible();
  await page.locator('#travel-list > div').filter({ hasText: 'FT. LAUDERDALE' }).getByRole('button', { name: 'TRAVEL', exact: true }).click();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  const before = await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    debt: state.debt,
    mode: state.mode,
    inventory: { ...state.inventory },
  }));

  const helpBtn = page.locator('button[aria-label="How to Play"]');
  await helpBtn.click();
  await expect(modal).toBeVisible();
  await expect(page.locator('#howto-title')).toHaveText('HOW TO PLAY');
  await expect(page.locator('#howto-subtitle')).toHaveText('The basics of trading on the streets of Miami.');
  await expect(modal).toContainText('Your score is cash + bank - debt');
  await expect(modal).toContainText('KINGPIN (600 respect)');
  await expect(page.locator('#howto-run-mode-section')).toBeHidden();
  await expect(page.locator('#howto-start-btn')).toHaveText('BACK TO GAME');
  await expect(page.locator('#howto-start-btn')).toBeFocused();
  await expect(page.locator('#howto-display-options')).toBeVisible();
  await expect(page.locator('#text-size-toggle')).toHaveText('LARGE TEXT: OFF');
  expect(await page.evaluate(() => document.getElementById('main-play-space').inert)).toBe(true);

  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();
  await expect(helpBtn).toBeFocused();
  expect(await page.evaluate(() => document.getElementById('main-play-space').inert)).toBe(false);
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
  const after = await page.evaluate(() => ({
    day: state.day,
    location: state.location,
    cash: state.cash,
    debt: state.debt,
    mode: state.mode,
    inventory: { ...state.inventory },
  }));
  expect(after).toEqual(before);

  // The run still resumes from the save, and help opens again on the resumed run.
  await page.reload();
  await expect(page.locator('#boot-screen')).toBeHidden();
  await expect(modal).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');

  await helpBtn.click();
  await expect(modal).toBeVisible();
  await expect(page.locator('#howto-start-btn')).toHaveText('BACK TO GAME');
  await page.locator('#howto-start-btn').click();
  await expect(modal).toBeHidden();
  await expect(page.locator('#day-text')).toHaveText('DAY 2 / 30');
  await expect(page.locator('#current-location')).toHaveText('FT. LAUDERDALE');
});
