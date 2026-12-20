#!/usr/bin/env node
/**
 * Lighthouse against the live GitHub Pages deployment (master prompt Wave F evidence).
 * Does not start a local preview server — uses deploymentConfig site origin + base path.
 */
import { resolveDeploymentConfig } from './lib/deploymentConfig.mjs';
import { runLighthouseCi } from './lib/lighthouseRunner.mjs';

const { siteOrigin, basePath } = resolveDeploymentConfig({ mode: 'production' });
const url = new URL(basePath, siteOrigin).href;

console.log(`Collecting Lighthouse for production: ${url}`);
runLighthouseCi(url, { configPath: 'lighthouserc.production.json' });
