// Balance check: run many simulated Classic games with the real game rules and
// print average profit, raid rate, and shipping results. The simulation runs in
// a headless browser page so it uses the same functions and constants as game.js.
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runs = Math.max(1, Number.parseInt(process.argv[2], 10) || 1000);
const seed = Number.parseInt(process.argv[3], 10) || 20270101;

function getFreePort() {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.on('error', reject);
        server.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            server.close(() => resolve(port));
        });
    });
}

async function waitForServer(url, timeoutMs = 15000) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
        try {
            const res = await fetch(url);
            if (res.ok) return;
        } catch {}
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`Local server did not start at ${url}`);
}

function formatMoney(value) {
    const rounded = Math.round(value);
    const sign = rounded < 0 ? '-' : '';
    return `${sign}$${Math.abs(rounded).toLocaleString('en-US')}`;
}

function formatPct(value) {
    return `${(value * 100).toFixed(1)}%`;
}

let server = null;
let browser = null;

try {
    const port = await getFreePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, [path.join(root, 'scripts', 'test-server.mjs'), String(port)], {
        cwd: root,
        stdio: ['ignore', 'pipe', 'pipe']
    });
    await waitForServer(`${baseUrl}/index.html`);

    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 390, height: 667 } });
    await page.route('https://fonts.googleapis.com/**', route => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.addInitScript(() => {
        try {
            sessionStorage.setItem('drugWarsBootSkipped', '1');
            localStorage.setItem('drugWarsHowToSeen', '1');
        } catch {}
    });
    await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof state !== 'undefined'
        && typeof getBuyPrice === 'function'
        && typeof LOCATION_NAMES !== 'undefined');

    const result = await page.evaluate(({ runs, seed }) => {
        function mulberry32(seedValue) {
            let value = seedValue | 0;
            return function random() {
                value = (value + 0x6D2B79F5) | 0;
                let t = Math.imul(value ^ (value >>> 15), 1 | value);
                t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
                return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
            };
        }

        const realRandom = Math.random;
        const DEBT_PAYOFF_RESERVE = 10000;
        const CLINIC_HEALTH_THRESHOLD = 0.5;
        const GEAR_SPEND_FRACTION = 0.10;
        const GEAR_GUN = WEAPONS.reduce((best, item) => weaponRank(item.name) > weaponRank(best.name) ? item : best);
        const GEAR_COAT_UPGRADE_MAX = Math.ceil((MAX_COAT_CAPACITY - START_COAT_CAPACITY) / COAT_UPGRADE_AMOUNT);
        function isLowHealth() {
            return state.health <= state.maxHealth * CLINIC_HEALTH_THRESHOLD;
        }
        const totals = {
            runs: 0,
            clinicVisits: 0,
            armorBought: 0,
            coatUpgrades: 0,
            gunsBought: 0,
            gearSpent: 0,
            fights: 0,
            fightWins: 0,
            fightLosses: 0,
            debtPaid: 0,
            survived: 0,
            died: 0,
            endDayTotal: 0,
            finalCash: 0,
            finalDebt: 0,
            netWorth: 0,
            cashPeak: 0,
            respect: 0,
            tradeProfit: 0,
            trades: 0,
            bestTrade: -Infinity,
            worstTrade: Infinity,
            positiveNetWorth: 0,
            debtFreeRuns: 0,
            arrivalsWithDrugs: 0,
            raids: 0,
            dangerRaids: 0,
            safeRaids: 0,
            bribes: 0,
            escapes: 0,
            caught: 0,
            fines: 0,
            shipments: 0,
            shipSuccess: 0,
            shipSeized: 0,
            shipRobbed: 0,
            shipFees: 0,
            shipLostValue: 0,
            courier: 0,
            stealth: 0,
            aircraft: 0
        };

        function planBuy(fromLoc) {
            const prices = state.locationPrices;
            const mods = getHighModifiers();
            const slots = state.coatMax;
            // Keep the clinic fee out of the cargo budget when health is low.
            const clinicReserve = isLowHealth() && state.cash >= CLINIC_COST ? CLINIC_COST : 0;
            const cashForCargo = Math.max(0, state.cash - clinicReserve);
            let best = null;
            for (const drug of DRUG_DATA) {
                const buy = getBuyPrice(prices[fromLoc][drug.id], drug.id, fromLoc, mods);
                if (buy === null || buy <= 0) continue;
                for (const dest of LOCATION_NAMES) {
                    if (dest === fromLoc) continue;
                    const sell = getSellPrice(prices[dest][drug.id], dest, mods, drug.id);
                    if (sell === null) continue;
                    const margin = sell - buy;
                    if (margin <= 0) continue;
                    const crossState = getLocationStateCode(dest) !== getLocationStateCode(fromLoc);
                    const maxQty = Math.min(Math.floor(cashForCargo / buy), slots);
                    let qty;
                    if (maxQty >= LARGE_LOAD_UNITS) {
                        // Aircraft delivery is free and guaranteed for a 50+ unit load.
                        qty = maxQty;
                    } else if (crossState) {
                        // Keep enough cash for a courier shipment next day.
                        const reserve = getShippingFee('courier', fromLoc);
                        qty = Math.min(Math.floor(Math.max(0, cashForCargo - reserve) / buy), slots);
                    } else {
                        qty = maxQty;
                    }
                    if (qty <= 0) continue;
                    const totalProfit = margin * qty;
                    if (!best || totalProfit > best.totalProfit) {
                        best = { drugId: drug.id, dest, buy, sell, margin, qty, totalProfit };
                    }
                }
            }
            if (!best) return null;
            const cost = best.qty * best.buy;
            state.cash -= cost;
            state.costBasis[best.drugId] = (state.costBasis[best.drugId] || 0) + cost;
            return { drugId: best.drugId, qty: best.qty, cost, dest: best.dest, from: fromLoc };
        }

        function buyGear() {
            const clinicReserve = isLowHealth() && state.cash >= CLINIC_COST ? CLINIC_COST : 0;
            let budget = Math.floor((state.cash - clinicReserve) * GEAR_SPEND_FRACTION);
            const spend = cost => {
                state.cash -= cost;
                totals.gearSpent += cost;
                budget -= cost;
            };
            if (!state.hasArmor && budget >= ARMOR_COST) {
                const bonus = getArmorHealthBonus();
                spend(ARMOR_COST);
                state.hasArmor = true;
                state.maxHealth += bonus;
                state.health = Math.min(state.maxHealth, state.health + bonus);
                totals.armorBought += 1;
            }
            while (state.coatMax < MAX_COAT_CAPACITY && budget >= COAT_UPGRADE_COST) {
                spend(COAT_UPGRADE_COST);
                state.coatMax = Math.min(MAX_COAT_CAPACITY, state.coatMax + COAT_UPGRADE_AMOUNT);
                totals.coatUpgrades += 1;
            }
            if (weaponRank(state.weapon) < weaponRank(GEAR_GUN.name)) {
                const cost = getWeaponCost(GEAR_GUN);
                if (budget >= cost) {
                    spend(cost);
                    state.weapon = GEAR_GUN.name;
                    totals.gunsBought += 1;
                }
            }
        }

        function runOne(runIndex) {
            Math.random = mulberry32(seed + runIndex * 2654435761);
            initGame('classic');
            let cargo = null;
            let targetDest = null;
            let cashPeak = state.cash;
            let tradeProfit = 0;
            let trades = 0;
            let bestTrade = -Infinity;
            let worstTrade = Infinity;

            function sellCargoAt(loc) {
                if (!cargo) return;
                const sell = getSellPrice(state.locationPrices[loc][cargo.drugId], loc, getHighModifiers(), cargo.drugId);
                if (sell === null) return;
                const revenue = cargo.qty * sell;
                state.cash += revenue;
                const profit = revenue - cargo.cost;
                tradeProfit += profit;
                trades += 1;
                bestTrade = Math.max(bestTrade, profit);
                worstTrade = Math.min(worstTrade, profit);
                if (profit > 0) state.respect += Math.floor(profit / RESPECT_PER_PROFIT);
                // Pay off all debt once cash keeps a $10,000 trading cushion above it.
                if (state.debt > 0 && state.cash >= state.debt + DEBT_PAYOFF_RESERVE) {
                    state.cash -= state.debt;
                    totals.debtPaid += state.debt;
                    state.debt = 0;
                }
                if (isDangerousLocation(loc)) state.dangerSaleUsed = true;
                state.costBasis[cargo.drugId] = Math.max(0, (state.costBasis[cargo.drugId] || 0) - cargo.cost);
                cargo = null;
            }

            function loseHalfCargo() {
                if (!cargo || cargo.qty <= 0) return;
                const owned = cargo.qty;
                const keep = Math.floor(owned / 2);
                cargo.qty = keep;
                cargo.cost = owned > 0 ? Math.round((cargo.cost * keep) / owned) : 0;
                state.costBasis[cargo.drugId] = cargo.cost;
                if (cargo.qty <= 0) cargo = null;
            }

            function afterArrival() {
                if (cargo && cargo.qty > 0) {
                    totals.arrivalsWithDrugs += 1;
                    const raidChance = getPoliceRaidChance(state.location, getHighModifiers());
                    if (gameRandom() < raidChance) {
                        totals.raids += 1;
                        if (isDangerousLocation(state.location)) totals.dangerRaids += 1;
                        else totals.safeRaids += 1;
                        const bribeCost = getPoliceBribeCost(state.location);
                        const fightDamage = getPoliceFightDamage(getHighModifiers());
                        if (state.cash >= bribeCost) {
                            state.cash -= bribeCost;
                            totals.bribes += 1;
                        } else if (fightDamage >= 100) {
                            totals.fights += 1;
                            if (gameRandom() * 100 < fightDamage) {
                                state.respect += POLICE_FIGHT_RESPECT;
                                totals.fightWins += 1;
                                addCrimeHeat(state.location);
                            } else {
                                totals.fightLosses += 1;
                                const damage = Math.floor(gameRandom() * 40) + 20;
                                state.health = Math.max(0, state.health - damage);
                                const fine = Math.floor(state.cash * getPoliceFightFineRate(state.location) * getFineMultiplier());
                                state.cash -= fine;
                                totals.fines += fine;
                                addCrimeHeat(state.location);
                                loseHalfCargo();
                                if (state.health <= 0) return false;
                            }
                        } else if (gameRandom() < getPoliceEscapeChance(state.location, getHighModifiers())) {
                            totals.escapes += 1;
                        } else {
                            totals.caught += 1;
                            const damage = Math.floor(gameRandom() * 30) + 15;
                            state.health = Math.max(0, state.health - damage);
                            const fine = Math.floor(state.cash * getPoliceRunFineRate(state.location) * getFineMultiplier());
                            state.cash -= fine;
                            totals.fines += fine;
                            addCrimeHeat(state.location);
                            if (state.health <= 0) return false;
                        }
                    }
                }
                return true;
            }

            function doShipping() {
                if (!cargo || cargo.qty <= 0 || !isCrossStateTravel(targetDest)) return;
                const origin = state.location;
                let method = null;
                if (cargo.qty >= LARGE_LOAD_UNITS) {
                    method = 'aircraft';
                } else {
                    const stealthFee = getShippingFee('stealth', origin);
                    const courierFee = getShippingFee('courier', origin);
                    // On a courier failure, half the losses are a full seizure and
                    // half are a robbery that keeps about half. So the expected loss
                    // is failure chance * 0.75 * cargo cost.
                    const courierFailChance = 1 - getShippingSuccessChance('courier', origin);
                    const expectedCourierLoss = courierFailChance * 0.75 * cargo.cost;
                    if (expectedCourierLoss > stealthFee - courierFee && state.cash >= stealthFee) method = 'stealth';
                    else if (state.cash >= courierFee) method = 'courier';
                }
                if (!method) {
                    // No cash for shipping: sell locally, then travel empty.
                    sellCargoAt(origin);
                    return;
                }
                const fee = getShippingFee(method, origin);
                state.cash -= fee;
                totals.shipments += 1;
                totals.shipFees += fee;
                if (method === 'courier') totals.courier += 1;
                else if (method === 'stealth') totals.stealth += 1;
                else totals.aircraft += 1;

                let success = true;
                if (method === 'courier') {
                    success = gameRandom() < getShippingSuccessChance(method, origin);
                }
                if (success) {
                    totals.shipSuccess += 1;
                    return;
                }
                const police = gameRandom() < 0.5;
                if (police) {
                    totals.shipSeized += 1;
                    totals.shipLostValue += cargo.cost;
                    cargo = null;
                } else {
                    totals.shipRobbed += 1;
                    const owned = cargo.qty;
                    const keep = Math.floor(owned * (0.25 + 0.5 * gameRandom()));
                    totals.shipLostValue += Math.round(cargo.cost * (1 - keep / owned));
                    cargo.qty = keep;
                    cargo.cost = owned > 0 ? Math.round((cargo.cost * keep) / owned) : 0;
                    state.costBasis[cargo.drugId] = cargo.cost;
                    if (cargo.qty <= 0) cargo = null;
                }
            }

            cargo = planBuy(state.location);
            targetDest = cargo ? cargo.dest : LOCATION_NAMES.find(loc => loc !== state.location);

            let alive = true;
            // A 30-day run has 30 day-spending actions. A travel on day 30 ends
            // the run before arrival, the same as performTravel.
            while (state.day <= state.maxDays) {
                doShipping();
                coolStateHeatOnCrossStateTravel(state.location, targetDest);
                state.location = targetDest;
                advanceDay();
                if (isPastLastRunDay()) break;
                generatePrices();

                if (!afterArrival()) {
                    alive = false;
                    break;
                }
                sellCargoAt(state.location);
                cashPeak = Math.max(cashPeak, state.cash);

                // Gear is instant and does not spend a day.
                buyGear();
                cargo = planBuy(state.location);
                targetDest = cargo ? cargo.dest : LOCATION_NAMES.find(loc => loc !== state.location);

                // A clinic visit costs one day, heals to max health, and rolls new prices.
                // The fee was kept out of the cargo budget by planBuy.
                if (isLowHealth() && state.cash >= CLINIC_COST) {
                    state.cash -= CLINIC_COST;
                    totals.clinicVisits += 1;
                    advanceDay();
                    state.health = state.maxHealth;
                    if (isPastLastRunDay()) break;
                    generatePrices();
                }
            }

            totals.runs += 1;
            if (alive) totals.survived += 1;
            else totals.died += 1;
            totals.endDayTotal += Math.min(state.day, state.maxDays);
            totals.finalCash += state.cash;
            totals.finalDebt += state.debt;
            totals.netWorth += state.cash + state.bank - state.debt;
            if (state.cash + state.bank - state.debt > 0) totals.positiveNetWorth += 1;
            if (state.debt === 0) totals.debtFreeRuns += 1;
            totals.cashPeak += cashPeak;
            totals.respect += state.respect;
            totals.tradeProfit += tradeProfit;
            totals.trades += trades;
            if (trades > 0) {
                totals.bestTrade = Math.max(totals.bestTrade, bestTrade);
                totals.worstTrade = Math.min(totals.worstTrade, worstTrade);
            }
        }

        for (let i = 0; i < runs; i += 1) runOne(i);
        Math.random = realRandom;
        totals.bestTrade = Number.isFinite(totals.bestTrade) ? totals.bestTrade : 0;
        totals.worstTrade = Number.isFinite(totals.worstTrade) ? totals.worstTrade : 0;
        totals.maxDays = state.maxDays;
        totals.debtPayoffReserve = DEBT_PAYOFF_RESERVE;
        totals.clinicHealthThreshold = CLINIC_HEALTH_THRESHOLD;
        totals.clinicCost = CLINIC_COST;
        totals.gearSpendFraction = GEAR_SPEND_FRACTION;
        totals.armorCost = ARMOR_COST;
        totals.coatUpgradeCost = COAT_UPGRADE_COST;
        totals.coatUpgradeMax = GEAR_COAT_UPGRADE_MAX;
        totals.gearGunLabel = GEAR_GUN.label;
        totals.gearGunCost = getWeaponCost(GEAR_GUN);
        return totals;
    }, { runs, seed });

    const n = result.runs;
    const avg = value => value / n;
    console.log('Drug Wars balance check');
    console.log(`Runs: ${n} | Days per run: ${result.maxDays} | Seed: ${seed}`);
    console.log(`Policy: Classic mode (${result.maxDays} days). Neutral factions. No highs, jobs, faction attacks, or faction reputation changes.`);
    console.log('        Uses every city price each day. Bribes when affordable. If not, fights when the fight is a guaranteed win; else runs.');
    console.log('        Aircraft for 50+ loads. Stealth when expected courier loss is above the extra stealth fee. Else courier.');
    console.log('        Sells locally if shipping is unaffordable.');
    console.log(`        Pays off all debt once cash is at least ${formatMoney(result.debtPayoffReserve)} above the debt.`);
    console.log(`        When health is ${Math.round(result.clinicHealthThreshold * 100)}% or lower and cash allows, reserves the ${formatMoney(result.clinicCost)} clinic fee before buying cargo, then visits the clinic.`);
    console.log(`        Spends at most ${Math.round(result.gearSpendFraction * 100)}% of cash (after keeping the clinic fee) on gear each stop, in this order: armor (${formatMoney(result.armorCost)}), coat upgrades (${formatMoney(result.coatUpgradeCost)} each, max ${result.coatUpgradeMax}), then the ${result.gearGunLabel} (${formatMoney(result.gearGunCost)}).`);
    console.log('');
    console.log('Profit');
    console.log(`  Average final score: ${formatMoney(avg(result.netWorth))} (cash + bank - debt, same as the game)`);
    console.log(`  Average final cash: ${formatMoney(avg(result.finalCash))} | Average debt: ${formatMoney(avg(result.finalDebt))}`);
    console.log(`  Debt paid: ${formatMoney(result.debtPaid)} (avg ${formatMoney(avg(result.debtPaid))} per run)`);
    console.log(`  Clinic visits: ${result.clinicVisits} (avg ${avg(result.clinicVisits).toFixed(1)} per run)`);
    console.log(`  Gear bought: armor ${result.armorBought} | coat upgrades ${result.coatUpgrades} | ${result.gearGunLabel} ${result.gunsBought} | spent ${formatMoney(result.gearSpent)} (avg ${formatMoney(avg(result.gearSpent))} per run)`);
    console.log(`  Average trading profit (sum of sales): ${formatMoney(avg(result.tradeProfit))}`);
    console.log(`  Average trades per run: ${(result.trades / n).toFixed(1)} | Best trade: ${formatMoney(result.bestTrade)} | Worst trade: ${formatMoney(result.worstTrade)}`);
    console.log(`  Average cash peak: ${formatMoney(avg(result.cashPeak))} | Average respect: ${avg(result.respect).toFixed(1)}`);
    console.log(`  Survived day ${result.maxDays}: ${formatPct(result.survived / n)} | Died: ${formatPct(result.died / n)} | Average end day: ${avg(result.endDayTotal).toFixed(1)}`);
    console.log(`  Runs with positive net worth: ${formatPct(result.positiveNetWorth / n)} | Runs that ended debt-free: ${formatPct(result.debtFreeRuns / n)}`);
    console.log('');
    console.log('Raids');
    console.log(`  Arrivals with drugs: ${result.arrivalsWithDrugs} (${(result.arrivalsWithDrugs / n).toFixed(1)} per run)`);
    console.log(`  Raids started: ${result.raids} (${formatPct(result.arrivalsWithDrugs ? result.raids / result.arrivalsWithDrugs : 0)} of such arrivals, ${(result.raids / n).toFixed(1)} per run)`);
    console.log(`  Dangerous city raids: ${result.dangerRaids} | Safe city raids: ${result.safeRaids}`);
    const raidActions = result.bribes + result.escapes + result.caught + result.fights;
    console.log(`  Bribed: ${formatPct(result.bribes / (raidActions || 1))} | Escaped: ${formatPct(result.escapes / (raidActions || 1))} | Caught on run: ${formatPct(result.caught / (raidActions || 1))} | Fought: ${formatPct(result.fights / (raidActions || 1))}`);
    console.log(`  Fight results: won ${result.fightWins} | lost ${result.fightLosses}`);
    console.log(`  Total fines paid: ${formatMoney(result.fines)} (avg ${formatMoney(result.fines / n)} per run)`);
    console.log('');
    console.log('Shipping');
    console.log(`  Shipments: ${result.shipments} (${(result.shipments / n).toFixed(1)} per run) | Average fees: ${formatMoney(result.shipments ? result.shipFees / result.shipments : 0)} (total ${formatMoney(result.shipFees)})`);
    console.log(`  Safe arrival: ${formatPct(result.shipments ? result.shipSuccess / result.shipments : 0)} | Police seizure: ${formatPct(result.shipments ? result.shipSeized / result.shipments : 0)} | Rivals robbed: ${formatPct(result.shipments ? result.shipRobbed / result.shipments : 0)}`);
    console.log(`  Methods: courier ${result.courier} | stealth ${result.stealth} | aircraft ${result.aircraft}`);
    console.log(`  Goods value lost in transit: ${formatMoney(result.shipLostValue)} (avg ${formatMoney(result.shipLostValue / n)} per run)`);
} catch (error) {
    console.error(`Balance check failed: ${error.message}`);
    process.exitCode = 1;
} finally {
    if (browser) await browser.close().catch(() => {});
    if (server) server.kill();
}
