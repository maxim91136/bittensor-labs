// ===== Top Validators Display Module (ES6) =====
// Display card showing top 10 validators with ranking changes

import { esc, updatedText, fetchAgo, rankMap, rankDelta, rankArrow } from './shared.js';

/**
 * Load and display top 10 validators with ranking changes
 * @param {HTMLElement} displayList - The tbody element to populate
 */
export async function loadTopValidatorsDisplay(displayList) {
  if (!displayList) return;

  try {
    // Fetch current data and history in parallel
    const [currentRes, history] = await Promise.all([
      fetch('/api/top_validators'),
      fetchAgo('/api/top_validators_history', ['1d'])
    ]);

    if (!currentRes.ok) throw new Error('Failed to fetch top validators');
    const data = await currentRes.json();

    const topValidators = data.top_validators || [];
    if (topValidators.length === 0) {
      displayList.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;">No validator data available</td></tr>';
      return;
    }

    const yesterday = rankMap(history.ago['1d']);

    // Display TOP 10 with ranking changes
    const rows = topValidators.slice(0, 10).map((v, idx) => {
      const rank = idx + 1;
      const name = v.name || `Validator ${rank}`;
      const stake = v.stake_formatted || '—';
      const dominance = v.dominance != null && isFinite(Number(v.dominance)) ? `${Number(v.dominance).toFixed(2)}%` : '—';
      const nominators = v.nominators != null ? v.nominators.toLocaleString('en-US') : '—';

      return `<tr>
        <td class="rank-col">${rank}${rankArrow(rankDelta(yesterday, v.hotkey, rank))}</td>
        <td class="validator-col">${esc(name)}</td>
        <td class="stake-col">${esc(stake)}</td>
        <td class="dominance-col">${dominance}</td>
        <td class="nominators-col">${nominators}</td>
      </tr>`;
    }).join('');

    displayList.innerHTML = rows;

    // Update timestamp from API data
    const updateEl = document.getElementById('validatorsUpdate');
    if (updateEl) updateEl.textContent = updatedText(data.last_updated);
  } catch (err) {
    console.error('Error loading top validators:', err);
    displayList.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:20px;">Error loading validator data</td></tr>';
  }
}

/**
 * Initialize top validators display card
 * @returns {Function|null} The refresh function, or null if elements not found
 */
export function initTopValidatorsDisplay() {
  const displayTable = document.getElementById('topValidatorsDisplayTable');
  const displayList = document.getElementById('topValidatorsDisplayList');

  if (!displayTable || !displayList) return null;

  // Initial load
  loadTopValidatorsDisplay(displayList);

  // Return the refresh function for external use
  return () => loadTopValidatorsDisplay(displayList);
}
