const { test, expect } = require('@playwright/test');

for (const bundle of ['wakasync.js', 'wakasync.min.js']) {
    test(`${bundle}: HTTP constants exist before installation and match delivered messages`, async ({ page }) => {
        await page.goto('/');
        await page.addScriptTag({ url: `/plugins/${bundle}` });

        const constants = await page.evaluate(() => {
            const client = new window.WakaSync();
            return ['MSG_HTTP_SUCCESS', 'MSG_HTTP_ERROR', 'MSG_HTTP_ABORT'].map((name) => [
                window.WakaSync[name],
                window.wakaSync[name],
                client[name]
            ]);
        });
        expect(constants).toEqual([
            [8704, 8704, 8704],
            [8705, 8705, 8705],
            [8706, 8706, 8706]
        ]);

        await page.addScriptTag({ url: '/wakapac.js' });
        const results = await page.evaluate(async () => {
            const client = window.wakaSync;
            const host = {
                MSG_PLUGIN: window.wakaPAC.MSG_PLUGIN,
                messages:   [],
                postMessage(...args) {
                    this.messages.push(args);
                }
            };
            const component = {};
            const plugin = client.createPacPlugin(host);
            plugin.onComponentCreated(component, 'app', {});

            client.request = async function () {
                return { value: 'loaded' };
            };
            const successId = component._http.get('/success');
            await new Promise(resolve => setTimeout(resolve, 0));

            client.request = async function () {
                throw Object.assign(new Error('failed'), { response: { status: 503 } });
            };
            const errorId = component._http.post('/error', {});
            await new Promise(resolve => setTimeout(resolve, 0));

            client.request = async function () {
                throw Object.assign(new Error('cancelled'), { name: 'AbortError' });
            };
            const abortId = component._http.get('/abort');
            await new Promise(resolve => setTimeout(resolve, 0));

            return {
                ids:      [successId, errorId, abortId],
                messages: host.messages.map(args => args.slice(0, 4)),
                data:     host.messages[0][4].data,
                statics:  [window.WakaSync.MSG_HTTP_SUCCESS, window.WakaSync.MSG_HTTP_ERROR, window.WakaSync.MSG_HTTP_ABORT],
                instance: [client.MSG_HTTP_SUCCESS, client.MSG_HTTP_ERROR, client.MSG_HTTP_ABORT]
            };
        });

        expect(results.ids).toEqual([1, 2, 3]);
        expect(results.messages).toEqual([
            ['app', results.statics[0], 1, 0],
            ['app', results.statics[1], 2, 503],
            ['app', results.statics[2], 3, 0]
        ]);
        expect(results.instance).toEqual(results.statics);
        expect(results.data).toEqual({ value: 'loaded' });
    });
}

for (const bundle of ['wakasync.js', 'wakasync.min.js']) {
    test(`${bundle}: an HTTP error carries its parsed body as data`, async ({ page }) => {
        await page.route('**/refused', route => route.fulfill({
            status:      422,
            contentType: 'application/json',
            body:        JSON.stringify({ ok: false, message: 'Refused' })
        }));
        await page.route('**/broken', route => route.fulfill({
            status:      500,
            contentType: 'application/json',
            body:        '{not json'
        }));
        await page.goto('/');
        await page.addScriptTag({ url: '/wakapac.js' });
        await page.addScriptTag({ url: `/plugins/${bundle}` });

        const results = await page.evaluate(async () => {
            const client = window.wakaSync;
            const host = {
                MSG_PLUGIN: window.wakaPAC.MSG_PLUGIN,
                messages:   [],
                postMessage(...args) {
                    this.messages.push(args);
                }
            };
            const component = {};
            const plugin = client.createPacPlugin(host);
            plugin.onComponentCreated(component, 'app', {});

            const waitForMessages = async (count) => {
                while (host.messages.length < count) {
                    await new Promise(resolve => setTimeout(resolve, 10));
                }
            };

            // One at a time: a component's new request cancels its pending one.
            component._http.post('/refused', {});
            await waitForMessages(1);
            component._http.get('/broken');
            await waitForMessages(2);

            const rejection = await client.post('/refused', {}).catch(error => error);
            const byUrl = (url) => host.messages.find(args => args[4].url.endsWith(url));

            return {
                refusedStatus: byUrl('/refused')[3],
                refusedData:   byUrl('/refused')[4].data,
                brokenStatus:  byUrl('/broken')[3],
                brokenData:    byUrl('/broken')[4].data === undefined,
                promiseData:   rejection.data,
                promiseCode:   rejection.code
            };
        });

        expect(results.refusedStatus).toBe(422);
        expect(results.refusedData).toEqual({ ok: false, message: 'Refused' });
        expect(results.brokenStatus).toBe(500);
        expect(results.brokenData).toBe(true);
        expect(results.promiseData).toEqual({ ok: false, message: 'Refused' });
        expect(results.promiseCode).toBe('HTTP_422');
    });
}
