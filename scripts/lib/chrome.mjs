// Starts Chrome: a local one when there is one, and the serverless build on Vercel.
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

export async function launch() {
  const base = { headless: 'shell', args: process.env.CI ? ['--no-sandbox'] : [] };
  const local = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((f) => f && existsSync(f));
  if (local && !process.env.VERCEL) return puppeteer.launch({ ...base, executablePath: local });
  const { default: chromium } = await import('@sparticuz/chromium');
  return puppeteer.launch({ args: await puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }), executablePath: await chromium.executablePath(), headless: 'shell' });
}
