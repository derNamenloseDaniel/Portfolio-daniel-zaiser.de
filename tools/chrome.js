/**
 * Launch options for a Chrome that never opens a window, shared by the picture tools.
 * Order: CHROME_PATH, the chrome-headless-shell puppeteer keeps in its cache, an installed
 * Chrome (Linux as on GitHub Actions, then Windows).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const cached = () => {
  const root = path.join(os.homedir(), '.cache', 'puppeteer', 'chrome-headless-shell');
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root).sort().reverse().flatMap((version) =>
    fs.readdirSync(path.join(root, version)).flatMap((dir) =>
      ['chrome-headless-shell', 'chrome-headless-shell.exe'].map((exe) => path.join(root, version, dir, exe)),
    ),
  );
};

module.exports = (args = []) => {
  const executablePath = [
    process.env.CHROME_PATH,
    ...cached(),
    '/usr/bin/google-chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ].find((file) => file && fs.existsSync(file));
  if (!executablePath) throw new Error('No Chrome found, set CHROME_PATH');
  return {
    executablePath,
    headless: /headless-shell/.test(executablePath) ? 'shell' : true,
    args: ['--mute-audio', '--hide-scrollbars', ...args],
  };
};
