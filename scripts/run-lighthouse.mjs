#!/usr/bin/env node
/**
 * Run Lighthouse CI against the preview URL derived from VITE_BASE_PATH (P1-3).
 */
import { resolveDeploymentConfig } from './lib/deploymentConfig.mjs';
import { runLighthouseCi } from './lib/lighthouseRunner.mjs';

const { previewUrl } = resolveDeploymentConfig({ mode: 'production' });
runLighthouseCi(previewUrl);
