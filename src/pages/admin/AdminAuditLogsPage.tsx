import React, { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { CowMilkingLoader } from '@/components/ui/CowMilkingLoader';
import { useToast } from '@/contexts/ToastContext';
import { listPlatformAuditLogs } from '@/services/adminService';
import type { PlatformAuditLog } from '@/types';

export const AdminAuditLogsPage: React.FC = () => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<PlatformAuditLog[]>([]);

  useEffect(() => {
    listPlatformAuditLogs()
      .then(setLogs)
      .catch((err) => showToast((err as Error).message || 'Could not load audit logs.', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#17231F]">Platform Audit Logs</h1>
        <p className="text-xs text-[#64748B]">
          Immutable record of administrative actions across Milk Mitra
        </p>
      </div>

      {loading ? (
        <CowMilkingLoader label="Loading audit logs..." />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No platform audit logs yet"
          description="Admin actions such as vendor activation/suspension and settings updates appear here."
        />
      ) : (
        <div className="rounded-2xl bg-white border border-[#E2E8F0] divide-y divide-[#E2E8F0] shadow-xs">
          {logs.map((log) => (
            <div key={log.id} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase text-[#087F5B]">
                  {log.action.replace(/_/g, ' ')}
                </span>
                <span className="text-[11px] text-[#64748B]">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
              <p className="text-sm text-[#17231F] mt-1">{log.summary}</p>
              {log.actorEmail && (
                <p className="text-[11px] text-[#64748B] mt-0.5">By: {log.actorEmail}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
