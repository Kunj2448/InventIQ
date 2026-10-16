/**
 * Indian Rupee Currency & Date Formatter Utilities for InventIQ
 */

/**
 * Format numerical amount into Indian Rupee currency string
 * Example: 125000 -> ₹1,25,000.00
 * @param {number|string} amount
 * @param {boolean} showDecimals
 */
export const formatCurrency = (amount = 0, showDecimals = true) => {
  const numericAmount = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(numericAmount);
};

/**
 * Format date string into Indian standard date format (DD/MM/YYYY)
 * Example: 2026-08-05 -> 05/08/2026
 * @param {Date|string} dateInput
 */
export const formatDate = (dateInput) => {
  if (!dateInput) return 'N/A';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return 'N/A';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

/**
 * Format datetime string into Indian standard format (DD/MM/YYYY, hh:mm AM/PM)
 * @param {Date|string} dateInput
 */
export const formatDateTime = (dateInput) => {
  if (!dateInput) return 'N/A';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return 'N/A';
  return `${formatDate(d)}, ${d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`;
};

export default {
  formatCurrency,
  formatDate,
  formatDateTime,
};
