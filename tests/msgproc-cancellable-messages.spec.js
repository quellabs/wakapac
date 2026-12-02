// Regression coverage: keyboard, wheel and mouse-button messages must stay
// cancellable via msgProc returning false. They were silently dropped from
// CANCELLABLE_MESSAGES when their declarative data-pac-bind types were
// removed, because the set was derived from GENERIC_EVENT_BINDING_MESSAGES.

const { test, expect } = require('@playwright/test');

const DOM_EVENTS = ['keydown', 'keyup', 'wheel', 'mousedown', 'mouseup'];

for (const script of ['wakapac.js', 'wakapac.min.js']) {
    test.describe(`${script}: keyboard, wheel and button messages are cancellable`, () => {
        test.beforeEach(async ({ page }) => {
            await page.goto('/');
            await page.setContent('<div id="app" tabindex="0" style="width:300px;height:200px"></div>');
            await page.addScriptTag({ url: `/${script}` });
            await page.evaluate((domEvents) => {
                const cancelled = [
                    wakaPAC.MSG_KEYDOWN, wakaPAC.MSG_KEYUP, wakaPAC.MSG_MOUSEWHEEL,
                    wakaPAC.MSG_LBUTTONDOWN, wakaPAC.MSG_MBUTTONDOWN, wakaPAC.MSG_RBUTTONDOWN,
                    wakaPAC.MSG_LBUTTONUP, wakaPAC.MSG_MBUTTONUP, wakaPAC.MSG_RBUTTONUP
                ];

                window.cancelMessages = false;
                window.prevented = [];

                window.wakaPAC('#app', {
                    msgProc(event) {
                        if (window.cancelMessages && cancelled.includes(event.message)) {
                            return false;
                        }
                    }
                });

                // Registered after wakaPAC's own document/window listeners, so
                // these observe the event after msgProc has had its say.
                for (const type of domEvents) {
                    window.addEventListener(type, (event) => {
                        window.prevented.push(`${type}${event.button !== undefined ? ':' + event.button : ''}=${event.defaultPrevented}`);
                    });
                }
            }, DOM_EVENTS);
        });

        async function fireInput(page) {
            await page.locator('#app').focus();
            await page.keyboard.down('a');
            await page.keyboard.up('a');
            await page.mouse.move(100, 100);
            await page.mouse.wheel(0, 50);

            for (const button of ['left', 'middle', 'right']) {
                await page.mouse.down({ button });
                await page.mouse.up({ button });
            }

            return page.evaluate(() => window.prevented);
        }

        const expected = (prevented) => [
            `keydown=${prevented}`, `keyup=${prevented}`,
            `wheel:0=${prevented}`,
            `mousedown:0=${prevented}`, `mouseup:0=${prevented}`,
            `mousedown:1=${prevented}`, `mouseup:1=${prevented}`,
            `mousedown:2=${prevented}`, `mouseup:2=${prevented}`
        ];

        test('returning false prevents the browser default', async ({ page }) => {
            await page.evaluate(() => { window.cancelMessages = true; });
            expect(await fireInput(page)).toEqual(expected(true));
        });

        test('not returning false leaves the browser default alone', async ({ page }) => {
            expect(await fireInput(page)).toEqual(expected(false));
        });
    });
}
