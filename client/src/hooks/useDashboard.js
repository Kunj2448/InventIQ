import { useState, useEffect, useCallback, useRef } from 'react';
import { dashboardService } from '@/services/dashboardService';

export function useDashboard(initialPreset = '7days') {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [datePreset, setDatePreset] = useState(initialPreset);
  const [customRange, setCustomRange] = useState({ startDate: '', endDate: '' });
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const abortControllerRef = useRef(null);
  const hasDataRef = useRef(false);

  const fetchDashboard = useCallback(async () => {
    if (datePreset === 'custom') {
      if (!customRange.startDate || !customRange.endDate) {
        return;
      }
      if (customRange.startDate > customRange.endDate) {
        setError('Start date must be on or before end date.');
        return;
      }
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (hasDataRef.current) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const params = { datePreset };
      if (datePreset === 'custom') {
        params.startDate = customRange.startDate;
        params.endDate = customRange.endDate;
      }

      const res = await dashboardService.getSummary(params, controller.signal);
      if (res?.success) {
        hasDataRef.current = true;
        setData(res.data);
        setLastUpdatedAt(new Date());
      } else {
        setError(res?.message || 'Failed to load dashboard data');
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') {
        return;
      }
      setError(err?.response?.data?.message || err?.message || 'Failed to fetch dashboard summary');
    } finally {
      if (abortControllerRef.current === controller) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [datePreset, customRange.startDate, customRange.endDate]);

  useEffect(() => {
    fetchDashboard();
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchDashboard]);

  return {
    data,
    loading,
    isRefreshing,
    error,
    datePreset,
    setDatePreset,
    customRange,
    setCustomRange,
    lastUpdatedAt,
    refresh: fetchDashboard,
  };
}
