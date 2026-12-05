import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import settingService from '@/services/settingService';

export function useBusinessIdentity() {
  const { isAdmin, isAuthenticated } = useAuth();
  const [businessName, setBusinessName] = useState('InventIQ');
  const [currencySymbol, setCurrencySymbol] = useState('₹');

  useEffect(() => {
    if (!isAuthenticated || !isAdmin) return undefined;

    let cancelled = false;
    const loadIdentity = async () => {
      try {
        const res = await settingService.getSettings();
        const profile = res?.data?.businessProfile;
        if (!cancelled && profile) {
          if (profile.businessName) setBusinessName(profile.businessName);
          if (profile.currencySymbol) setCurrencySymbol(profile.currencySymbol);
        }
      } catch {
        // Silently retain default identity if settings cannot be fetched
      }
    };

    loadIdentity();

    const handleUpdated = (e) => {
      const profile = e?.detail;
      if (profile?.businessName) setBusinessName(profile.businessName);
      if (profile?.currencySymbol) setCurrencySymbol(profile.currencySymbol);
    };
    window.addEventListener('inventiq:settings-updated', handleUpdated);

    return () => {
      cancelled = true;
      window.removeEventListener('inventiq:settings-updated', handleUpdated);
    };
  }, [isAuthenticated, isAdmin]);

  return { businessName, currencySymbol };
}
