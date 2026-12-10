import React, { useState, useEffect, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldCheck,
  UserCheck,
  UserX,
  Trash2,
  Save,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Clock,
  Shield,
  AlertTriangle,
} from 'lucide-react';
import authService from '@/services/authService';
import { formatDate, formatDateTime } from '@/utils/formatters';
import { formatRoleLabel } from '@/utils/accessLabels';
import {
  PERMISSION_GROUPS,
  PERMISSION_PRESETS,
  PERMISSION_LABELS,
  PERMISSION_DESCRIPTIONS,
  SENSITIVE_PERMISSIONS,
  PERMISSION_DEPENDENCIES,
  DESIGNATION_SUGGESTIONS,
  findMissingDependencies,
  detectPresetId,
} from '@/utils/permissions';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

const EVENT_LABELS = {
  membership_approved: 'Membership Approved',
  membership_rejoined: 'Rejoined Company',
  designation_updated: 'Designation Updated',
  permissions_updated: 'Permissions Updated',
  membership_suspended: 'Membership Suspended',
  membership_reactivated: 'Membership Reactivated',
  membership_removed: 'Removed by Admin',
  staff_departed: 'Voluntary Departure',
};

export function CompanyEmployeeDetailPage() {
  const { membershipId } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [member, setMember] = useState(null);
  const [company, setCompany] = useState(null);
  const [history, setHistory] = useState([]);

  // Profile / designation state
  const [designation, setDesignation] = useState('');
  const [department, setDepartment] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Permission editor state
  const [selectedPerms, setSelectedPerms] = useState([]);
  const [savingPerms, setSavingPerms] = useState(false);
  const [permConfirmOpen, setPermConfirmOpen] = useState(false);

  // Lifecycle modals
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [reactivateOpen, setReactivateOpen] = useState(false);
  const [reactivateReason, setReactivateReason] = useState('');
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeReason, setRemoveReason] = useState('');
  const [lifecycleBusy, setLifecycleBusy] = useState(false);

  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);

  const loadEmployee = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authService.getCompanyMember(membershipId);
      if (res.success && res.data) {
        const m = res.data.member;
        setMember(m);
        setCompany(res.data.company || null);
        setHistory(res.data.history || []);
        setDesignation(m.designation || '');
        setDepartment(m.department || '');
        setSelectedPerms(m.permissions || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load employee details.');
    } finally {
      setLoading(false);
    }
  }, [membershipId]);

  useEffect(() => {
    loadEmployee();
  }, [loadEmployee]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    setActionError(null);
    setNotice(null);
    try {
      const res = await authService.updateCompanyMemberProfile(membershipId, {
        designation,
        department,
      });
      if (res.success) {
        setNotice('Employee designation and department saved.');
        await loadEmployee();
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to update designation.');
    } finally {
      setSavingProfile(false);
    }
  };

  const togglePermission = (perm) => {
    setSelectedPerms((prev) => {
      if (prev.includes(perm)) {
        return prev.filter((p) => p !== perm);
      }
      const deps = PERMISSION_DEPENDENCIES[perm] || [];
      return Array.from(new Set([...prev, perm, ...deps]));
    });
  };

  const applyPreset = (preset) => {
    setSelectedPerms([...preset.permissions]);
  };

  const handleSavePermissions = async () => {
    if (savingPerms) return;
    const missing = findMissingDependencies(selectedPerms);
    if (missing.length > 0) {
      setActionError(
        `Dependency check failed: ${missing.map((m) => `${PERMISSION_LABELS[m.permission] || m.permission} requires ${PERMISSION_LABELS[m.requires] || m.requires}`).join('; ')}.`
      );
      setPermConfirmOpen(false);
      return;
    }

    setSavingPerms(true);
    setActionError(null);
    setNotice(null);
    try {
      const res = await authService.updateCompanyMemberPermissions(membershipId, {
        permissions: selectedPerms,
        preset: detectPresetId(selectedPerms),
      });
      if (res.success) {
        setPermConfirmOpen(false);
        setNotice('Employee permissions updated and enforced immediately.');
        await loadEmployee();
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to update permissions.');
    } finally {
      setSavingPerms(false);
    }
  };

  const handleSuspend = async (e) => {
    e.preventDefault();
    if (lifecycleBusy) return;
    setLifecycleBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await authService.suspendCompanyMember(membershipId, { reason: suspendReason });
      setSuspendOpen(false);
      setSuspendReason('');
      setNotice('Employee membership suspended. Company access revoked immediately.');
      await loadEmployee();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to suspend employee.');
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleReactivate = async (e) => {
    e.preventDefault();
    if (lifecycleBusy) return;
    setLifecycleBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await authService.reactivateCompanyMember(membershipId, { reason: reactivateReason });
      setReactivateOpen(false);
      setReactivateReason('');
      setNotice('Employee membership reactivated.');
      await loadEmployee();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to reactivate employee.');
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleRemove = async (e) => {
    e.preventDefault();
    if (lifecycleBusy) return;
    setLifecycleBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await authService.removeCompanyMember(membershipId, { reason: removeReason });
      setRemoveOpen(false);
      setRemoveReason('');
      setNotice('Employee removed from company. Personal account and historical business records remain intact.');
      await loadEmployee();
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to remove employee.');
    } finally {
      setLifecycleBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="max-w-5xl mx-auto space-y-4">
          <div className="h-8 w-48 bg-muted/50 rounded animate-pulse" />
          <div className="h-44 bg-muted/50 rounded animate-pulse" />
          <div className="h-64 bg-muted/50 rounded animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !member) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="max-w-3xl mx-auto space-y-4">
          <Link to="/company/employees" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Employees
          </Link>
          <Card className="border-border bg-surface">
            <CardContent className="p-6 text-center space-y-2">
              <AlertCircle className="h-8 w-8 text-destructive mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">{error || 'Employee not found.'}</p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const isStaffMember = member.companyRole === 'staff' && !member.isOwner;
  const isRevoked = member.status === 'revoked';
  const originalSorted = [...(member.permissions || [])].sort().join('|');
  const currentSorted = [...new Set(selectedPerms)].sort().join('|');
  const hasPermChanges = originalSorted !== currentSorted;
  const missingDeps = findMissingDependencies(selectedPerms);
  const activePresetId = detectPresetId(selectedPerms);
  const hasSensitiveAdded = selectedPerms.some(
    (p) => SENSITIVE_PERMISSIONS.has(p) && !(member.permissions || []).includes(p)
  );

  return (
    <div className="min-h-screen bg-background p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <Link
              to="/company/employees"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Team Employees
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
                {member.fullName}
              </h1>
              <span className="px-2 py-0.5 rounded border border-border bg-surface font-mono text-xs font-medium text-foreground">
                {member.employeeId || 'OWNER'}
              </span>
              <span className="px-2 py-0.5 rounded border border-primary/30 bg-primary/10 text-xs font-medium text-primary capitalize">
                {member.status === 'revoked' ? 'Removed' : member.status}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {member.email} · {company?.companyName} · Joined {formatDate(member.joinedAt)}
            </p>
          </div>

          {isStaffMember && !isRevoked && (
            <div className="flex flex-wrap gap-2">
              {member.status === 'active' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/10"
                  onClick={() => setSuspendOpen(true)}
                >
                  <UserX className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                  Suspend
                </Button>
              )}
              {member.status === 'suspended' && (
                <Button type="button" size="sm" onClick={() => setReactivateOpen(true)}>
                  <UserCheck className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                  Reactivate
                </Button>
              )}
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setRemoveOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                Remove
              </Button>
            </div>
          )}
        </div>

        {notice && (
          <div role="status" className="p-3 rounded-[6px] border border-primary/30 bg-primary/10 text-xs text-foreground flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        {actionError && (
          <div role="alert" className="p-3 rounded-[6px] bg-[var(--iq-destructive-bg)] border border-[var(--iq-destructive-border)] text-[var(--iq-destructive)] text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}

        {member.isOwner && (
          <Card className="border-primary/30 bg-surface">
            <CardContent className="p-4 flex items-start gap-2.5 text-xs">
              <Shield className="h-4 w-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-foreground">Protected Company Owner</p>
                <p className="text-muted-foreground mt-0.5">
                  The company owner retains full administrative authority and cannot be suspended, removed, or demoted.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Designation & Profile */}
        <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
          <CardHeader>
            <CardTitle className="text-base font-semibold text-foreground">
              Employment Profile &amp; Designation
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Designations are descriptive labels only (for example, &ldquo;Store Manager&rdquo; does not grant administrator permissions).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="emp-designation" className="text-xs font-medium text-foreground">
                  Designation
                </label>
                <Input
                  id="emp-designation"
                  list="designation-suggestions"
                  value={designation}
                  disabled={isRevoked}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Sales Executive, Cashier"
                  maxLength={80}
                />
                <datalist id="designation-suggestions">
                  {DESIGNATION_SUGGESTIONS.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="emp-department" className="text-xs font-medium text-foreground">
                  Department (Optional)
                </label>
                <Input
                  id="emp-department"
                  value={department}
                  disabled={isRevoked}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g. Retail Counter, Warehouse"
                  maxLength={80}
                />
              </div>

              <div className="sm:col-span-2 flex items-center justify-between pt-1">
                <span className="text-xs text-muted-foreground">
                  Company Role: <strong className="text-foreground">{formatRoleLabel(member.companyRole)}</strong>
                </span>
                {!isRevoked && (
                  <Button type="submit" size="sm" disabled={savingProfile}>
                    <Save className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                    {savingProfile ? 'Saving...' : 'Save Designation'}
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Permission Management (Staff Only) */}
        {isStaffMember && (
          <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
            <CardHeader className="space-y-2 border-b border-border pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-2 text-primary">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <CardTitle className="text-base font-semibold text-foreground">
                    Permission Management
                  </CardTitle>
                </div>
                {hasPermChanges && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-400 text-[11px] font-medium self-start">
                    Unsaved Permission Changes
                  </span>
                )}
              </div>
              <CardDescription className="text-xs text-muted-foreground">
                Changes take effect immediately across active sessions and authorized company modules.
              </CardDescription>

              {/* Presets */}
              <div className="pt-2 flex flex-wrap gap-2" role="group" aria-label="Permission presets">
                {PERMISSION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isRevoked}
                    onClick={() => applyPreset(preset)}
                    className={`px-3 py-1.5 rounded-[5px] text-xs font-medium border transition-colors cursor-pointer ${
                      activePresetId === preset.id
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background text-foreground border-border hover:bg-muted/50'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                <span
                  className={`px-3 py-1.5 rounded-[5px] text-xs font-medium border ${
                    activePresetId === 'custom'
                      ? 'bg-primary/10 text-primary border-primary/30'
                      : 'bg-muted/40 text-muted-foreground border-border'
                  }`}
                >
                  Custom
                </span>
              </div>
            </CardHeader>

            <CardContent className="p-4 space-y-5">
              {missingDeps.length > 0 && (
                <div role="alert" className="p-3 rounded-[6px] border border-amber-500/30 bg-amber-500/10 text-xs text-amber-900 dark:text-amber-300 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Missing Prerequisite Permissions</p>
                    <p className="mt-0.5">
                      {missingDeps
                        .map(
                          (d) =>
                            `${PERMISSION_LABELS[d.permission] || d.permission} requires ${
                              PERMISSION_LABELS[d.requires] || d.requires
                            }`
                        )
                        .join('; ')}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {PERMISSION_GROUPS.map((group) => (
                  <div key={group.id} className="rounded-md border border-border bg-background p-3.5 space-y-3">
                    <div>
                      <h3 className="text-xs font-semibold text-foreground">{group.label}</h3>
                      <p className="text-[11px] text-muted-foreground">{group.description}</p>
                    </div>
                    <div className="space-y-2.5">
                      {group.permissions.map((perm) => {
                        const checked = selectedPerms.includes(perm);
                        const isSensitive = SENSITIVE_PERMISSIONS.has(perm);
                        return (
                          <label
                            key={perm}
                            className="flex items-start gap-2.5 text-xs cursor-pointer select-none"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isRevoked}
                              onChange={() => togglePermission(perm)}
                              className="mt-0.5 h-4 w-4 rounded border-border text-primary"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                                <span>{PERMISSION_LABELS[perm] || perm}</span>
                                {isSensitive && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-800 dark:text-amber-400 text-[10px]">
                                    Financial / Sensitive
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-muted-foreground leading-snug">
                                {PERMISSION_DESCRIPTIONS[perm]}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {!isRevoked && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                  <span className="text-xs text-muted-foreground">
                    {selectedPerms.length} permission{selectedPerms.length === 1 ? '' : 's'} selected
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!hasPermChanges || savingPerms}
                      onClick={() => setSelectedPerms(member.permissions || [])}
                    >
                      <RotateCcw className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                      Reset Changes
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!hasPermChanges || savingPerms || missingDeps.length > 0}
                      onClick={() => {
                        if (hasSensitiveAdded) {
                          setPermConfirmOpen(true);
                        } else {
                          handleSavePermissions();
                        }
                      }}
                    >
                      <Save className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                      {savingPerms ? 'Saving...' : 'Save Permissions'}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Membership History */}
        <Card className="border-border bg-surface shadow-[var(--iq-shadow-sm)]">
          <CardHeader>
            <div className="flex items-center gap-2 text-primary">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <CardTitle className="text-base font-semibold text-foreground">
                Membership Audit History
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-muted-foreground">
              Append-only company employment and authorization history.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <p className="text-xs text-muted-foreground">No history events recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {history.map((item) => (
                  <div key={item.id} className="rounded-md border border-border bg-background p-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {EVENT_LABELS[item.eventType] || item.eventType}
                      </span>
                      <span className="text-muted-foreground">{formatDateTime(item.createdAt)}</span>
                    </div>
                    <div className="text-muted-foreground">
                      By <span className="text-foreground font-medium">{item.actorName}</span>
                      {item.previousStatus && item.newStatus && item.previousStatus !== item.newStatus && (
                        <span>
                          {' '}· Status: {item.previousStatus} → {item.newStatus}
                        </span>
                      )}
                    </div>
                    {item.reason && (
                      <p className="text-foreground/90 bg-muted/40 px-2 py-1 rounded border border-border">
                        {item.reason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sensitive Permission Confirmation Dialog */}
      {permConfirmOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="perm-confirm-title" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md border-border bg-surface shadow-lg">
            <CardHeader>
              <CardTitle id="perm-confirm-title" className="text-base font-semibold text-foreground">
                Confirm Sensitive Permission Changes
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                You are granting financial or inventory-modifying permissions to {member.fullName}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">
                These permissions take effect immediately across authorized company operations.
              </p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setPermConfirmOpen(false)}>
                  Cancel
                </Button>
                <Button type="button" size="sm" onClick={handleSavePermissions} disabled={savingPerms}>
                  {savingPerms ? 'Saving...' : 'Confirm & Save Permissions'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Suspend Dialog */}
      {suspendOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="suspend-dialog-title" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md border-border bg-surface shadow-lg">
            <CardHeader>
              <CardTitle id="suspend-dialog-title" className="text-base font-semibold text-foreground">
                Suspend {member.fullName}
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                This employee will lose company workspace access immediately across all active sessions. Their personal InventIQ account and historical business records remain unchanged.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSuspend} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="suspend-reason" className="text-xs font-medium text-foreground">
                    Suspension Reason
                  </label>
                  <Input
                    id="suspend-reason"
                    required
                    minLength={3}
                    maxLength={300}
                    value={suspendReason}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="e.g. Temporary leave / policy review"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setSuspendOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    className="bg-amber-600 hover:bg-amber-700 text-white"
                    disabled={lifecycleBusy || suspendReason.trim().length < 3}
                  >
                    {lifecycleBusy ? 'Suspending...' : 'Confirm Suspension'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Reactivate Dialog */}
      {reactivateOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="reactivate-dialog-title" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md border-border bg-surface shadow-lg">
            <CardHeader>
              <CardTitle id="reactivate-dialog-title" className="text-base font-semibold text-foreground">
                Reactivate {member.fullName}
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Restores active company membership ({member.employeeId}) with their validated Staff permissions.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleReactivate} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="reactivate-reason" className="text-xs font-medium text-foreground">
                    Reactivation Note (Optional)
                  </label>
                  <Input
                    id="reactivate-reason"
                    maxLength={300}
                    value={reactivateReason}
                    onChange={(e) => setReactivateReason(e.target.value)}
                    placeholder="e.g. Returned from leave"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setReactivateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={lifecycleBusy}>
                    {lifecycleBusy ? 'Reactivating...' : 'Confirm Reactivation'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Remove Dialog */}
      {removeOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="remove-dialog-title" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md border-border bg-surface shadow-lg">
            <CardHeader>
              <CardTitle id="remove-dialog-title" className="text-base font-semibold text-foreground">
                Remove {member.fullName} ({member.employeeId})
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Removing this employee from {company?.companyName} revokes company access immediately. Their personal InventIQ account and historical company sales/inventory records are preserved. To rejoin later, they must submit a new connection request.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleRemove} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="remove-reason" className="text-xs font-medium text-foreground">
                    Removal Reason
                  </label>
                  <Input
                    id="remove-reason"
                    required
                    minLength={3}
                    maxLength={300}
                    value={removeReason}
                    onChange={(e) => setRemoveReason(e.target.value)}
                    placeholder="e.g. Role ended / offboarded"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setRemoveOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="destructive"
                    size="sm"
                    disabled={lifecycleBusy || removeReason.trim().length < 3}
                  >
                    {lifecycleBusy ? 'Removing...' : 'Confirm Removal'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
