import { Badge } from '@/components/ui/badge';
import type { DocumentStatus } from '@/types/api';

type DisplayStatus = DocumentStatus | 'completed';

const statusConfig: Record<DisplayStatus, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; className: string }> = {
  pending: { label: 'Pending', variant: 'outline', className: 'border-amber-300 bg-amber-50 text-amber-700' },
  processing: { label: 'Processing', variant: 'outline', className: 'border-blue-300 bg-blue-50 text-blue-700' },
  classified: { label: 'Classified', variant: 'outline', className: 'border-yellow-300 bg-yellow-50 text-yellow-700' },
  extracted: { label: 'Extracted', variant: 'outline', className: 'border-emerald-300 bg-emerald-50 text-emerald-700' },
  completed: { label: 'Completed', variant: 'outline', className: 'border-emerald-300 bg-emerald-50 text-emerald-700' },
  failed: { label: 'Failed', variant: 'destructive', className: '' },
};

export function StatusBadge({ status }: { status: DisplayStatus }) {
  const config = statusConfig[status];
  return (
    <Badge variant={config.variant} className={config.className}>
      {config.label}
    </Badge>
  );
}
