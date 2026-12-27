// Runs the same tests against the deployed GitHub Pages site: npx playwright test -c playwright.live.config.js
import base from './playwright.config.js';
export default { ...base, webServer: undefined, use: { ...base.use, baseURL: 'https://itsbonniehuang.github.io/english-review-lab/' } };
