import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Eye,
  KeyRound,
  Pencil,
  Plus,
  Power,
  Search,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  createAdminUser,
  getAdminRoles,
  getAdminUsers,
  getEffectiveAccess,
  getSites,
  grantUserRole,
  revokeUserRole,
  revokeUserSessions,
  updateAdminUser,
} from '../../api/adminApi';
import { extractApiErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type {
  AdminUser,
  EffectiveAccessPreview,
  RoleItem,
  SiteRecord,
} from '../../types/admin';
import { PageTransition } from '../../components/motion/PageTransition';
import { CommandButton } from '../../components/ui/CommandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { GlassCard } from '../../components/ui/GlassCard';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { SkeletonCard } from '../../components/ui/SkeletonCard';
import { StatusBadge } from '../../components/ui/StatusBadge';

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

const adminInputClass =
  'w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15';

export function UsersRolesPage() {
  const { user: currentUser, refreshUser } = useAuth();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [sites, setSites] = useState<SiteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Create / Edit User modal state
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [formFullName, setFormFullName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);
  const [userModalError, setUserModalError] = useState<string | null>(null);
  const [userSaving, setUserSaving] = useState(false);

  // Role Grants modal state
  const [rolesModalUser, setRolesModalUser] = useState<AdminUser | null>(null);
  const [grantRoleId, setGrantRoleId] = useState('');
  const [grantSiteId, setGrantSiteId] = useState('');
  const [grantAssetScope, setGrantAssetScope] = useState('');
  const [grantEffectiveFrom, setGrantEffectiveFrom] = useState(() =>
    toLocalDateTimeInput(new Date().toISOString())
  );
  const [grantEffectiveTo, setGrantEffectiveTo] = useState('');
  const [rolesModalError, setRolesModalError] = useState<string | null>(null);
  const [grantSaving, setGrantSaving] = useState(false);

  // Effective Access Preview modal state
  const [accessPreviewOpen, setAccessPreviewOpen] = useState(false);
  const [accessPreviewLoading, setAccessPreviewLoading] = useState(false);
  const [accessPreview, setAccessPreview] = useState<EffectiveAccessPreview | null>(null);
  const [accessPreviewError, setAccessPreviewError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setBannerError(null);
    try {
      const isActiveParam =
        statusFilter === 'all' ? undefined : statusFilter === 'active';
      const [fetchedUsers, fetchedRoles, fetchedSites] = await Promise.all([
        getAdminUsers({
          search: search.trim() || undefined,
          isActive: isActiveParam,
        }),
        getAdminRoles(),
        getSites(),
      ]);
      setUsers(fetchedUsers);
      setRoles(fetchedRoles);
      setSites(fetchedSites);

      setRolesModalUser((prev) =>
        prev ? fetchedUsers.find((u) => u.id === prev.id) ?? null : null
      );
    } catch (err) {
      setBannerError(extractApiErrorMessage(err, 'Failed to load users and roles.'));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const openCreateUser = () => {
    setEditingUser(null);
    setFormFullName('');
    setFormEmail('');
    setFormPassword('');
    setFormIsActive(true);
    setUserModalError(null);
    setUserModalOpen(true);
  };

  const openEditUser = (target: AdminUser) => {
    setEditingUser(target);
    setFormFullName(target.fullName);
    setFormEmail(target.email);
    setFormPassword('');
    setFormIsActive(target.isActive);
    setUserModalError(null);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (event: FormEvent) => {
    event.preventDefault();
    setUserModalError(null);
    setBannerSuccess(null);

    const trimmedName = formFullName.trim();
    const normalizedEmail = formEmail.trim().toLowerCase();
    const hasNewPassword = formPassword.trim().length > 0;

    if (!trimmedName || !normalizedEmail) {
      setUserModalError('Full name and email are required.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setUserModalError('Please enter a valid email address (e.g. name@company.com).');
      return;
    }
    if (!editingUser && formPassword.trim().length < 8) {
      setUserModalError('Initial password must be at least 8 characters long.');
      return;
    }
    if (editingUser && hasNewPassword && formPassword.length < 8) {
      setUserModalError('Reset password must be at least 8 characters long.');
      return;
    }

    setUserSaving(true);
    try {
      if (editingUser) {
        await updateAdminUser(editingUser.id, {
          fullName: trimmedName,
          email: normalizedEmail,
          isActive: formIsActive,
          newPassword: hasNewPassword ? formPassword : undefined,
        });
        setBannerSuccess(`Updated operator '${trimmedName}'.`);
      } else {
        await createAdminUser({
          fullName: trimmedName,
          email: normalizedEmail,
          password: formPassword,
          isActive: formIsActive,
        });
        setBannerSuccess(`Created operator '${trimmedName}'.`);
      }
      setUserModalOpen(false);
      await loadData();
      if (editingUser && editingUser.id === currentUser?.id) {
        await refreshUser();
      }
    } catch (err) {
      setUserModalError(extractApiErrorMessage(err, 'Unable to save user.'));
    } finally {
      setUserSaving(false);
    }
  };

  const handleToggleActive = async (target: AdminUser) => {
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await updateAdminUser(target.id, { isActive: !target.isActive });
      setBannerSuccess(
        `${target.fullName} has been ${target.isActive ? 'deactivated (active sessions revoked)' : 'activated'}.`
      );
      await loadData();
    } catch (err) {
      setBannerError(extractApiErrorMessage(err, 'Failed to change user active status.'));
    }
  };

  const handleRevokeSessions = async (target: AdminUser) => {
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const result = await revokeUserSessions(target.id);
      setBannerSuccess(
        `Revoked ${result.revokedCount} active refresh session(s) for ${target.fullName}.`
      );
      await loadData();
    } catch (err) {
      setBannerError(extractApiErrorMessage(err, 'Failed to revoke user sessions.'));
    }
  };

  const openRoleGrants = (target: AdminUser) => {
    setRolesModalUser(target);
    setGrantRoleId(roles[0]?.id ?? '');
    setGrantSiteId('');
    setGrantAssetScope('');
    setGrantEffectiveFrom(toLocalDateTimeInput(new Date().toISOString()));
    setGrantEffectiveTo('');
    setRolesModalError(null);
  };

  const handleGrantRole = async (event: FormEvent) => {
    event.preventDefault();
    if (!rolesModalUser) {
      return;
    }
    setRolesModalError(null);
    if (!grantRoleId) {
      setRolesModalError('Select a role to grant.');
      return;
    }

    setGrantSaving(true);
    try {
      await grantUserRole(rolesModalUser.id, {
        roleId: grantRoleId,
        siteId: grantSiteId || null,
        assetScope: grantAssetScope.trim() || null,
        effectiveFrom: grantEffectiveFrom
          ? new Date(grantEffectiveFrom).toISOString()
          : new Date().toISOString(),
        effectiveTo: grantEffectiveTo ? new Date(grantEffectiveTo).toISOString() : null,
      });
      setGrantAssetScope('');
      setGrantEffectiveTo('');
      setBannerSuccess(`Assigned role grant to ${rolesModalUser.fullName}.`);
      await loadData();
      if (rolesModalUser.id === currentUser?.id) {
        await refreshUser();
      }
    } catch (err) {
      setRolesModalError(extractApiErrorMessage(err, 'Unable to assign role grant.'));
    } finally {
      setGrantSaving(false);
    }
  };

  const handleRevokeRole = async (userId: string, userRoleId: string) => {
    setRolesModalError(null);
    try {
      await revokeUserRole(userId, userRoleId);
      setBannerSuccess('Role grant removed.');
      await loadData();
      if (userId === currentUser?.id) {
        await refreshUser();
      }
    } catch (err) {
      setRolesModalError(extractApiErrorMessage(err, 'Unable to remove role grant.'));
    }
  };

  const openAccessPreview = async (target: AdminUser) => {
    setAccessPreviewOpen(true);
    setAccessPreviewLoading(true);
    setAccessPreviewError(null);
    setAccessPreview(null);
    try {
      const preview = await getEffectiveAccess(target.id);
      setAccessPreview(preview);
    } catch (err) {
      setAccessPreviewError(extractApiErrorMessage(err, 'Failed to evaluate effective access.'));
    } finally {
      setAccessPreviewLoading(false);
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Administration &bull; Access Control
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">
            Users &amp; Role Grants
          </h2>
          <p className="mt-1 text-sm text-[#627D98]">
            Manage named operators, effective-dated RBAC grants, and active session revocation.
          </p>
        </div>

        <CommandButton variant="primary" size="md" icon={Plus} onClick={openCreateUser}>
          Create User
        </CommandButton>
      </div>

      {bannerError && (
        <GlassCard accent="critical" className="p-4">
          <div className="flex items-center gap-3 text-xs text-rose-800">
            <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{bannerError}</span>
          </div>
        </GlassCard>
      )}

      {bannerSuccess && (
        <GlassCard className="border-emerald-300 bg-emerald-50 p-4">
          <div className="flex items-center gap-3 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{bannerSuccess}</span>
          </div>
        </GlassCard>
      )}

      {/* Search & Status Filters */}
      <GlassCard className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#627D98]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search operators by name or email..."
              className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2 pr-4 pl-10 text-sm text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            />
          </div>

          <div className="flex items-center gap-2">
            {(['all', 'active', 'inactive'] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setStatusFilter(filter)}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  statusFilter === filter
                    ? 'border-[#005B9F] bg-[#005B9F] text-white shadow-xs'
                    : 'border-[#CBD5E1] bg-white text-[#334E68] hover:border-[#005B9F]/45 hover:text-[#005B9F]'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>
      </GlassCard>

      {/* Users Table */}
      {loading ? (
        <div className="space-y-3">
          <SkeletonCard variant="panel" />
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No operators match the current filter."
          description="Adjust your search query or create a new named operator account."
        />
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D8E4F0] bg-[#F1F5F9] text-[11px] font-semibold uppercase tracking-[0.14em] text-[#627D98]">
                  <th className="px-5 py-3.5">Operator</th>
                  <th className="px-5 py-3.5">Effective Roles</th>
                  <th className="px-5 py-3.5">Sessions</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {users.map((item) => {
                  const isSelf = item.id === currentUser?.id;
                  return (
                    <tr key={item.id} className="transition hover:bg-[#F8FAFC]">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-[#0D243C]">
                          {item.fullName}
                          {isSelf && (
                            <span className="ml-2 rounded border border-[#C59648]/45 bg-[#FDF7E8] px-1.5 py-0.5 text-[10px] font-semibold text-[#8B5E1A]">
                              You
                            </span>
                          )}
                        </p>
                        <p className="font-mono-telemetry mt-0.5 text-xs text-[#627D98]">
                          {item.email}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        {item.effectiveRoles.length === 0 ? (
                          <span className="text-xs text-[#627D98]">No active roles</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {item.effectiveRoles.map((role) => (
                              <span
                                key={role}
                                className="rounded-md border border-[#005B9F]/25 bg-[#EBF3FB] px-2 py-0.5 text-xs font-semibold text-[#005B9F]"
                              >
                                {role}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span className="font-mono-telemetry text-xs font-semibold text-[#334E68]">
                          {item.activeSessionCount} active
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge
                          state={item.isActive ? 'Online' : 'Offline'}
                          text={item.isActive ? 'Active' : 'Disabled'}
                        />
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <CommandButton
                            variant="ghost"
                            size="sm"
                            icon={Pencil}
                            onClick={() => openEditUser(item)}
                            title="Edit operator details"
                          >
                            Edit
                          </CommandButton>
                          <CommandButton
                            variant="secondary"
                            size="sm"
                            icon={Shield}
                            onClick={() => openRoleGrants(item)}
                            title="Manage effective-dated role grants"
                          >
                            Roles ({item.roleGrants.length})
                          </CommandButton>
                          <CommandButton
                            variant="ghost"
                            size="sm"
                            icon={Eye}
                            onClick={() => void openAccessPreview(item)}
                            title="Preview effective permissions"
                          >
                            Access
                          </CommandButton>
                          <CommandButton
                            variant="ghost"
                            size="sm"
                            icon={KeyRound}
                            disabled={item.activeSessionCount === 0}
                            onClick={() => void handleRevokeSessions(item)}
                            title="Revoke active refresh tokens"
                          >
                            Revoke
                          </CommandButton>
                          <CommandButton
                            variant="ghost"
                            size="sm"
                            icon={Power}
                            disabled={isSelf && item.isActive}
                            onClick={() => void handleToggleActive(item)}
                            title={
                              isSelf && item.isActive
                                ? 'You cannot deactivate your own account'
                                : item.isActive
                                  ? 'Deactivate user'
                                  : 'Activate user'
                            }
                          >
                            {item.isActive ? 'Disable' : 'Enable'}
                          </CommandButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {/* Create / Edit User Modal */}
      <ModalDialog
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? `Edit Operator — ${editingUser.fullName}` : 'Create Named Operator'}
        subtitle={
          editingUser
            ? 'Update operator details, status, or reset password.'
            : 'All passwords are stored using ASP.NET Core Identity PBKDF2 hashing.'
        }
      >
        <form onSubmit={(e) => void handleSaveUser(e)} className="space-y-4">
          {userModalError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{userModalError}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Full Name</label>
            <input
              type="text"
              value={formFullName}
              onChange={(e) => setFormFullName(e.target.value)}
              className={adminInputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Email</label>
            <input
              type="email"
              value={formEmail}
              onChange={(e) => setFormEmail(e.target.value)}
              className={adminInputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
              {editingUser ? 'New Password (optional, min 8 chars)' : 'Initial Password (min 8 chars)'}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={formPassword}
              onChange={(e) => setFormPassword(e.target.value)}
              placeholder={editingUser ? 'Leave blank to keep existing password' : ''}
              className={adminInputClass}
              required={!editingUser}
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[#334E68]">
            <input
              type="checkbox"
              checked={formIsActive}
              disabled={editingUser?.id === currentUser?.id}
              onChange={(e) => setFormIsActive(e.target.checked)}
              className="h-4 w-4 accent-[#005B9F]"
            />
            <span>Account Active (disabling revokes all active refresh sessions)</span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <CommandButton variant="ghost" size="sm" onClick={() => setUserModalOpen(false)}>
              Cancel
            </CommandButton>
            <CommandButton type="submit" variant="primary" size="sm" loading={userSaving}>
              {editingUser ? 'Save Changes' : 'Create Operator'}
            </CommandButton>
          </div>
        </form>
      </ModalDialog>

      {/* Role Grants Modal */}
      <ModalDialog
        open={rolesModalUser !== null}
        onClose={() => setRolesModalUser(null)}
        title={rolesModalUser ? `Role Grants — ${rolesModalUser.fullName}` : 'Role Grants'}
        subtitle="Assign effective-dated role, site scope, and asset scope grants."
        maxWidthClass="max-w-2xl"
      >
        {rolesModalUser && (
          <div className="space-y-5">
            {rolesModalError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{rolesModalError}</span>
              </div>
            )}

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#627D98]">
                Existing Role Assignments
              </h3>
              {rolesModalUser.roleGrants.length === 0 ? (
                <p className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#627D98]">
                  No role assignments configured yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {rolesModalUser.roleGrants.map((grant) => (
                    <div
                      key={grant.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-4 py-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#0D243C]">
                            {grant.roleName}
                          </span>
                          <StatusBadge
                            state={grant.isCurrentlyActive ? 'Online' : 'Stale'}
                            showPulse={false}
                            text={grant.isCurrentlyActive ? 'Active' : 'Inactive / Scheduled'}
                          />
                        </div>
                        <p className="text-xs text-[#627D98]">
                          Site:{' '}
                          <span className="font-medium text-[#0D243C]">
                            {grant.siteName ?? 'Global (All Sites)'}
                          </span>
                          {grant.assetScope && (
                            <>
                              {' '}&bull; Scope:{' '}
                              <span className="font-semibold text-[#005B9F]">{grant.assetScope}</span>
                            </>
                          )}
                        </p>
                        <p className="font-mono-telemetry text-[11px] text-[#627D98]">
                          From {new Date(grant.effectiveFrom).toLocaleString()}
                          {grant.effectiveTo ? ` -> To ${new Date(grant.effectiveTo).toLocaleString()}` : ' -> Open-ended'}
                        </p>
                      </div>

                      <CommandButton
                        variant="ghost"
                        size="sm"
                        icon={Trash2}
                        onClick={() => void handleRevokeRole(rolesModalUser.id, grant.id)}
                      >
                        Remove
                      </CommandButton>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => void handleGrantRole(e)}
              className="space-y-4 border-t border-[#D8E4F0] pt-4"
            >
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9A6D22]">
                Add New Effective-Dated Role Grant
              </h3>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334E68]">Role</label>
                  <select
                    value={grantRoleId}
                    onChange={(e) => setGrantRoleId(e.target.value)}
                    className={adminInputClass}
                    required
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334E68]">
                    Site Scope
                  </label>
                  <select
                    value={grantSiteId}
                    onChange={(e) => setGrantSiteId(e.target.value)}
                    className={adminInputClass}
                  >
                    <option value="">Global (All Active Sites)</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.siteType})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334E68]">
                    Asset Scope (optional)
                  </label>
                  <input
                    type="text"
                    value={grantAssetScope}
                    onChange={(e) => setGrantAssetScope(e.target.value)}
                    placeholder="e.g. Dahua-CCTV-16CH"
                    className={adminInputClass}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334E68]">
                    Effective From
                  </label>
                  <input
                    type="datetime-local"
                    value={grantEffectiveFrom}
                    onChange={(e) => setGrantEffectiveFrom(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334E68]">
                    Effective To (optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={grantEffectiveTo}
                    onChange={(e) => setGrantEffectiveTo(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <CommandButton type="submit" variant="primary" size="sm" icon={Plus} loading={grantSaving}>
                  Assign Role Grant
                </CommandButton>
              </div>
            </form>
          </div>
        )}
      </ModalDialog>

      {/* Effective Access Preview Modal */}
      <ModalDialog
        open={accessPreviewOpen}
        onClose={() => setAccessPreviewOpen(false)}
        title="Effective Access Preview"
        subtitle="Computed live from PostgreSQL active effective-dated user_roles."
        maxWidthClass="max-w-2xl"
      >
        {accessPreviewLoading ? (
          <SkeletonCard variant="panel" />
        ) : accessPreviewError ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{accessPreviewError}</span>
          </div>
        ) : (
          accessPreview && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-4">
                <div>
                  <p className="text-sm font-bold text-[#0D243C]">{accessPreview.fullName}</p>
                  <p className="font-mono-telemetry text-[#627D98]">{accessPreview.email}</p>
                </div>
                <StatusBadge
                  state={accessPreview.isActive ? 'Online' : 'Offline'}
                  text={accessPreview.isActive ? 'Account Active' : 'Account Disabled'}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3">
                  <p className="text-[#627D98]">Admin Panel</p>
                  <p className="mt-1 font-semibold text-[#0D243C]">
                    {accessPreview.canAccessAdminPanel ? 'Allowed (PlatformAdmin)' : 'Restricted'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3">
                  <p className="text-[#627D98]">Shift Supervision</p>
                  <p className="mt-1 font-semibold text-[#0D243C]">
                    {accessPreview.canSuperviseShifts ? 'Allowed' : 'Restricted'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] p-3">
                  <p className="text-[#627D98]">CCTV Footage Export</p>
                  <p className="mt-1 font-semibold text-[#0D243C]">
                    {accessPreview.canExportCctvFootage ? 'Permitted' : 'Separated / Restricted'}
                  </p>
                </div>
              </div>

              {accessPreview.canAccessAdminPanel && !accessPreview.canExportCctvFootage && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[#C59648]/45 bg-[#FDF7E8] px-4 py-3 text-[#8B5E1A]">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#9A6D22]" />
                  <span>
                    Separation of duties enforced: PlatformAdmin does not automatically inherit CCTV footage export privileges.
                  </span>
                </div>
              )}

              <div>
                <p className="mb-2 font-semibold uppercase tracking-wider text-[#627D98]">
                  Accessible Active Sites ({accessPreview.hasGlobalSiteAccess ? 'Global Scope' : 'Site Scoped'})
                </p>
                {accessPreview.accessibleSites.length === 0 ? (
                  <p className="text-[#627D98]">No active site access.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {accessPreview.accessibleSites.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center gap-2 rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] px-3 py-2"
                      >
                        <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                        <div>
                          <p className="font-semibold text-[#0D243C]">{s.name}</p>
                          <p className="text-[11px] text-[#627D98]">{s.siteType}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="mb-2 font-semibold uppercase tracking-wider text-[#627D98]">
                  Asset Scopes
                </p>
                {accessPreview.assetScopes.length === 0 ? (
                  <p className="text-[#627D98]">None specified.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {accessPreview.assetScopes.map((scope) => (
                      <span
                        key={scope}
                        className="rounded-md border border-[#005B9F]/25 bg-[#EBF3FB] px-2.5 py-1 font-medium text-[#005B9F]"
                      >
                        {scope}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </ModalDialog>
    </PageTransition>
  );
}
