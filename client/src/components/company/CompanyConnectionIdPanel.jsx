import React, { useState, useEffect, useCallback } from 'react';
import { KeyRound, Copy, RefreshCw, Ban, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import authService from '@/services/authService';
import { Button } from '@/components/ui/Button';

export function CompanyConnectionIdPanel() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [revealedCode, setRevealedCode] = useState(null);
  const [copied, setCopied] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // 'rotate' | 'revoke' | null
  const [error, setError] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authService.getCompanyConnectionId();
      if (res.success && res.data) {
        setSummary(res.data);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load Company Connection ID.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleGenerate = async () => {
    if (working) return;
    setWorking(true);
    setError(null);
    setStatusMessage(null);
    setCopied(false);
    try {
      const res = await authService.generateCompanyConnectionId({});
      if (res.success && res.data) {
        setRevealedCode(res.data.connectionCode);
        setSummary({
          hasActiveCode: true,
          activeInvite: res.data.invite,
          latestInvite: res.data.invite,
        });
        setStatusMessage('Connection ID generated. Copy and share it securely — it is shown only once.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to generate Connection ID.');
    } finally {
      setWorking(false);
    }
  };

  const handleRotate = async () => {
    if (working) return;
    setWorking(true);
    setError(null);
    setStatusMessage(null);
    setCopied(false);
    setConfirmAction(null);
    try {
      const res = await authService.rotateCompanyConnectionId({});
      if (res.success && res.data) {
        setRevealedCode(res.data.connectionCode);
        setSummary({
          hasActiveCode: true,
          activeInvite: res.data.invite,
          latestInvite: res.data.invite,
        });
        setStatusMessage('Connection ID rotated. The previous code is no longer valid.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to rotate Connection ID.');
    } finally {
      setWorking(false);
    }
  };

  const handleRevoke = async () => {
    if (working) return;
    setWorking(true);
    setError(null);
    setStatusMessage(null);
    setRevealedCode(null);
    setConfirmAction(null);
    try {
      const res = await authService.revokeCompanyConnectionId();
      if (res.success && res.data) {
        setSummary({
          hasActiveCode: false,
          activeInvite: null,
          latestInvite: res.data.revokedInvite,
        });
        setStatusMessage('Company Connection ID revoked. It can no longer be used.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to revoke Connection ID.');
    } finally {
      setWorking(false);
    }
  };

  const handleCopy = async () => {
    if (!revealedCode) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(revealedCode);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      }
      throw new Error('Clipboard API unavailable');
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = revealedCode;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (ok) {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
          return;
        }
      } catch {
        // Ignore fallback failure
      }
      setStatusMessage('Clipboard unavailable — please select the Connection ID and copy manually.');
    }
  };

  const activeInvite = summary?.activeInvite;
  const latestInvite = summary?.latestInvite;

  return (
    <div className="rounded-md border border-border bg-background p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-foreground">Company Connection ID</h3>
        </div>
        <span className="text-[11px] font-medium text-muted-foreground">
          {summary?.hasActiveCode
            ? `Active (Version ${activeInvite?.version || 1})`
            : latestInvite?.status === 'revoked'
              ? 'Revoked'
              : 'Not generated'}
        </span>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">
        Share a Company Connection ID with staff members so they can verify your business before requesting access.
      </p>

      {error && (
        <div
          role="alert"
          className="p-2.5 rounded-md bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="p-2.5 rounded-md bg-primary/10 border border-primary/20 text-primary text-xs flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {loading ? (
        <div className="py-3 flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
          <span>Loading Connection ID status...</span>
        </div>
      ) : (
        <>
          {revealedCode && (
            <div className="p-3 rounded-md border border-primary/30 bg-primary/5 space-y-2">
              <div className="text-[11px] font-medium text-foreground">
                One-Time Connection ID (copy now — hidden on refresh)
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <code
                  data-testid="revealed-connection-code"
                  className="flex-1 px-2.5 py-1.5 rounded border border-border bg-surface font-mono text-xs text-foreground select-all break-all"
                >
                  {revealedCode}
                </code>
                <Button type="button" variant="outline" size="sm" onClick={handleCopy}>
                  <Copy className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>
          )}

          {!revealedCode && summary?.hasActiveCode && activeInvite && (
            <div className="p-2.5 rounded-md border border-border bg-surface flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">Masked Connection ID</span>
              <code data-testid="masked-connection-code" className="font-mono font-medium text-foreground">
                {activeInvite.codeHint}
              </code>
            </div>
          )}

          {confirmAction && (
            <div className="p-3 rounded-md border border-border bg-muted/40 space-y-2.5 text-xs">
              <p className="text-foreground font-medium">
                {confirmAction === 'rotate'
                  ? 'Rotate Company Connection ID? The current ID will stop working immediately.'
                  : 'Revoke Company Connection ID? Staff will no longer be able to look up this company.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={confirmAction === 'revoke' ? 'destructive' : 'primary'}
                  disabled={working}
                  onClick={confirmAction === 'rotate' ? handleRotate : handleRevoke}
                >
                  {working ? 'Processing...' : confirmAction === 'rotate' ? 'Confirm Rotate' : 'Confirm Revoke'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={working}
                  onClick={() => setConfirmAction(null)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {!summary?.hasActiveCode ? (
              <Button type="button" size="sm" disabled={working} onClick={handleGenerate}>
                <KeyRound className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                {working ? 'Generating...' : 'Generate Connection ID'}
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={working}
                  onClick={() => setConfirmAction('rotate')}
                >
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                  Rotate Connection ID
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={working}
                  onClick={() => setConfirmAction('revoke')}
                >
                  <Ban className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                  Revoke Connection ID
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
