// Top Validators History API: snapshots of the ranking. Parameters: see functions/_shared/history.js
import { historyEndpoint } from '../_shared/history.js';

export const onRequest = historyEndpoint('top_validators_history', 'validators');
