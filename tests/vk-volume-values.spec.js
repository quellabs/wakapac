// VK_VOLUME_* must use the Win32 virtual-key values (0xAD-0xAF). They were
// previously 0xB5-0xB7, which Win32 assigns to VK_LAUNCH_MEDIA_SELECT/APP1/APP2.

const { test, expect } = require('@playwright/test');

for (const script of ['wakapac.js', 'wakapac.min.js']) {
    test(`${script}: VK_VOLUME_* use the Win32 values`, async ({ page }) => {
        await page.goto('/');
        await page.addScriptTag({ url: `/${script}` });

        const values = await page.evaluate(() => [
            wakaPAC.VK_VOLUME_MUTE,
            wakaPAC.VK_VOLUME_DOWN,
            wakaPAC.VK_VOLUME_UP
        ]);

        expect(values).toEqual([0xAD, 0xAE, 0xAF]);
    });
}
