// ===== Chart Ink (ES6) =====
// Text and grid colours of all charts, matching the light or dark page.

export function chartInk() {
  return globalThis.document?.body?.classList?.contains('light-bg')
    ? { text: '#475569', grid: 'rgba(15, 23, 42, 0.08)' }
    : { text: '#94a3b8', grid: 'rgba(148, 163, 184, 0.12)' };
}

/** Repaint charts that are already drawn, after the theme was switched. */
export function recolorCharts() {
  const ink = chartInk();
  for (const chart of Object.values(globalThis.Chart?.instances || {})) {
    for (const scale of Object.values(chart.options.scales || {})) {
      if (scale.ticks) scale.ticks.color = ink.text;
      if (scale.title) scale.title.color = ink.text;
      if (scale.grid && scale.grid.display !== false) scale.grid.color = ink.grid;
    }
    const labels = chart.options.plugins?.legend?.labels;
    if (labels) labels.color = ink.text;
    chart.update('none');
  }
}
