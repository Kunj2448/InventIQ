const AppError = require('./appError');

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const MAX_CUSTOM_RANGE_DAYS = 366;
const SUPPORTED_DASHBOARD_PRESETS = [
  'today',
  'yesterday',
  '7days',
  '30days',
  'this_month',
  'previous_month',
  'custom',
];

function isValidObjectId(value) {
  return Boolean(value && String(value).match(OBJECT_ID_REGEX));
}

function buildSort(sortBy, sortOrder, allowedFields = [], defaultSort = { createdAt: -1, _id: -1 }) {
  if (!sortBy || !allowedFields.includes(sortBy)) {
    return defaultSort;
  }
  const order = sortOrder === 'asc' ? 1 : -1;
  return { [sortBy]: order, _id: order };
}

/**
 * Get YYYY-MM-DD calendar components in a given IANA timezone.
 */
function getDatePartsInTimeZone(date = new Date(), timeZone = 'Asia/Kolkata') {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  return {
    year: Number(parts.find((p) => p.type === 'year')?.value),
    month: Number(parts.find((p) => p.type === 'month')?.value),
    day: Number(parts.find((p) => p.type === 'day')?.value),
  };
}

/**
 * Compute UTC timestamp corresponding to 00:00:00.000 of a local calendar date in `timeZone`.
 */
function getZonedDayStartUtc(year, month, day, timeZone = 'Asia/Kolkata') {
  const utcMidnight = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  try {
    const utcStr = utcMidnight.toLocaleString('en-US', { timeZone: 'UTC' });
    const tzStr = utcMidnight.toLocaleString('en-US', { timeZone });
    const offsetMs = new Date(tzStr).getTime() - new Date(utcStr).getTime();
    return new Date(utcMidnight.getTime() - offsetMs);
  } catch {
    return utcMidnight;
  }
}

function getStartOfDayInTimeZone(date = new Date(), timeZone = 'Asia/Kolkata') {
  try {
    const { year, month, day } = getDatePartsInTimeZone(date, timeZone);
    return getZonedDayStartUtc(year, month, day, timeZone);
  } catch {
    const fallback = new Date(date);
    fallback.setHours(0, 0, 0, 0);
    return fallback;
  }
}

function addCalendarDays(year, month, day, deltaDays) {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

/**
 * Parse and validate dashboard date range + equivalent previous comparison period.
 */
function resolveDashboardDateRange({ preset = '7days', startDate, endDate, timeZone = 'Asia/Kolkata' }) {
  const normalizedPreset = String(preset || '7days').trim();
  if (!SUPPORTED_DASHBOARD_PRESETS.includes(normalizedPreset)) {
    throw new AppError(
      `Unsupported datePreset '${normalizedPreset}'. Supported: ${SUPPORTED_DASHBOARD_PRESETS.join(', ')}`,
      400,
      'INVALID_DATE_RANGE'
    );
  }

  const now = new Date();
  const todayParts = getDatePartsInTimeZone(now, timeZone);
  let rangeStart;
  let rangeEnd;

  if (normalizedPreset === 'today') {
    rangeStart = getZonedDayStartUtc(todayParts.year, todayParts.month, todayParts.day, timeZone);
    const tomorrow = addCalendarDays(todayParts.year, todayParts.month, todayParts.day, 1);
    rangeEnd = new Date(getZonedDayStartUtc(tomorrow.year, tomorrow.month, tomorrow.day, timeZone).getTime() - 1);
  } else if (normalizedPreset === 'yesterday') {
    const yest = addCalendarDays(todayParts.year, todayParts.month, todayParts.day, -1);
    rangeStart = getZonedDayStartUtc(yest.year, yest.month, yest.day, timeZone);
    rangeEnd = new Date(
      getZonedDayStartUtc(todayParts.year, todayParts.month, todayParts.day, timeZone).getTime() - 1
    );
  } else if (normalizedPreset === '7days') {
    const startParts = addCalendarDays(todayParts.year, todayParts.month, todayParts.day, -6);
    const tomorrow = addCalendarDays(todayParts.year, todayParts.month, todayParts.day, 1);
    rangeStart = getZonedDayStartUtc(startParts.year, startParts.month, startParts.day, timeZone);
    rangeEnd = new Date(getZonedDayStartUtc(tomorrow.year, tomorrow.month, tomorrow.day, timeZone).getTime() - 1);
  } else if (normalizedPreset === '30days') {
    const startParts = addCalendarDays(todayParts.year, todayParts.month, todayParts.day, -29);
    const tomorrow = addCalendarDays(todayParts.year, todayParts.month, todayParts.day, 1);
    rangeStart = getZonedDayStartUtc(startParts.year, startParts.month, startParts.day, timeZone);
    rangeEnd = new Date(getZonedDayStartUtc(tomorrow.year, tomorrow.month, tomorrow.day, timeZone).getTime() - 1);
  } else if (normalizedPreset === 'this_month') {
    rangeStart = getZonedDayStartUtc(todayParts.year, todayParts.month, 1, timeZone);
    const tomorrow = addCalendarDays(todayParts.year, todayParts.month, todayParts.day, 1);
    rangeEnd = new Date(getZonedDayStartUtc(tomorrow.year, tomorrow.month, tomorrow.day, timeZone).getTime() - 1);
  } else if (normalizedPreset === 'previous_month') {
    const prevMonthYear = todayParts.month === 1 ? todayParts.year - 1 : todayParts.year;
    const prevMonth = todayParts.month === 1 ? 12 : todayParts.month - 1;
    rangeStart = getZonedDayStartUtc(prevMonthYear, prevMonth, 1, timeZone);
    const thisMonthStart = getZonedDayStartUtc(todayParts.year, todayParts.month, 1, timeZone);
    rangeEnd = new Date(thisMonthStart.getTime() - 1);
  } else {
    // custom
    if (!startDate || !endDate) {
      throw new AppError('Both startDate and endDate are required for custom date range.', 400);
    }
    const parsedStart = new Date(startDate);
    const parsedEnd = new Date(endDate);
    if (Number.isNaN(parsedStart.getTime()) || Number.isNaN(parsedEnd.getTime())) {
      throw new AppError('Invalid startDate or endDate format.', 400);
    }
    const sParts = getDatePartsInTimeZone(parsedStart, timeZone);
    const eParts = getDatePartsInTimeZone(parsedEnd, timeZone);
    const eNext = addCalendarDays(eParts.year, eParts.month, eParts.day, 1);

    rangeStart = getZonedDayStartUtc(sParts.year, sParts.month, sParts.day, timeZone);
    rangeEnd = new Date(getZonedDayStartUtc(eNext.year, eNext.month, eNext.day, timeZone).getTime() - 1);

    if (rangeStart > rangeEnd) {
      throw new AppError('startDate cannot be after endDate.', 400);
    }
    const diffDays = (rangeEnd.getTime() - rangeStart.getTime()) / (24 * 60 * 60 * 1000);
    if (diffDays > MAX_CUSTOM_RANGE_DAYS) {
      throw new AppError(`Custom date range cannot exceed ${MAX_CUSTOM_RANGE_DAYS} days.`, 400);
    }
  }

  const durationMs = rangeEnd.getTime() - rangeStart.getTime() + 1;
  const prevEnd = new Date(rangeStart.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durationMs + 1);
  const totalDays = Math.max(1, Math.round(durationMs / (24 * 60 * 60 * 1000)));

  return {
    preset: normalizedPreset,
    startDate: rangeStart,
    endDate: rangeEnd,
    prevStartDate: prevStart,
    prevEndDate: prevEnd,
    totalDays,
    granularity: totalDays > 45 ? 'month' : 'day',
  };
}

function parseDateRangeFilter(preset, startDate, endDate, dateField = 'createdAt', timeZone = 'Asia/Kolkata') {
  const filter = {};
  const now = new Date();

  if (startDate || endDate) {
    filter[dateField] = {};
    if (startDate) {
      const parsedStart = new Date(startDate);
      if (!Number.isNaN(parsedStart.getTime())) {
        filter[dateField].$gte = parsedStart;
      }
    }
    if (endDate) {
      const parsedEnd = new Date(endDate);
      if (!Number.isNaN(parsedEnd.getTime())) {
        parsedEnd.setHours(23, 59, 59, 999);
        filter[dateField].$lte = parsedEnd;
      }
    }
    if (Object.keys(filter[dateField]).length === 0) {
      delete filter[dateField];
    }
    return filter;
  }

  if (preset === 'today') {
    const start = getStartOfDayInTimeZone(now, timeZone);
    filter[dateField] = { $gte: start };
  } else if (preset === '7days' || preset === 'week') {
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    filter[dateField] = { $gte: weekAgo };
  } else if (preset === '30days' || preset === 'month') {
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    filter[dateField] = { $gte: monthAgo };
  } else if (preset === 'this_month') {
    const parts = getDatePartsInTimeZone(now, timeZone);
    filter[dateField] = { $gte: getZonedDayStartUtc(parts.year, parts.month, 1, timeZone) };
  }

  return filter;
}

module.exports = {
  SUPPORTED_DASHBOARD_PRESETS,
  isValidObjectId,
  buildSort,
  getDatePartsInTimeZone,
  getStartOfDayInTimeZone,
  resolveDashboardDateRange,
  parseDateRangeFilter,
};
