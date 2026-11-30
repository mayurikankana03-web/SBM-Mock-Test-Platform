import { useEffect, useState, useCallback } from 'react';
import { ScrollText } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { PageHeader, Badge } from '@/components/ui';
import { CardSpinner, EmptyState } from '@/components/ui/Spinner';
import type { AuditLog } from '@/types/database';

export default function AdminAuditLogs() {
  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<AuditLog[]>([]);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('audit_log')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    setLogs((data as AuditLog[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  return (
    <div>
      <PageHeader title="Audit Logs" description="Track administrative actions and status changes" />

      {loading ? (
        <CardSpinner />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="h-8 w-8" />}
          title="No audit logs yet"
          description="Administrative actions like teacher approvals and account suspensions will be recorded here."
        />
      ) : (
        <div className="space-y-2">
          {logs.map((log) => (
            <div key={log.id} className="card flex items-start gap-4 p-4">
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-navy-800">
                <ScrollText className="h-4 w-4 text-navy-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-white">{log.action}</span>
                  {log.old_status && log.new_status && (
                    <Badge variant="neutral">{log.old_status} → {log.new_status}</Badge>
                  )}
                </div>
                {log.reason && <p className="mt-0.5 text-sm text-navy-400">{log.reason}</p>}
                <p className="mt-1 text-xs text-navy-500">
                  {new Date(log.created_at).toLocaleString()}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
