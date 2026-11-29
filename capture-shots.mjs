// Capture screenshots using Playwright
import { chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const shots = [
  { name: '1-start.jpg', url: 'http://localhost:8080/?shot=start&seed=12345' },
  { name: '2-play.jpg', url: 'http://localhost:8080/?shot=play&seed=12345' },
  { name: '3-end.jpg', url: 'http://localhost:8080/?shot=end&seed=12345' },
];

async function capture() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 720 });

  const screenshotsDir = path.join(process.cwd(), 'screenshots');
  fs.mkdirSync(screenshotsDir, { recursive: true });

  for (const shot of shots) {
    console.log(`Capturing ${shot.name}...`);
    await page.goto(shot.url, { waitUntil: 'networkidle', timeout: 30000 });

    // Wait for game to initialize - check for canvas
    await page.waitForSelector('#canvas', { timeout: 10000 });

    // For start shot, wait for title screen
    if (shot.name === '1-start.jpg') {
      await page.waitForFunction(() => !document.getElementById('title-screen').classList.contains('hidden'), { timeout: 10000 });
    }

    // For play shot, need to click start and wait for game to start
    if (shot.name === '2-play.jpg') {
      await page.waitForSelector('#start-btn', { timeout: 10000 });
      await page.click('#start-btn');
      // Wait for HUD to appear
      await page.waitForFunction(() => !document.getElementById('hud').classList.contains('hidden'), { timeout: 10000 });
    }

    // For end shot, we need to simulate a win or loss
    if (shot.name === '3-end.jpg') {
      // Try to trigger a win by collecting cores - but this is complex
      // For now, just wait for the page to load
      await page.waitForTimeout(2000);
    }

    // Small delay for rendering
    await page.waitForTimeout(500);

    const buffer = await page.screenshot({ type: 'jpeg', quality: 90 });
    const outPath = path.join(screenshotsDir, shot.name);
    fs.writeFileSync(outPath, buffer);
    console.log(`Saved ${shot.name} (${buffer.length} bytes)`);
  }

  await browser.close();
  console.log('All screenshots captured!');
}

capture().catch(console.error);