import { useCallback, useEffect, useState } from 'react';
import { AlertOctagon, CheckCircle2, RefreshCw } from 'lucide-react';
import { extractApiErrorMessage } from '../../api/client';
import { acceptShiftHandover } from '../../api/incidentsApi';
import { getMyShift } from '../../api/shiftsApi';
import type { MyShiftResponse } from '../../types/shifts';
import { PageTransition } from '../../components/motion/PageTransition';
import { IncidentDetailModal } from '../../components/incidents/IncidentDetailModal';
import { MyShiftContent } from '../../components/shifts/MyShiftContent';
import { CommandButton } from '../../components/ui/CommandButton';
import { GlassCard } from '../../components/ui/GlassCard';
import { SkeletonCard } from '../../components/ui/SkeletonCard';

export function MyShiftPage() {
  const [data, setData] = useState<MyShiftResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [acceptingDutyId, setAcceptingDutyId] = useState<string | null>(null);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);

  const loadMyShift = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getMyShift();
      setData(response);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load your shift workspace.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMyShift();
  }, [loadMyShift]);

  const handleAcceptHandover = async (dutyId: string) => {
    setAcceptingDutyId(dutyId);
    setError(null);
    setFeedback(null);
    try {
      const updated = await acceptShiftHandover(dutyId);
      setFeedback(`Accepted shift handover for '${updated.assetGroupName}'.`);
      await loadMyShift();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to accept shift handover.'));
    } finally {
      setAcceptingDutyId(null);
    }
  };

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#005B9F]">
            Engineer Workspace &bull; Scoped Operations
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0D243C]">My Shift</h2>
          <p className="mt-1 text-sm text-[#627D98]">
            Live assigned camera groups, fleet assets, BI reports, and urgent open exceptions.
          </p>
        </div>

        <CommandButton
          variant="secondary"
          size="md"
          icon={RefreshCw}
          loading={loading}
          onClick={() => void loadMyShift()}
        >
          Refresh Workspace
        </CommandButton>
      </div>

      {error && (
        <GlassCard accent="critical" className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-rose-800">
            <div className="flex items-center gap-3">
              <AlertOctagon className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
            <CommandButton
              variant="primary"
              size="sm"
              icon={RefreshCw}
              onClick={() => void loadMyShift()}
            >
              Retry
            </CommandButton>
          </div>
        </GlassCard>
      )}

      {feedback && (
        <GlassCard className="border-emerald-300 bg-emerald-50 p-4">
          <div className="flex items-center gap-3 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{feedback}</span>
          </div>
        </GlassCard>
      )}

      {loading && !data ? (
        <div className="space-y-4">
          <SkeletonCard variant="panel" />
          <div className="grid gap-4 lg:grid-cols-2">
            <SkeletonCard variant="panel" />
            <SkeletonCard variant="panel" />
          </div>
        </div>
      ) : (
        data && (
          <MyShiftContent
            data={data}
            onSelectIncident={(id) => setSelectedIncidentId(id)}
            onAcceptHandover={handleAcceptHandover}
            acceptingDutyId={acceptingDutyId}
          />
        )
      )}

      <IncidentDetailModal
        incidentId={selectedIncidentId}
        onClose={() => setSelectedIncidentId(null)}
        onUpdated={() => void loadMyShift()}
      />
    </PageTransition>
  );
}
