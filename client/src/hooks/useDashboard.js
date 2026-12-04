import { useState, useEffect, useCallback, useRef } from 'react';
import dashboardService from '@/services/dashboardService';

export function useDashboard(initialPreset = '7days') {
  const [datePreset, setDatePreset] = useState(initialPreset);
  const [customRange, setCustomRange] = useState({ startDate: '', endDate: '' });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  const abortRef = useRef(null);

  const fetchSummary = useCallback(async () => {
    if (datePreset === 'custom') {
      if (!customRange.startDate || !customRange.endDate) return;
      if (new Date(customRange.startDate) > new Date(customRange.endDate)) {
        setError('Start date cannot be after end date.');
        return;
      }
    }

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const params = { datePreset };
      if (datePreset === 'custom') {
        params.startDate = customRange.startDate;
        params.endDate = customRange.endDate;
      }

      const res = await dashboardService.getSummary(params, controller.signal);
      if (controller.signal.aborted) return;

      if (res?.success && res?.data) {
        setData(res.data);
        setLastUpdatedAt(res.data.metadata?.generatedAt || new Date().toISOString());
      } else {
        throw new Error(res?.message || 'Failed to load dashboard data');
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
        return;
      }
      const message =
        err?.response?.data?.message || err?.message || 'Unable to load dashboard analytics.';
      setError(message);
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [datePreset, customRange.startDate, customRange.endDate]);

  useEffect(() => {
    fetchSummary();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [fetchSummary]);

  return {
    data,
    loading,
    error,
    datePreset,
    setDatePreset,
    customRange,
    setCustomRange,
    lastUpdatedAt,
    refresh: fetchSummary,
  };
}
