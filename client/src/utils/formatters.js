/**
 * Indian Rupee Currency, Percentage & Timezone-Aware Date Formatter Utilities for InventIQ
 */

export const formatCurrency = (amount = 0, showDecimals = true, currency = 'INR') => {
  if (amount === null || amount === undefined) return 'Unavailable';
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount)) return 'Unavailable';

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency || 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(numericAmount);
};

export const formatCompactCurrency = (amount = 0, currency = 'INR') => {
  if (amount === null || amount === undefined) return 'Unavailable';
  const num = Number(amount);
  if (!Number.isFinite(num)) return 'Unavailable';
  const symbol = currency === 'INR' ? '₹' : `${currency} `;
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);

  if (abs >= 1e7) return `${sign}${symbol}${(abs / 1e7).toFixed(2)}Cr`;
  if (abs >= 1e5) return `${sign}${symbol}${(abs / 1e5).toFixed(2)}L`;
  if (abs >= 1e3) return `${sign}${symbol}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${symbol}${Math.round(abs).toLocaleString('en-IN')}`;
};

export const formatPercentage = (value, decimals = 1) => {
  if (value === null || value === undefined) return 'Unavailable';
  const num = Number(value);
  if (!Number.isFinite(num)) return 'Unavailable';
  return `${num.toFixed(decimals)}%`;
};

export const formatDate = (dateInput, timeZone = 'Asia/Kolkata') => {
  if (!dateInput) return 'N/A';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone,
  }).format(d);
};

export const formatDateTime = (dateInput, timeZone = 'Asia/Kolkata') => {
  if (!dateInput) return 'N/A';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(d);
};

export const pluralize = (count, singular, plural = `${singular}s`) => {
  const num = Number(count);
  return Math.abs(num) === 1 ? singular : plural;
};

export const formatCount = (count, singular, plural = `${singular}s`) => {
  const num = Number(count || 0);
  return `${num.toLocaleString('en-IN')} ${pluralize(num, singular, plural)}`;
};

export default {
  formatCurrency,
  formatCompactCurrency,
  formatPercentage,
  formatDate,
  formatDateTime,
  pluralize,
  formatCount,
};
