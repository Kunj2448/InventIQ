/**
 * Centralized Recharts Design System Configuration
 * Uses CSS variables so charts adapt automatically between Light and Dark themes.
 */
export const CHART_COLORS = {
  primary: 'var(--iq-chart-sales)',
  sales: 'var(--iq-chart-sales)',
  purchases: 'var(--iq-chart-purchases)',
  warning: 'var(--iq-chart-purchases)',
  profit: 'var(--iq-chart-profit)',
  success: 'var(--iq-chart-profit)',
  info: 'var(--iq-info)',
  purple: 'var(--iq-chart-neutral)',
  neutral: 'var(--iq-chart-neutral)',
  grid: 'var(--iq-chart-grid)',
};

export const CHART_AXIS_PROPS = {
  axisLine: false,
  tickLine: false,
  tick: { fontSize: 11, fill: 'var(--iq-muted-foreground)' },
};

export const CHART_GRID_PROPS = {
  strokeDasharray: '3 3',
  vertical: false,
  stroke: 'var(--iq-chart-grid)',
};

export const CHART_TOOLTIP_STYLE = {
  backgroundColor: 'var(--iq-surface-elevated)',
  color: 'var(--iq-foreground)',
  border: '1px solid var(--iq-border)',
  borderRadius: '6px',
  fontSize: '12px',
  boxShadow: 'var(--iq-shadow-md)',
};
