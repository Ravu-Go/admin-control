import base from './playwright.config';
export default { ...base, testDir: './tests', use: { ...(base.use ?? {}), launchOptions: { executablePath: '/opt/pw-browsers/chromium' } } };
