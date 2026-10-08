import { startDirectAccessScheduler, runDirectAccessCollectorOnce } from './scheduler/collectorRun.js';
import { directAccessConfig } from './config/directAccessConfig.js';

export const startDirectAccessModule = () => startDirectAccessScheduler();

export { runDirectAccessCollectorOnce, directAccessConfig };

export default startDirectAccessModule;
