// MSG_INPUT is dispatched from beforeinput, so returning false from msgProc
// must block the edit before the DOM is mutated (and before the value
// binding or MSG_INPUT_COMPLETE ever see it).

const { test, expect } = require('@playwright/test');

for (const script of ['wakapac.js', 'wakapac.min.js']) {
    test.describe(`${script}: msgProc can cancel MSG_INPUT`, () => {
        test.beforeEach(async ({ page }) => {
            await page.goto('/');
            await page.setContent('<div id="app"><input id="digitsInput" data-pac-bind="value: digits"></div>');
            await page.addScriptTag({ url: `/${script}` });
            await page.evaluate(() => {
                window.app = window.wakaPAC('#app', {
                    digits: '',
                    msgProc(event) {
                        if (event.message === wakaPAC.MSG_INPUT && event.wParam > 0 && !/^\d+$/.test(event.detail.text)) {
                            return false;
                        }
                    }
                });
            });
        });

        test('returning false blocks the edit; other input still applies', async ({ page }) => {
            const input = page.locator('#digitsInput');
            await input.click();
            await page.keyboard.type('1a2b3');

            await expect(input).toHaveValue('123');
            expect(await page.evaluate(() => window.app.digits)).toBe('123');
        });
    });
}
