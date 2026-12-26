import { expect, test } from '@playwright/test';

const BEFORE_FIRST_MESSAGE_MS = 100;
const WHOLE_SCENE_MS = 10000;
const SHORT_PHONE_SCREEN = { width: 412, height: 480 };
const LANDSCAPE_PHONE_SCREEN = { width: 740, height: 200 };
const SCENE_END = '.scene .sms, .scene .bubble, .scene .letter, .scene .calm';

test('with reduced motion the home scene shows its last frame at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const part of await page.locator(SCENE_END).all()) {
    await expect(part).toHaveCSS('opacity', '1', { timeout: BEFORE_FIRST_MESSAGE_MS });
  }
});

test('the home scene waits until its messages are on screen to play', async ({ page }) => {
  await page.setViewportSize(SHORT_PHONE_SCREEN);
  await page.goto('/');
  const sceneStates = () =>
    page
      .locator('.scene')
      .evaluate((scene) => [
        ...new Set(scene.getAnimations({ subtree: true }).map((animation) => animation.playState)),
      ]);
  expect(await sceneStates()).toEqual(['paused']);
  await page.locator('.scene').scrollIntoViewIfNeeded();
  await expect(page.locator('.scene .sms').last()).toHaveCSS('opacity', '1', {
    timeout: WHOLE_SCENE_MS,
  });
});

test('the home scene also plays where its messages never fit whole', async ({ page }) => {
  await page.setViewportSize(LANDSCAPE_PHONE_SCREEN);
  await page.goto('/');
  await page.locator('.scene .sms').nth(1).scrollIntoViewIfNeeded();
  await expect(page.locator('.scene .stamp')).toHaveCSS('opacity', '1', {
    timeout: WHOLE_SCENE_MS,
  });
});
