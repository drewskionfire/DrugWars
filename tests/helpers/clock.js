const { test: base, expect } = require('@playwright/test');

// Fixed browser time for normal tests. This date is outside the Santa, New Year,
// and price events, so event code cannot turn on by accident during a test.
const DEFAULT_CLOCK_ISO = '2026-06-15T12:00:00Z';

// Event test times (US Eastern Standard Time, UTC-5).
const CLOCK_ISO = {
  santaBefore: '2026-12-25T04:30:00Z', // Dec 24, 2026 11:30 PM EST
  santaTeaser: '2026-12-26T02:00:00Z', // Dec 25, 2026 9:00 PM EST
  santaNaughty: '2026-12-26T03:30:00Z', // Dec 25, 2026 10:30 PM EST
  santaChristmas: '2026-12-26T14:00:00Z', // Dec 26, 2026 9:00 AM EST
  santaEnded: '2026-12-27T17:30:00Z', // Dec 27, 2026 12:30 PM EST
  newYearEve: '2027-01-01T04:30:00Z', // Dec 31, 2026 11:30 PM EST
  newYearActive: '2027-01-01T15:00:00Z', // Jan 1, 2027 10:00 AM EST
  newYearEnded: '2027-01-02T05:30:00Z', // Jan 2, 2027 12:30 AM EST
};

// Put the browser clock on one fixed time. Call it again before page.goto to
// override the default clock for an event test.
async function freezeClock(page, iso = DEFAULT_CLOCK_ISO) {
  await page.addInitScript(({ fixed }) => {
    const RealDate = Date;
    let fixedMs = new RealDate(fixed).getTime();
    class FixedDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(fixedMs);
        else super(...args);
      }
      static now() {
        return fixedMs;
      }
    }
    window.Date = FixedDate;
    // Tests can move the fixed clock forward when they need Date.now() to change.
    window.__testClock = {
      advance(ms) {
        fixedMs += ms;
      },
      set(nextIso) {
        fixedMs = new RealDate(nextIso).getTime();
      },
    };
  }, { fixed: iso });
}

async function advanceClock(page, ms) {
  await page.evaluate(advance => window.__testClock.advance(advance), ms);
}

// Every test that uses the page fixture gets the default clock first.
// Event tests can call freezeClock with an event time to override it.
const test = base.extend({
  _testClock: [async ({ page }, use) => {
    await freezeClock(page);
    await use();
  }, { auto: true }],
});

module.exports = { test, expect, freezeClock, advanceClock, DEFAULT_CLOCK_ISO, CLOCK_ISO };
