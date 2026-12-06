// Regression coverage for the visible: binding restoring an element's display
// after hiding it. An element without an inline display used to come back as
// display: block, because the original value was read in a requestAnimationFrame
// callback that ran after the element was already display: none. A flex row,
// grid or inline element lost its layout after its first hide/show cycle.
// Also covers an element authored with inline display: none whose binding is
// already true on first render, which used to stay hidden.

const { test, expect } = require('@playwright/test');

const STYLES =
    '<style>.flex-row { display: flex; } .hidden-by-css { display: none; }</style>';

for (const script of ['wakapac.js', 'wakapac.min.js']) {
    test.describe(`${script}: visible: binding restores display`, () => {
        test.beforeEach(async ({ page }) => {
            await page.goto('/');
            await page.setContent(
                STYLES +
                '<div id="app">' +
                '<div id="row" class="flex-row" data-pac-bind="visible: rowShown"></div>' +
                '<div id="late" class="flex-row" data-pac-bind="visible: lateShown"></div>' +
                '<div id="inline" style="display: inline-flex" data-pac-bind="visible: inlineShown"></div>' +
                '<div id="authored" style="display: none" data-pac-bind="visible: authoredShown"></div>' +
                '<div id="css" class="hidden-by-css" data-pac-bind="visible: cssShown"></div>' +
                '<div id="authoredShown" style="display: none" data-pac-bind="visible: authoredStartsShown"></div>' +
                '<div id="cssShown" class="hidden-by-css" data-pac-bind="visible: cssStartsShown"></div>' +
                '</div>'
            );
            await page.addScriptTag({ url: `/${script}` });
            await page.evaluate(() => {
                window.app = window.wakaPAC('#app', {
                    rowShown:            true,
                    lateShown:           false,
                    inlineShown:         true,
                    authoredShown:       false,
                    cssShown:            false,
                    authoredStartsShown: true,
                    cssStartsShown:      true
                });
            });
            await page.waitForFunction(() => document.getElementById('late').hasAttribute('data-pac-hidden'));
        });

        /**
         * Sets a property and waits until the element's computed display matches.
         * @param {import('@playwright/test').Page} page
         * @param {string} property
         * @param {boolean} value
         * @param {string} id
         * @param {string} expectedDisplay
         * @returns {Promise<void>}
         */
        async function toggle(page, property, value, id, expectedDisplay) {
            await page.evaluate(({ property, value }) => { window.app[property] = value; }, { property, value });
            await page.waitForFunction(
                ({ id, expectedDisplay }) => getComputedStyle(document.getElementById(id)).display === expectedDisplay,
                { id, expectedDisplay }
            );
        }

        test('a stylesheet flex row is flex again after hide and show', async ({ page }) => {
            await toggle(page, 'rowShown', false, 'row', 'none');
            await page.waitForTimeout(50);
            await toggle(page, 'rowShown', true, 'row', 'flex');

            expect(await page.evaluate(() => document.getElementById('row').style.display)).toBe('');
        });

        test('an element hidden on first render takes its stylesheet display when shown', async ({ page }) => {
            await toggle(page, 'lateShown', true, 'late', 'flex');

            expect(await page.evaluate(() => document.getElementById('late').style.display)).toBe('');
        });

        test('hiding and showing in one frame leaves no stale original display behind', async ({ page }) => {
            await page.evaluate(() => { window.app.rowShown = false; window.app.rowShown = true; });
            await page.waitForTimeout(50);
            await toggle(page, 'rowShown', false, 'row', 'none');
            await page.waitForTimeout(50);
            await toggle(page, 'rowShown', true, 'row', 'flex');

            expect(await page.evaluate(() => document.getElementById('row').hasAttribute('data-pac-orig-display'))).toBe(false);
        });

        test('an inline display value is restored', async ({ page }) => {
            await toggle(page, 'inlineShown', false, 'inline', 'none');
            await toggle(page, 'inlineShown', true, 'inline', 'inline-flex');
        });

        test('an element authored with inline display: none is shown as block', async ({ page }) => {
            await toggle(page, 'authoredShown', true, 'authored', 'block');
        });

        test('an element a stylesheet hides is shown as block', async ({ page }) => {
            await toggle(page, 'cssShown', true, 'css', 'block');
        });

        test('an element authored with inline display: none is shown when visible from the start', async ({ page }) => {
            await page.waitForFunction(() => getComputedStyle(document.getElementById('authoredShown')).display === 'block');
            await toggle(page, 'authoredStartsShown', false, 'authoredShown', 'none');
            await toggle(page, 'authoredStartsShown', true, 'authoredShown', 'block');
        });

        test('a stylesheet rule still decides an element that is visible from the start', async ({ page }) => {
            expect(await page.evaluate(() => getComputedStyle(document.getElementById('cssShown')).display)).toBe('none');
            expect(await page.evaluate(() => document.getElementById('cssShown').style.display)).toBe('');
        });
    });
}
