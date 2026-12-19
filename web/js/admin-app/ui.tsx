import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import {
  useTable,
  tableFeatures,
  rowSortingFeature,
  createSortedRowModel,
  sortFns,
  flexRender,
  type ColumnDef,
  type RowData,
  type SortingState,
} from '@tanstack/react-table';

export const adminTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

export type AdminColumnDef<T extends RowData> = ColumnDef<typeof adminTableFeatures, T, any>;
import { AlertTriangle, ArrowUpDown, ChevronLeft, ChevronRight, RefreshCw, X } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: Array<string | undefined | null | false>) {
  return twMerge(clsx(inputs));
}

export function AdminButton({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap';
  const sizes = size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3.5 text-sm';
  const variants = {
    primary: 'bg-[#38bdf8] text-[#04131d] hover:bg-[#7dd3fc] font-semibold',
    secondary: 'bg-[#1a1a20] text-[#f4f4f5] border border-[#2c2c35] hover:bg-[#22222a]',
    ghost: 'bg-transparent text-[#a1a1aa] hover:text-white hover:bg-[#1a1a20]',
    danger: 'bg-[#ef4444]/15 text-[#f87171] border border-[#ef4444]/30 hover:bg-[#ef4444]/25',
  };
  return (
    <button className={cn(base, sizes, variants[variant], className)} {...props}>
      {children}
    </button>
  );
}

export function StatusTag({ status }: { status: string }) {
  const s = (status || '').toLowerCase();
  let cls = 'text-[#a1a1aa] bg-[#1e1e24] border-[#2c2c34]';
  if (['active', 'completed', 'healthy', 'resolved', 'approved', 'sent'].includes(s)) {
    cls = 'text-[#34d399] bg-[#34d399]/10 border-[#34d399]/25';
  } else if (['suspended', 'failed', 'error', 'unreachable', 'removed', 'cancelled', 'refunded'].includes(s)) {
    cls = 'text-[#f87171] bg-[#f87171]/10 border-[#f87171]/25';
  } else if (['pending', 'queued', 'processing', 'running', 'trialing', 'in_progress', 'open', 'reachable_no_key'].includes(s)) {
    cls = 'text-[#fbbf24] bg-[#fbbf24]/10 border-[#fbbf24]/25';
  } else if (s.startsWith('auth_error')) {
    cls = 'text-[#fb923c] bg-[#fb923c]/10 border-[#fb923c]/25';
  }
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium capitalize', cls)}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: string;
}) {
  return (
    <div className="bg-[#111114] border border-[#24242b] rounded-xl p-4 flex flex-col justify-between gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#9898a3]">{label}</span>
        <span className={cn('p-1.5 rounded-lg bg-[#18181d] border border-[#26262f]', accent || 'text-[#38bdf8]')}>
          <Icon className="w-3.5 h-3.5" />
        </span>
      </div>
      <div className="text-2xl font-bold tracking-tight text-white tabular-nums">{value}</div>
      {hint && <div className="text-[11px] text-[#787885] tabular-nums">{hint}</div>}
    </div>
  );
}

export function AdminSwitch({
  checked,
  onCheckedChange,
  disabled,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <SwitchPrimitive.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      className={cn(
        'w-10 h-5.5 rounded-full relative transition-colors cursor-pointer border',
        checked ? 'bg-[#38bdf8] border-[#38bdf8]' : 'bg-[#222229] border-[#32323c]',
        disabled && 'opacity-50 cursor-not-allowed'
      )}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          'block w-4 h-4 rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-5' : 'translate-x-0.5'
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export function AdminDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs" />
        <Dialog.Content
          className={cn(
            'flontmie-admin fixed left-1/2 top-1/2 z-[130] w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-[#121216] border border-[#2a2a33] p-5 shadow-2xl max-h-[90vh] overflow-y-auto',
            maxWidth
          )}
        >
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <Dialog.Title className="text-base font-semibold text-white">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="text-xs text-[#9898a3] mt-1">{description}</Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="p-1.5 rounded-lg text-[#9898a3] hover:text-white hover:bg-[#1e1e25] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = true,
  loading = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}) {
  return (
    <AdminDialog open={open} onOpenChange={onOpenChange} title={title} maxWidth="max-w-md">
      <div className="space-y-4">
        <p className="text-sm text-[#c4c4cc] leading-relaxed">{message}</p>
        <div className="flex justify-end gap-2 pt-2">
          <AdminButton variant="secondary" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </AdminButton>
          <AdminButton variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={loading}>
            {loading ? 'Processing...' : confirmLabel}
          </AdminButton>
        </div>
      </div>
    </AdminDialog>
  );
}

export function LoadingSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-[#111114] border border-[#24242b] p-4 animate-pulse">
            <div className="h-3 w-24 bg-[#1f1f27] rounded mb-3" />
            <div className="h-6 w-16 bg-[#24242d] rounded" />
          </div>
        ))}
      </div>
      <div className="rounded-xl bg-[#111114] border border-[#24242b] p-4 space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-9 bg-[#17171d] rounded-lg animate-pulse" />
        ))}
      </div>
    </div>
  );
}

export function ErrorBanner({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="rounded-xl bg-[#ef4444]/10 border border-[#ef4444]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#f87171] shrink-0 mt-0.5" />
        <div>
          <div className="text-sm font-semibold text-white">Database Request Error</div>
          <div className="text-xs text-[#fca5a5] mt-0.5">{error}</div>
        </div>
      </div>
      {onRetry && (
        <AdminButton size="sm" variant="secondary" onClick={onRetry}>
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </AdminButton>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl bg-[#111114] border border-[#24242b] p-10 text-center flex flex-col items-center justify-center gap-2">
      <div className="text-sm font-semibold text-white">{title}</div>
      <div className="text-xs text-[#8f8f9b] max-w-md">{description}</div>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function DataTable<T extends RowData>({
  data,
  columns,
  page,
  pages,
  total,
  onPageChange,
  emptyTitle = 'No records found',
  emptyDescription = 'No rows in MySQL match your current filter.',
}: {
  data: T[];
  columns: AdminColumnDef<T>[];
  page?: number;
  pages?: number;
  total?: number;
  onPageChange?: (nextPage: number) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const table = useTable(
    {
      features: adminTableFeatures,
      data,
      columns,
      state: { sorting },
      onSortingChange: setSorting,
    },
    (state) => state
  );

  if (!data.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="rounded-xl bg-[#111114] border border-[#24242b] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-[#24242b] bg-[#141418] text-[11px] uppercase tracking-wider text-[#8e8e9a]">
                {hg.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  return (
                    <th key={header.id} className="px-4 py-3 font-semibold whitespace-nowrap">
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[#1e1e24]">
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="hover:bg-[#17171c] transition-colors">
                {row.getAllCells().map((cell) => (
                  <td key={cell.id} className="px-4 py-3 align-middle">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages && pages > 1 && page && onPageChange && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-[#24242b] bg-[#131317] text-xs text-[#9898a3]">
          <span className="tabular-nums">
            Page {page} of {pages} {total !== undefined ? `(${total} total records)` : ''}
          </span>
          <div className="flex items-center gap-1.5">
            <AdminButton size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </AdminButton>
            <AdminButton size="sm" variant="secondary" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
              Next <ChevronRight className="w-3.5 h-3.5" />
            </AdminButton>
          </div>
        </div>
      )}
    </div>
  );
}

export const AdminTabs = TabsPrimitive.Root;
export const AdminTabsList = ({ className, ...props }: React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>) => (
  <TabsPrimitive.List
    className={cn('inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#111114] border border-[#24242b]', className)}
    {...props}
  />
);
export const AdminTabsTrigger = ({ className, ...props }: React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>) => (
  <TabsPrimitive.Trigger
    className={cn(
      'px-3 py-1.5 rounded-md text-xs font-medium text-[#9898a3] hover:text-white data-[state=active]:bg-[#1e1e25] data-[state=active]:text-white cursor-pointer transition-colors',
      className
    )}
    {...props}
  />
);
export const AdminTabsContent = TabsPrimitive.Content;
