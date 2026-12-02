import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  AlertOctagon,
  Building2,
  CheckCircle2,
  Pencil,
  Plus,
  Power,
  Search,
  Server,
  Trash2,
} from 'lucide-react';
import {
  createAsset,
  createSite,
  deleteAsset,
  getAssets,
  getSites,
  updateAsset,
  updateSite,
} from '../../api/adminApi';
import { extractApiErrorMessage } from '../../api/client';
import type {
  AssetRecord,
  AssetStatus,
  AssetType,
  SiteRecord,
  SiteType,
} from '../../types/admin';
import { PageTransition } from '../../components/motion/PageTransition';
import { CommandButton } from '../../components/ui/CommandButton';
import { EmptyState } from '../../components/ui/EmptyState';
import { GlassCard } from '../../components/ui/GlassCard';
import { ModalDialog } from '../../components/ui/ModalDialog';
import { SkeletonCard } from '../../components/ui/SkeletonCard';
import { StatusBadge, type StatusState } from '../../components/ui/StatusBadge';

const siteTypes: SiteType[] = ['Office', 'Stockyard', 'Plant'];
const assetTypes: AssetType[] = ['Recorder', 'CCTV_Channel', 'Vehicle', 'Dashboard_Report'];
const assetStatuses: AssetStatus[] = ['Online', 'Degraded', 'Offline', 'Maintenance'];

function mapAssetStatusToBadge(status: AssetStatus): StatusState {
  if (status === 'Maintenance') {
    return 'Warning';
  }
  return status;
}

function maskRtspUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.username || parsed.password) {
      parsed.username = '***';
      parsed.password = '';
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

const adminInputClass =
  'w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15';

export function SitesAssetsPage() {
  const [activeTab, setActiveTab] = useState<'sites' | 'assets'>('sites');
  const [sites, setSites] = useState<SiteRecord[]>([]);
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Site filters
  const [siteSearch, setSiteSearch] = useState('');
  const [siteTypeFilter, setSiteTypeFilter] = useState<SiteType | ''>('');

  // Asset filters
  const [assetSearch, setAssetSearch] = useState('');
  const [assetSiteFilter, setAssetSiteFilter] = useState('');
  const [assetTypeFilter, setAssetTypeFilter] = useState<AssetType | ''>('');
  const [assetStatusFilter, setAssetStatusFilter] = useState<AssetStatus | ''>('');

  // Site Modal
  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [editingSite, setEditingSite] = useState<SiteRecord | null>(null);
  const [siteName, setSiteName] = useState('');
  const [siteType, setSiteType] = useState<SiteType>('Office');
  const [siteLocation, setSiteLocation] = useState('');
  const [siteIsActive, setSiteIsActive] = useState(true);
  const [siteModalError, setSiteModalError] = useState<string | null>(null);
  const [siteSaving, setSiteSaving] = useState(false);

  // Asset Modal
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<AssetRecord | null>(null);
  const [assetSiteId, setAssetSiteId] = useState('');
  const [assetType, setAssetType] = useState<AssetType>('CCTV_Channel');
  const [assetName, setAssetName] = useState('');
  const [assetSourceId, setAssetSourceId] = useState('');
  const [assetRtspUrl, setAssetRtspUrl] = useState('');
  const [assetOwnerName, setAssetOwnerName] = useState('');
  const [assetSupportContact, setAssetSupportContact] = useState('');
  const [assetStatus, setAssetStatus] = useState<AssetStatus>('Online');
  const [assetModalError, setAssetModalError] = useState<string | null>(null);
  const [assetSaving, setAssetSaving] = useState(false);

  // Delete Asset Modal
  const [deletingAsset, setDeletingAsset] = useState<AssetRecord | null>(null);
  const [assetDeleting, setAssetDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setBannerError(null);
    try {
      const [fetchedSites, fetchedAssets] = await Promise.all([
        getSites({
          search: siteSearch.trim() || undefined,
          siteType: siteTypeFilter,
        }),
        getAssets({
          siteId: assetSiteFilter || undefined,
          assetType: assetTypeFilter,
          status: assetStatusFilter,
          search: assetSearch.trim() || undefined,
        }),
      ]);
      setSites(fetchedSites);
      setAssets(fetchedAssets);
    } catch (err) {
      setBannerError(extractApiErrorMessage(err, 'Failed to load sites and assets.'));
    } finally {
      setLoading(false);
    }
  }, [
    siteSearch,
    siteTypeFilter,
    assetSiteFilter,
    assetTypeFilter,
    assetStatusFilter,
    assetSearch,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const openCreateSite = () => {
    setEditingSite(null);
    setSiteName('');
    setSiteType('Office');
    setSiteLocation('');
    setSiteIsActive(true);
    setSiteModalError(null);
    setSiteModalOpen(true);
  };

  const openEditSite = (site: SiteRecord) => {
    setEditingSite(site);
    setSiteName(site.name);
    setSiteType(site.siteType);
    setSiteLocation(site.location);
    setSiteIsActive(site.isActive);
    setSiteModalError(null);
    setSiteModalOpen(true);
  };

  const handleSaveSite = async (event: FormEvent) => {
    event.preventDefault();
    setSiteModalError(null);
    setBannerSuccess(null);

    if (!siteName.trim() || !siteLocation.trim()) {
      setSiteModalError('Site name and location are required.');
      return;
    }

    setSiteSaving(true);
    try {
      if (editingSite) {
        await updateSite(editingSite.id, {
          name: siteName.trim(),
          siteType,
          location: siteLocation.trim(),
          isActive: siteIsActive,
        });
        setBannerSuccess(`Updated site '${siteName.trim()}'.`);
      } else {
        await createSite({
          name: siteName.trim(),
          siteType,
          location: siteLocation.trim(),
          isActive: siteIsActive,
        });
        setBannerSuccess(`Created site '${siteName.trim()}'.`);
      }
      setSiteModalOpen(false);
      await loadData();
    } catch (err) {
      setSiteModalError(extractApiErrorMessage(err, 'Unable to save site.'));
    } finally {
      setSiteSaving(false);
    }
  };

  const handleToggleSiteActive = async (site: SiteRecord) => {
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await updateSite(site.id, { isActive: !site.isActive });
      setBannerSuccess(`Site '${site.name}' is now ${site.isActive ? 'inactive' : 'active'}.`);
      await loadData();
    } catch (err) {
      setBannerError(extractApiErrorMessage(err, 'Failed to update site status.'));
    }
  };

  const openCreateAsset = () => {
    setEditingAsset(null);
    setAssetSiteId(sites[0]?.id ?? '');
    setAssetType('CCTV_Channel');
    setAssetName('');
    setAssetSourceId('');
    setAssetRtspUrl('');
    setAssetOwnerName('');
    setAssetSupportContact('');
    setAssetStatus('Online');
    setAssetModalError(null);
    setAssetModalOpen(true);
  };

  const openEditAsset = (asset: AssetRecord) => {
    setEditingAsset(asset);
    setAssetSiteId(asset.siteId);
    setAssetType(asset.assetType);
    setAssetName(asset.name);
    setAssetSourceId(asset.sourceIdentifier);
    setAssetRtspUrl(asset.rtspUrl ?? '');
    setAssetOwnerName(asset.ownerName);
    setAssetSupportContact(asset.supportContact);
    setAssetStatus(asset.status);
    setAssetModalError(null);
    setAssetModalOpen(true);
  };

  const handleSaveAsset = async (event: FormEvent) => {
    event.preventDefault();
    setAssetModalError(null);
    setBannerSuccess(null);

    if (
      !assetSiteId ||
      !assetName.trim() ||
      !assetSourceId.trim() ||
      !assetOwnerName.trim() ||
      !assetSupportContact.trim()
    ) {
      setAssetModalError('All asset fields (site, name, source ID, owner, contact) are required.');
      return;
    }

    const trimmedRtspUrl = assetRtspUrl.trim();
    if (
      assetType === 'CCTV_Channel' &&
      trimmedRtspUrl &&
      !/^rtsps?:\/\//i.test(trimmedRtspUrl)
    ) {
      setAssetModalError('RTSP Source URL must start with rtsp:// or rtsps://.');
      return;
    }

    setAssetSaving(true);
    try {
      if (editingAsset) {
        await updateAsset(editingAsset.id, {
          siteId: assetSiteId,
          assetType,
          name: assetName.trim(),
          sourceIdentifier: assetSourceId.trim(),
          rtspUrl: assetType === 'CCTV_Channel' ? trimmedRtspUrl : '',
          ownerName: assetOwnerName.trim(),
          supportContact: assetSupportContact.trim(),
          status: assetStatus,
        });
        setBannerSuccess(`Updated asset '${assetName.trim()}'.`);
      } else {
        await createAsset({
          siteId: assetSiteId,
          assetType,
          name: assetName.trim(),
          sourceIdentifier: assetSourceId.trim(),
          rtspUrl: assetType === 'CCTV_Channel' && trimmedRtspUrl ? trimmedRtspUrl : undefined,
          ownerName: assetOwnerName.trim(),
          supportContact: assetSupportContact.trim(),
          status: assetStatus,
        });
        setBannerSuccess(`Registered asset '${assetName.trim()}'.`);
      }
      setAssetModalOpen(false);
      await loadData();
    } catch (err) {
      setAssetModalError(extractApiErrorMessage(err, 'Unable to save asset.'));
    } finally {
      setAssetSaving(false);
    }
  };

  const handleConfirmDeleteAsset = async () => {
    if (!deletingAsset) {
      return;
    }

    setAssetDeleting(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await deleteAsset(deletingAsset.id);
      setBannerSuccess(`Deleted asset '${deletingAsset.name}' (${deletingAsset.sourceIdentifier}).`);
      setDeletingAsset(null);
      await loadData();
    } catch (err) {
      setBannerError(extractApiErrorMessage(err, 'Unable to delete asset.'));
      setDeletingAsset(null);
    } finally {
      setAssetDeleting(false);
    }
  };

  const handleToggleAssetStatus = async (asset: AssetRecord) => {
    setBannerError(null);
    setBannerSuccess(null);
    const nextStatus: AssetStatus = asset.status === 'Offline' ? 'Online' : 'Offline';
    try {
      await updateAsset(asset.id, { status: nextStatus });
      setBannerSuccess(`Asset '${asset.name}' set to ${nextStatus}.`);
      await loadData();
    } catch (err) {
      setBannerError(extractApiErrorMessage(err, 'Failed to toggle asset status.'));
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Administration &bull; Infrastructure Registry
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">
            Sites &amp; Operational Assets
          </h2>
          <p className="mt-1 text-sm text-[#627D98]">
            Configure Steel Buddy facilities, Dahua Recorders/CCTV channels, Fleet GPS vehicles, and BI reports.
          </p>
        </div>

        <CommandButton
          variant="primary"
          size="md"
          icon={Plus}
          onClick={activeTab === 'sites' ? openCreateSite : openCreateAsset}
        >
          {activeTab === 'sites' ? 'Add Site' : 'Register Asset'}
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

      {/* Animated Tab Switcher */}
      <div className="inline-flex rounded-xl border border-[#D8E4F0] bg-[#F1F5F9] p-1">
        {(
          [
            { id: 'sites', label: `Sites (${sites.length})`, icon: Building2 },
            { id: 'assets', label: `Assets (${assets.length})`, icon: Server },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                isActive ? 'text-white' : 'text-[#334E68] hover:text-[#005B9F]'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="sitesAssetsTabIndicator"
                  transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                  className="absolute inset-0 rounded-lg bg-[#005B9F] shadow-xs"
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5" />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      {activeTab === 'sites' ? (
        <GlassCard className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#627D98]" />
              <input
                type="text"
                value={siteSearch}
                onChange={(e) => setSiteSearch(e.target.value)}
                placeholder="Search sites by name or location..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2 pr-4 pl-10 text-sm text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
              />
            </div>

            <select
              value={siteTypeFilter}
              onChange={(e) => setSiteTypeFilter(e.target.value as SiteType | '')}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            >
              <option value="">All Site Types</option>
              {siteTypes.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </GlassCard>
      ) : (
        <GlassCard className="p-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#627D98]" />
              <input
                type="text"
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
                placeholder="Search name, source ID, owner..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-white py-2 pr-4 pl-10 text-sm text-[#0D243C] placeholder-[#94A3B8] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
              />
            </div>

            <select
              value={assetSiteFilter}
              onChange={(e) => setAssetSiteFilter(e.target.value)}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            >
              <option value="">All Sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={assetTypeFilter}
              onChange={(e) => setAssetTypeFilter(e.target.value as AssetType | '')}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            >
              <option value="">All Asset Types</option>
              {assetTypes.map((at) => (
                <option key={at} value={at}>
                  {at}
                </option>
              ))}
            </select>

            <select
              value={assetStatusFilter}
              onChange={(e) => setAssetStatusFilter(e.target.value as AssetStatus | '')}
              className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0D243C] focus:border-[#005B9F] focus:outline-none focus:ring-2 focus:ring-[#005B9F]/15"
            >
              <option value="">All Statuses</option>
              {assetStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </GlassCard>
      )}

      {/* Tab Content */}
      {loading ? (
        <SkeletonCard variant="panel" />
      ) : activeTab === 'sites' ? (
        sites.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No sites match the current filter."
            description="Create a new facility site or clear your search filter."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {sites.map((site) => (
              <GlassCard key={site.id} interactive className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md border border-[#C59648]/40 bg-[#FDF7E8] px-2 py-0.5 text-[11px] font-semibold text-[#8B5E1A]">
                        {site.siteType}
                      </span>
                      <StatusBadge
                        state={site.isActive ? 'Online' : 'Offline'}
                        text={site.isActive ? 'Active' : 'Inactive'}
                      />
                    </div>
                    <h3 className="mt-2.5 text-lg font-bold text-[#0D243C]">{site.name}</h3>
                    <p className="mt-0.5 text-xs text-[#627D98]">{site.location}</p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-xl border border-[#D8E4F0] bg-[#F8FAFC] py-2">
                    <p className="font-mono-telemetry text-base font-bold text-[#0D243C]">
                      {site.totalAssets}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-[#627D98]">Total</p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 py-2">
                    <p className="font-mono-telemetry text-base font-bold text-emerald-700">
                      {site.onlineAssets}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-emerald-700/80">
                      Online
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50 py-2">
                    <p className="font-mono-telemetry text-base font-bold text-amber-700">
                      {site.degradedAssets}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-amber-700/80">
                      Degraded
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50 py-2">
                    <p className="font-mono-telemetry text-base font-bold text-rose-700">
                      {site.offlineAssets}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-rose-700/80">
                      Offline
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end gap-2 border-t border-[#D8E4F0] pt-3">
                  <CommandButton
                    variant="ghost"
                    size="sm"
                    icon={Pencil}
                    onClick={() => openEditSite(site)}
                  >
                    Edit
                  </CommandButton>
                  <CommandButton
                    variant="secondary"
                    size="sm"
                    icon={Power}
                    onClick={() => void handleToggleSiteActive(site)}
                  >
                    {site.isActive ? 'Deactivate' : 'Activate'}
                  </CommandButton>
                </div>
              </GlassCard>
            ))}
          </div>
        )
      ) : assets.length === 0 ? (
        <EmptyState
          icon={Server}
          title="No assets match the selected filters."
          description="Adjust site, asset type, or status filters, or register a new asset."
        />
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#D8E4F0] bg-[#F1F5F9] text-[11px] font-semibold uppercase tracking-[0.14em] text-[#627D98]">
                  <th className="px-5 py-3.5">Asset / Source ID</th>
                  <th className="px-5 py-3.5">Type &amp; Site</th>
                  <th className="px-5 py-3.5">Owner &amp; Support</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {assets.map((asset) => (
                  <tr key={asset.id} className="transition hover:bg-[#F8FAFC]">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#0D243C]">{asset.name}</p>
                      <p className="font-mono-telemetry mt-0.5 text-xs font-semibold text-[#005B9F]">
                        {asset.sourceIdentifier}
                      </p>
                      {asset.assetType === 'CCTV_Channel' && asset.rtspUrl && (
                        <p
                          className="font-mono-telemetry mt-0.5 max-w-[260px] truncate text-[11px] text-[#627D98]"
                          title={maskRtspUrl(asset.rtspUrl)}
                        >
                          {maskRtspUrl(asset.rtspUrl)}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span className="rounded-md border border-[#C59648]/40 bg-[#FDF7E8] px-2 py-0.5 text-xs font-semibold text-[#8B5E1A]">
                        {asset.assetType}
                      </span>
                      <p className="mt-1 text-xs text-[#627D98]">{asset.siteName}</p>
                    </td>
                    <td className="px-5 py-4 text-xs">
                      <p className="font-medium text-[#0D243C]">{asset.ownerName}</p>
                      <p className="font-mono-telemetry mt-0.5 text-[#627D98]">
                        {asset.supportContact}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge
                        state={mapAssetStatusToBadge(asset.status)}
                        text={asset.status}
                      />
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <CommandButton
                          variant="ghost"
                          size="sm"
                          icon={Pencil}
                          onClick={() => openEditAsset(asset)}
                        >
                          Edit
                        </CommandButton>
                        <CommandButton
                          variant="ghost"
                          size="sm"
                          icon={Power}
                          onClick={() => void handleToggleAssetStatus(asset)}
                        >
                          {asset.status === 'Offline' ? 'Mark Online' : 'Mark Offline'}
                        </CommandButton>
                        <CommandButton
                          variant="ghost"
                          size="sm"
                          icon={Trash2}
                          className="text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                          onClick={() => setDeletingAsset(asset)}
                        >
                          Delete
                        </CommandButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {/* Create / Edit Site Modal */}
      <ModalDialog
        open={siteModalOpen}
        onClose={() => setSiteModalOpen(false)}
        title={editingSite ? `Edit Site — ${editingSite.name}` : 'Create Operational Site'}
        subtitle="Master site records are deactivated rather than hard-deleted."
      >
        <form onSubmit={(e) => void handleSaveSite(e)} className="space-y-4">
          {siteModalError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{siteModalError}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Site Name</label>
            <input
              type="text"
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              className={adminInputClass}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Site Type</label>
            <select
              value={siteType}
              onChange={(e) => setSiteType(e.target.value as SiteType)}
              className={adminInputClass}
            >
              {siteTypes.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Location</label>
            <input
              type="text"
              value={siteLocation}
              onChange={(e) => setSiteLocation(e.target.value)}
              className={adminInputClass}
              required
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[#334E68]">
            <input
              type="checkbox"
              checked={siteIsActive}
              onChange={(e) => setSiteIsActive(e.target.checked)}
              className="h-4 w-4 accent-[#005B9F]"
            />
            <span>Site Active</span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <CommandButton variant="ghost" size="sm" onClick={() => setSiteModalOpen(false)}>
              Cancel
            </CommandButton>
            <CommandButton type="submit" variant="primary" size="sm" loading={siteSaving}>
              {editingSite ? 'Save Site' : 'Create Site'}
            </CommandButton>
          </div>
        </form>
      </ModalDialog>

      {/* Create / Edit Asset Modal */}
      <ModalDialog
        open={assetModalOpen}
        onClose={() => setAssetModalOpen(false)}
        title={editingAsset ? `Edit Asset — ${editingAsset.name}` : 'Register Operational Asset'}
        subtitle="Unique per (Site, Source Identifier) in PostgreSQL."
      >
        <form onSubmit={(e) => void handleSaveAsset(e)} className="space-y-4">
          {assetModalError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{assetModalError}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Site</label>
              <select
                value={assetSiteId}
                onChange={(e) => setAssetSiteId(e.target.value)}
                className={adminInputClass}
                required
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Asset Type</label>
              <select
                value={assetType}
                onChange={(e) => setAssetType(e.target.value as AssetType)}
                className={adminInputClass}
              >
                {assetTypes.map((at) => (
                  <option key={at} value={at}>
                    {at}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Asset Name</label>
              <input
                type="text"
                value={assetName}
                onChange={(e) => setAssetName(e.target.value)}
                className={adminInputClass}
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
                Source Identifier
              </label>
              <input
                type="text"
                value={assetSourceId}
                onChange={(e) => setAssetSourceId(e.target.value)}
                placeholder="e.g. DAHUA-CH-17 or GPS-VIZ-004"
                className={adminInputClass}
                required
              />
            </div>
          </div>

          {assetType === 'CCTV_Channel' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
                Camera RTSP Source URL
              </label>
              <input
                type="text"
                value={assetRtspUrl}
                onChange={(e) => setAssetRtspUrl(e.target.value)}
                placeholder="rtsp://admin:password@192.168.1.100:554/cam/realmonitor?channel=17&subtype=1"
                className={`${adminInputClass} font-mono-telemetry text-xs`}
              />
              <p className="mt-1 text-[11px] text-[#627D98]">
                Optional for seeded channels using config fallback. Online/Degraded cameras auto-sync to MediaMTX.
              </p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
                Business Owner
              </label>
              <input
                type="text"
                value={assetOwnerName}
                onChange={(e) => setAssetOwnerName(e.target.value)}
                className={adminInputClass}
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334E68]">
                Support Contact
              </label>
              <input
                type="text"
                value={assetSupportContact}
                onChange={(e) => setAssetSupportContact(e.target.value)}
                className={adminInputClass}
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#334E68]">Status</label>
            <select
              value={assetStatus}
              onChange={(e) => setAssetStatus(e.target.value as AssetStatus)}
              className={adminInputClass}
            >
              {assetStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <CommandButton variant="ghost" size="sm" onClick={() => setAssetModalOpen(false)}>
              Cancel
            </CommandButton>
            <CommandButton type="submit" variant="primary" size="sm" loading={assetSaving}>
              {editingAsset ? 'Save Asset' : 'Register Asset'}
            </CommandButton>
          </div>
        </form>
      </ModalDialog>

      {/* Confirm Delete Asset Modal */}
      <ModalDialog
        open={Boolean(deletingAsset)}
        onClose={() => !assetDeleting && setDeletingAsset(null)}
        title="Delete Operational Asset"
        subtitle="Removes this asset from PostgreSQL and unregisters its MediaMTX path if applicable."
      >
        {deletingAsset && (
          <div className="space-y-4">
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
              Permanently delete{' '}
              <span className="font-semibold">{deletingAsset.name}</span> (
              <span className="font-mono-telemetry font-semibold">
                {deletingAsset.sourceIdentifier}
              </span>
              )? Linked historical vehicle trips and incidents keep their records with asset link cleared.
            </div>
            <div className="flex items-center justify-end gap-3">
              <CommandButton
                variant="ghost"
                size="sm"
                onClick={() => setDeletingAsset(null)}
                disabled={assetDeleting}
              >
                Cancel
              </CommandButton>
              <CommandButton
                variant="primary"
                size="sm"
                icon={Trash2}
                loading={assetDeleting}
                className="bg-rose-600 hover:bg-rose-700"
                onClick={() => void handleConfirmDeleteAsset()}
              >
                Delete Asset
              </CommandButton>
            </div>
          </div>
        )}
      </ModalDialog>
    </PageTransition>
  );
}
