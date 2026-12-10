// ===== Network statistics card (moved out of script.js unchanged) =====
import { formatNumber, formatFull, formatExact, roundUpTo2 } from './utils.js';
import { fetchCirculatingSupply } from './priceFetchers.js';
import {
  startHalvingCountdown,
  generateHalvingThresholds,
  findNextThresholdIndex,
  rotateToThreshold,
  saveLastHalving
} from './halvingCountdown.js';

// tryUpdateMarketCapAndFDV needs the last price held by script.js, so it is passed in.
export async function updateNetworkStats(data, { tryUpdateMarketCapAndFDV = () => {} } = {}) {
  if (!data) return; // Keep previous values on API failure
  // Keep previous supply snapshot for delta-based emission fallback and crossing detection
  const prevSupplyTs = window._prevSupplyTs ?? null;
  const prevHalvingSupply = (window._prevHalvingSupply !== undefined) ? window._prevHalvingSupply : null;
  const prevHalvingTs = window._prevHalvingTs ?? null;
  const nowTs = Date.now();
  const elements = {
    blockHeight: document.getElementById('blockHeight'),
    subnets: document.getElementById('subnets'),
    emission: document.getElementById('emission'),
    totalNeurons: document.getElementById('totalNeurons'),
    validators: document.getElementById('validators'),
    circulatingSupply: document.getElementById('circulatingSupply'),
    progress: document.querySelector('.stat-progress')
  };

    if (data.blockHeight !== undefined) {
      if (elements.blockHeight) {
        elements.blockHeight.textContent = formatFull(data.blockHeight);
        elements.blockHeight.classList.remove('skeleton-text');
      }
      // Update Block Height tooltip
      const blockHeightBadge = document.querySelector('#blockHeightCard .info-badge');
      if (blockHeightBadge) {
        const tooltipLines = [
          'Current block height of the Bittensor blockchain',
          `Block: ${formatFull(data.blockHeight)}`,
          'Source: Network API'
        ];
        if (data.last_issuance_ts) {
          tooltipLines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
        }
        blockHeightBadge.setAttribute('data-tooltip', tooltipLines.join('\n'));
      }
    }
    if (data.subnets !== undefined) {
      if (elements.subnets) {
  // Subtract 1 to exclude Subtensor (subnet 0) from the displayed subnet count
        const displaySubnets = data.subnets > 0 ? data.subnets - 1 : 0;
        elements.subnets.textContent = formatFull(displaySubnets);
        elements.subnets.classList.remove('skeleton-text');
      }
      // Update Subnets tooltip with source + timestamp
      const subnetsBadge = document.querySelector('#subnetsCard .info-badge');
      if (subnetsBadge) {
        const lines = ['Active subnets in the Bittensor network (the root network SN0 is not counted)', '', 'Source: Bittensor SDK (on-chain)'];
        if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
        subnetsBadge.setAttribute('data-tooltip', lines.join('\n'));
      }
    }
    if (data.validators !== undefined) {
      if (elements.validators) {
        elements.validators.textContent = formatFull(data.validators);
        elements.validators.classList.remove('skeleton-text');
      }
      // Update Validators tooltip with source + timestamp
      const validatorsBadge = document.querySelector('#validatorsCard .info-badge');
      if (validatorsBadge) {
        const lines = ['Number of active validators securing the network', '', 'Source: Bittensor SDK (on-chain)'];
        if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
        validatorsBadge.setAttribute('data-tooltip', lines.join('\n'));
      }
    }
    // Show the projection average when available (more accurate for halving)
    if (elements.emission) {
      // Use emission from next halving estimate (GPS-based, tracks current methodology)
      if (data && data.halving_estimates && data.halving_estimates.length > 1) {
        const nextHalving = data.halving_estimates[1]; // Next halving (current is [0])
        const emissionUsed = Number(nextHalving.emission_used);
        const roundedUp = roundUpTo2(emissionUsed);
        elements.emission.textContent = roundedUp.toFixed(2);

        // Build tooltip with GPS methodology
        const method = nextHalving.method || 'unknown';
        const gpsStage = nextHalving.gps_stage || 'unknown';
        const days = method.replace('emission_', '').replace(/d$/, '');
        const methodLabel = method === 'empirical_halved' ? 'measured before the halving, halved' : `${days}-day average`;
        elements.emission.title = `Emission per day (${methodLabel}): ${formatExact(emissionUsed)} TAO`;
      } else if (data && data.avg_emission_for_projection !== undefined && data.avg_emission_for_projection !== null) {
        // Fallback to avg_emission_for_projection
        const avgVal = Number(data.avg_emission_for_projection);
        const roundedUp = roundUpTo2(avgVal);
        elements.emission.textContent = roundedUp.toFixed(2);
        elements.emission.title = `Avg emission used for projection (${data.projection_method ?? 'unknown'}) — exact: ${formatExact(avgVal)} TAO/day`;
      } else if (data && (data.emission !== undefined && data.emission !== null)) {
        // /api/network may deliver a formatted string such as '7,200'
        const emissionVal = Number(String(data.emission).replace(/,/g, ''));
        const roundedUp2 = roundUpTo2(emissionVal);
        elements.emission.textContent = roundedUp2.toFixed(2);
        elements.emission.title = `Reported emission (static) from /api/network — exact: ${formatExact(emissionVal)} TAO/day`;
      } else {
        elements.emission.textContent = '—';
        elements.emission.title = '';
      }
      elements.emission.classList.remove('skeleton-text');

      // Update the emission card info-badge tooltip with projection metadata (if available)
      try {
        const emissionBadge = document.querySelector('#emissionCard .info-badge');
        if (emissionBadge) {
          const lines = [];

          // Show GPS methodology if halving estimates available
          if (data && data.halving_estimates && data.halving_estimates.length > 1) {
            const nextHalving = data.halving_estimates[1];
            const method = nextHalving.method || 'unknown';
            const gpsStage = nextHalving.gps_stage || 'unknown';
            const confidence = nextHalving.confidence || data.projection_confidence || 'unknown';

            // Method label
            const methodLabel = method === 'empirical_halved' ? 'measured before the halving, then halved' :
                               method.startsWith('emission_') ? `${method.replace('emission_', '').replace(/d$/, '')}-day moving average` :
                               method;

            // GPS stage label
            const stageLabels = {
              'post_halving_stabilization': 'settling after the halving (first 7 days)',
              'terminal_approach_transition': 'transition, close to the halving',
              'long_range_transition': 'transition, far from the halving',
              'terminal_approach': 'close to the halving (under 7 days)',
              'long_range': 'far from the halving (over 7 days)'
            };
            const stageLabel = stageLabels[gpsStage] || gpsStage.replace(/_/g, ' ');

            lines.push('Daily emission used for the halving forecast.');
            lines.push('');
            lines.push(`Method: ${methodLabel}`);
            lines.push(`Phase: ${stageLabel}`);
            lines.push(`Confidence: ${confidence}`);
            lines.push('');
            lines.push('Source: Bittensor chain (calculated)');
          } else if (data && data.avg_emission_for_projection !== undefined && data.avg_emission_for_projection !== null) {
            lines.push('Avg emission rate used for halving projections');
            lines.push('Based on our own issuance history');
            lines.push('');
            lines.push('Source: Bittensor SDK (calculated)');
          } else if (data && data.emission !== undefined && data.emission !== null) {
            lines.push('Reported emission rate (static)');
            lines.push('');
            lines.push('Source: Bittensor SDK (on-chain)');
          } else {
            lines.push('Emission: unavailable');
          }

          if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
          emissionBadge.setAttribute('data-tooltip', lines.join('\n'));
        }
      } catch (e) {
        if (window._debug) console.debug('Failed to set emission info-badge tooltip', e);
      }
    }
    if (data.totalNeurons !== undefined) {
      if (elements.totalNeurons) {
        elements.totalNeurons.textContent = formatFull(data.totalNeurons);
        elements.totalNeurons.classList.remove('skeleton-text');
      }
      // Update Neurons tooltip with source + timestamp
      const neuronsBadge = document.querySelector('#neuronsCard .info-badge');
      if (neuronsBadge) {
        const lines = ['Total number of neurons in the network', '', 'Source: Bittensor SDK (on-chain)'];
        if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
        neuronsBadge.setAttribute('data-tooltip', lines.join('\n'));
      }
    }

  const circSupply = await fetchCirculatingSupply();
  const supplyEl = document.getElementById('circulatingSupply');
  if (supplyEl && circSupply) {
    const current = (circSupply / 1_000_000).toFixed(2);
    supplyEl.textContent = `${current}M τ`;
    supplyEl.title = `Source: ${window._circSupplySource || 'unknown'} — ${formatExact(circSupply)} TAO`;
    window.circulatingSupply = circSupply;
    // Save the timestamp and previous supply for next update
    window._prevSupplyTs = nowTs;
    // debug: mark that we have circ supply from external source
    if (window._circSupplySource && window._debug) console.debug('circ supply source:', window._circSupplySource);
    // Update Circ Supply tooltip with source + timestamp
    const circBadge = document.querySelector('#circSupplyCard .info-badge');
    if (circBadge) {
      const source = window._circSupplySource || 'Taostats';
      const lines = [
        'Current circulating supply of TAO tokens',
        `Exact: ${formatExact(circSupply)} TAO`,
        '',
        `Source: ${source}`
      ];
      if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
      circBadge.setAttribute('data-tooltip', lines.join('\n'));
    }
  } else {
    const emissionPerBlock = 1;
    let fallbackSupply = typeof data.blockHeight === 'number' && data.blockHeight > 0
      ? data.blockHeight * emissionPerBlock
      : null;
    if (supplyEl && fallbackSupply) {
      const current = (fallbackSupply / 1_000_000).toFixed(2);
      supplyEl.textContent = `${current}M τ`;
      supplyEl.title = `Source: fallback — ${formatExact(fallbackSupply)} TAO`;
      window.circulatingSupply = fallbackSupply;
      window._prevSupplyTs = nowTs;
      if (window._debug) console.debug('circ supply fallback to block-derived supply');
      // Update Circ Supply tooltip (fallback)
      const circBadge = document.querySelector('#circSupplyCard .info-badge');
      if (circBadge) {
        const lines = [
          'Current circulating supply of TAO tokens',
          `Exact: ${formatExact(fallbackSupply)} TAO`,
          '',
          'Source: Block-derived (fallback)'
        ];
        if (data.last_issuance_ts) lines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
        circBadge.setAttribute('data-tooltip', lines.join('\n'));
      }
    }
  }
  tryUpdateMarketCapAndFDV();

  // Choose the supply value used for Halving calculations:
  // Prefer on-chain `totalIssuanceHuman` returned by /api/network, otherwise fallback to Taostats circulating supply.
  // Halving uses on-chain TotalIssuance when available, otherwise we fall back to circulatingSupply
  const supplyForHalving = (data && data.totalIssuanceHuman !== undefined && data.totalIssuanceHuman !== null)
    ? Number(data.totalIssuanceHuman)
    : (window.circulatingSupply ?? null);
  if (data && data.totalIssuanceHuman !== undefined && data.totalIssuanceHuman !== null) {
    window._halvingSupplySource = 'on-chain';
    if (window._debug) console.debug('Halving: using on-chain totalIssuanceHuman for halving calculation', Number(data.totalIssuanceHuman));
  } else {
    window._halvingSupplySource = (window._circSupplySource || 'taostats');
    if (window._debug) console.debug('Halving: falling back to circulatingSupply for halving calculation');
  }

  // Use generated thresholds to support future halving events (first threshold only)
  const thresholds = generateHalvingThresholds(21_000_000, 6);
  window.halvingThresholds = thresholds;
  // Determine the active threshold index for the current supply
  const currentSupplyForHalving = Number(supplyForHalving ?? 0);
  // Store previous index for crossing detection
  const prevHalvingIndex = window._halvingIndex ?? 0;
  window._halvingIndex = findNextThresholdIndex(thresholds, currentSupplyForHalving);
  const HALVING_SUPPLY = thresholds.length ? thresholds[window._halvingIndex] : 10_500_000;
  // For crossing detection, use the PREVIOUS threshold (not the new one!)
  const PREV_HALVING_THRESHOLD = thresholds[prevHalvingIndex];
  // Prefer avg_emission_for_projection returned by /api/network for both
  // display and halving projection logic. Fall back to `emission` (static)
  // when projection average is not available.
  let emissionPerDay = null;
  let emissionSource = 'unknown';
  if (data && (data.avg_emission_for_projection !== undefined && data.avg_emission_for_projection !== null)) {
    emissionPerDay = Number(data.avg_emission_for_projection);
    emissionSource = 'projection_avg';
    if (window._debug) console.debug('Using avg_emission_for_projection from /api/network:', emissionPerDay, 'TAO/day');
  } else if (data && (data.emission !== undefined && data.emission !== null)) {
    emissionPerDay = typeof data.emission === 'string'
      ? parseFloat(data.emission.replace(/,/g, ''))
      : Number(data.emission);
    emissionSource = 'static_emission';
    if (Number.isFinite(emissionPerDay) && emissionPerDay > 0 && window._debug) {
      console.debug('Emission from /api/network used (static):', emissionPerDay, 'TAO/day');
    }
  }
  // fallback: estimate emission from previous supply snapshot
  // Use previous halving supply snapshot when available so we estimate emission for the same supply basis.
  // Use previous halving snapshot if present for a consistent emission estimate.
  // Use the previous snapshot for the same selected source for consistent delta estimates
  const basePrevSupply = (window._prevSupplyForHalving !== undefined && window._prevSupplyForHalving !== null)
    ? window._prevSupplyForHalving
    : (prevHalvingSupply ?? (window._prevCircSupply ?? null));
  const basePrevTs = prevHalvingSupply !== null ? prevHalvingTs : prevSupplyTs;
  if ((!emissionPerDay || !Number.isFinite(emissionPerDay) || emissionPerDay <= 0) && basePrevSupply !== null && basePrevTs) {
    const supplyDelta = Number((supplyForHalving ?? window.circulatingSupply)) - Number(basePrevSupply);
    const msDelta = nowTs - basePrevTs;
    if (msDelta > 0) {
      const daysDelta = msDelta / (24 * 60 * 60 * 1000);
      const estimate = supplyDelta / daysDelta;
      if (Number.isFinite(estimate) && estimate > 0) {
        emissionPerDay = estimate;
        if (window._debug) console.debug('Emission fallback estimate from supply delta:', emissionPerDay, 'TAO/day');
      }
    }
  }
  // If we couldn't infer emission and there was no previous snapshot to compare, log for debugging
  if ((!emissionPerDay || !Number.isFinite(emissionPerDay) || emissionPerDay <= 0) && (!basePrevSupply || !basePrevTs)) {
    if (window._debug) console.debug('Emission estimate unavailable: no /api/network emission and no previous halving snapshot to estimate from');
  }

  // Compute halving date simply by remaining supply / emission per day
  const remaining = (supplyForHalving !== null && supplyForHalving !== undefined) ? (HALVING_SUPPLY - supplyForHalving) : null;
  // halvingThresholds already generated above
  // detect crossing: previous < OLD_threshold <= current (use PREV_HALVING_THRESHOLD!)
  const prevHalvingSupplyForCrossing = (window._prevSupplyForHalving !== undefined && window._prevSupplyForHalving !== null)
    ? window._prevSupplyForHalving
    : ((window._prevHalvingSupply !== undefined) ? window._prevHalvingSupply : (window._prevCircSupply ?? null));
  const crossing = prevHalvingSupplyForCrossing !== null && prevHalvingSupplyForCrossing < PREV_HALVING_THRESHOLD && supplyForHalving >= PREV_HALVING_THRESHOLD;
  if (crossing) {
    // record last halving with timestamp (ms) and persist to localStorage
    // Save the threshold we just CROSSED (not the next one!)
    const halvingTimestamp = Date.now();
    saveLastHalving(PREV_HALVING_THRESHOLD, halvingTimestamp);
    window.halvingJustHappened = { threshold: PREV_HALVING_THRESHOLD, at: new Date(halvingTimestamp) };
    // UI: quick animation on pill, if present
    const pill = document.querySelector('.halving-pill');
    if (pill) {
      pill.classList.add('just-halved');
      setTimeout(() => pill.classList.remove('just-halved'), 8000);
    }
    // Don't set halvingDate here - let it fall through to calculate NEXT halving below
  }

  // Always calculate next halving if we have remaining supply (even after crossing!)
  if (remaining !== null && remaining > 0) {
    // Use ETA from backend if available (more accurate, uses historical emission data)
    if (data && Array.isArray(data.halving_estimates) && data.halving_estimates.length > 0) {
      // Find first estimate with remaining > 0 (skip past halvings!)
      const nextEstimate = data.halving_estimates.find(est => est.remaining > 0);
      const nextHalvingEta = nextEstimate?.eta;
      if (nextHalvingEta) {
        window.halvingDate = new Date(nextHalvingEta);
        if (window._debug) console.debug('Using backend ETA for next halving:', nextHalvingEta);
      } else if (emissionPerDay && emissionPerDay > 0) {
        // Fallback to local calculation if backend ETA missing
        window.halvingDate = rotateToThreshold(thresholds, window._halvingIndex, currentSupplyForHalving, emissionPerDay);
        if (window._debug) console.debug('Backend ETA missing, using local calculation');
      } else {
        window.halvingDate = null;
      }
    } else if (emissionPerDay && emissionPerDay > 0) {
      // Fallback: no backend estimates available
      window.halvingDate = rotateToThreshold(thresholds, window._halvingIndex, currentSupplyForHalving, emissionPerDay);
    } else {
      window.halvingDate = null;
    }
  } else {
    window.halvingDate = null;
  }

  // update pill tooltip and include projection metadata (method, confidence, sample)
  // Precompute avg emission (if available) so tooltip logic can reference it safely
  const avg = (data && (data.avg_emission_for_projection !== undefined && data.avg_emission_for_projection !== null))
    ? Number(data.avg_emission_for_projection)
    : (data && (data.emission !== undefined && data.emission !== null) ? Number(data.emission) : null);
  const halvingPill = document.querySelector('.halving-pill');
  if (halvingPill) {
    const remainingSafe = Math.max(0, remaining || 0);
    const halvingSourceLabel = (window._halvingSupplySource === 'on-chain') ? 'On-chain (TotalIssuance)' : 'Taostats (circulating_supply)';
    const halvingLines = [
      `Next threshold: ${formatExact(HALVING_SUPPLY)} TAO`,
      `Remaining: ${formatExact(remainingSafe)} TAO`,
      `Source: ${halvingSourceLabel}`
    ];
    // Use last_halving from data (API) or fallback to window._lastHalving (halving module)
    const lastHalving = (data && data.last_halving) || window._lastHalving;
    if (lastHalving) {
      const dt = new Date(lastHalving.at);
      // Format UTC time explicitly
      const year = dt.getUTCFullYear();
      const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const day = String(dt.getUTCDate()).padStart(2, '0');
      const hours = String(dt.getUTCHours()).padStart(2, '0');
      const mins = String(dt.getUTCMinutes()).padStart(2, '0');
      const secs = String(dt.getUTCSeconds()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day} ${hours}:${mins}:${secs} UTC`;

      // Pre-halving emission: use actual measured value from backend (Doug's Cheat)
      // Fallback to doubling current emission if not available
      const preHalvingEmission = (data && data.pre_halving_emission) ? data.pre_halving_emission : (avg !== null ? avg * 2 : null);
      if (preHalvingEmission !== null) {
        halvingLines.push(`Last reached: ${formatNumber(lastHalving.threshold)} → ${dateStr} → Avg emission used: ${formatExact(preHalvingEmission)} TAO/day`);
      } else {
        halvingLines.push(`Last reached: ${formatNumber(lastHalving.threshold)} @ ${dateStr}`);
      }
    }

    // Add projection metadata from /api/network if available
    if (data) {
      const method = data.projection_method ?? (data.avg_emission_for_projection ? 'projection' : 'unknown');
      const confidence = data.projection_confidence ?? 'unknown';
      halvingLines.push(`Halving projection confidence: ${confidence}`);

      // Helper to format ETA as ISO UTC date+time
      const formatEtaFromMs = (etaMs) => {
        const d = new Date(etaMs);
        const year = d.getUTCFullYear();
        const month = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        const hours = String(d.getUTCHours()).padStart(2, '0');
        const mins = String(d.getUTCMinutes()).padStart(2, '0');
        return `${year}-${month}-${day} ${hours}:${mins} UTC`;
      };

      // Get all emission values for alternatives
      const emission7d = data.emission_7d;
      const emission30d = data.emission_30d;
      const emission86d = data.emission_86d;
      const baseTimeMs = data.last_issuance_ts ? data.last_issuance_ts * 1000 : Date.now();

      // Determine method label for display with GPS indicators
      const getMethodLabel = (m) => {
        if (m === 'emission_86d') return '86d';
        if (m === 'emission_30d') return '30d';
        if (m === 'emission_7d') return '7d';
        if (m === 'empirical_halved') return 'Doug\'s Cheat';
        if (m === 'theoretical') return 'Theoretical';
        return m ? m.replace('emission_', '') : '?';
      };

      // Get GPS stage emoji and label
      const getGpsStageLabel = (stage) => {
        if (!stage) return null;
        const stages = {
          'post_halving_stabilization': 'Stage 1: Post-Halving Stabilization',
          'terminal_approach_transition': 'Stage 2: Terminal Approach (Transition)',
          'long_range_transition': 'Stage 2: Long-Range (Transition)',
          'terminal_approach': 'Stage 3: Terminal Approach',
          'long_range': 'Stage 2: Long-Range'
        };
        return stages[stage] || null;
      };

      // Get confidence label with visual indicator
      const getConfidenceLabel = (conf) => {
        if (conf === 'empirical_halved') return '●●●●● Doug\'s Cheat (Empirical)';
        if (conf === 'protocol_defined') return '●●●●● Protocol-Defined';
        if (conf === 'high') return '●●●●○ High';
        if (conf === 'medium') return '●●●○○ Medium';
        if (conf === 'low') return '●●○○○ Low';
        return conf;
      };

      // Include halving projections with all available alternatives
      if (Array.isArray(data.halving_estimates) && data.halving_estimates.length) {
        halvingLines.push('Halving projections:');

        // Filter out already-reached thresholds (remaining <= 0)
        const futureHalvings = data.halving_estimates.filter(h => h.remaining > 0);

        // Determine how many halvings are already completed
        // If first future halving is step=2, then halving #1 is done (current_done=1)
        const currentHalvingsDone = futureHalvings.length > 0 && futureHalvings[0].step !== undefined
          ? futureHalvings[0].step - 1
          : 0;

        futureHalvings.slice(0, 3).forEach((h, idx) => {
          const step = h.step !== undefined ? `#${h.step}` : '';
          const t = formatNumber(h.threshold);
          const usedEmission = h.emission_used;
          const usedEtaMs = h.eta ? new Date(h.eta).getTime() : null;

          // Format: #X threshold - method - ~Xd → date time (emission/day)
          const methodLabel = getMethodLabel(h.method || method);
          const etaDateTime = usedEtaMs ? formatEtaFromMs(usedEtaMs) : '?';
          const daysAway = h.days !== undefined ? `~${Math.round(h.days)}d` : '';
          const rateFormatted = usedEmission ? Math.round(usedEmission).toLocaleString('en-US') : '?';

          halvingLines.push(`${step} ${t} - ${methodLabel} - ${daysAway} → ${etaDateTime} (${rateFormatted}/day)`);
        });

        // Add GPS methodology explanation
        if (futureHalvings.length > 0 && futureHalvings[0]) {
          const first = futureHalvings[0];
          halvingLines.push('');
          halvingLines.push('═══ Triple-Precision GPS Methodology ═══');

          if (first.method === 'empirical_halved') {
            // Doug's Cheat Phase (0-7d post-halving)
            const daysSince = first.days_since_halving !== undefined ? first.days_since_halving.toFixed(1) : '?';
            const daysUntilClean = first.data_clean_in_days !== undefined ? first.data_clean_in_days.toFixed(1) : '?';

            // Calculate pre-halving emission from current emission
            const currentEmission = first.emission_used || 0;
            const preHalvingEmission = currentEmission * 2; // Reverse the halving
            const theoretical = 3600; // Theoretical post-halving value

            halvingLines.push('');
            halvingLines.push('Doug\'s Cheat Active (Stage 1)');
            halvingLines.push(`   └─ ${daysSince}d post-halving | Clean in: ${daysUntilClean}d`);
            halvingLines.push('');
            halvingLines.push('What: Using REAL pre-halving emission from chain history');
            halvingLines.push('Why: 7d/30d averages contaminated with pre-halving data');
            halvingLines.push(`How: Measured ${preHalvingEmission.toFixed(2)} τ/day → halved to ${currentEmission.toFixed(2)} τ/day`);
            halvingLines.push(`     (vs theoretical ${theoretical} - ${((Math.abs(currentEmission - theoretical) / theoretical) * 100).toFixed(2)}% more accurate!)`);
            halvingLines.push('');
            halvingLines.push('Next stages:');
            halvingLines.push('  Day 7-30:  Transition (7d clean, 30d contaminated)');
            halvingLines.push('  Day 30+:   Full GPS (<7d: terminal 7d, >7d: stable 30d)');

          } else if (first.method === 'theoretical') {
            // Theoretical fallback
            halvingLines.push('');
            halvingLines.push('Theoretical Emission (Fallback)');
            halvingLines.push('   └─ Historical data unavailable');
            halvingLines.push('');
            halvingLines.push('Using protocol-defined 7200/2^n τ/day');
            halvingLines.push('Switches to Doug\'s Cheat when history available');

          } else {
            // Normal GPS operation (>30d post-halving)
            halvingLines.push('');
            halvingLines.push('Full GPS Operation (Stage 3)');
            halvingLines.push('   └─ All empirical data clean');
            halvingLines.push('');
            halvingLines.push('Distance-adaptive precision:');
            halvingLines.push('  <30d away: 7d average (real-time precision)');
            halvingLines.push('  >30d away: 30d average (noise-resistant stability)');
          }
        }
      }
    }
    // Use last_issuance_ts from Network API for timestamp
    if (data && data.last_issuance_ts) {
      halvingLines.push(`Last updated: ${new Date(data.last_issuance_ts * 1000).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`);
    }

    halvingPill.setAttribute('data-tooltip', halvingLines.join('\n'));
    // Apply a confidence CSS class to the halving pill so UX can visually
    // indicate projection confidence. Keep classes additive and remove
    // previous ones to avoid class leakage between updates.
    try {
      const conf = (data && data.projection_confidence) ? String(data.projection_confidence).toLowerCase() : null;
      halvingPill.classList.remove('confidence-low', 'confidence-medium', 'confidence-high');
      if (conf === 'low') halvingPill.classList.add('confidence-low');
      else if (conf === 'medium') halvingPill.classList.add('confidence-medium');
      else if (conf === 'high') halvingPill.classList.add('confidence-high');
    } catch (e) {
      if (window._debug) console.debug('Failed to apply halving pill confidence class', e);
    }
  }
  // We intentionally don't add a new stat-card for the halving; keep the pill-only UI.
  // store previous circulating and halving-supply snapshots for next refresh
  window._prevCircSupply = window.circulatingSupply;
  if (supplyForHalving !== null && supplyForHalving !== undefined) {
    window._prevSupplyForHalving = supplyForHalving; // persist the chosen snapshot
    window._prevHalvingSupply = supplyForHalving; // keep legacy var used elsewhere
    window._prevHalvingTs = nowTs;
  }

  // Map preview only contains a thumbnail + button to open interactive map (no KPIs)

  startHalvingCountdown();
}
