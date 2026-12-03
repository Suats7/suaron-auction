import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  kind: 'success' | 'error' | 'info';
  message: string;
}

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <aside
      aria-live="polite"
      aria-label="Bildirimler"
      className="pointer-events-none fixed inset-x-0 top-14 z-50 flex flex-col items-center gap-2 px-3 sm:top-auto sm:bottom-4 sm:items-end sm:px-6"
    >
      {toasts.map((toast) => {
        const styleMap = {
          success:
            'border-emerald-500/45 bg-[#101D18]/95 text-emerald-100 shadow-emerald-950/50',
          error:
            'border-[#F44336]/55 bg-[#201214]/95 text-red-100 shadow-red-950/50',
          info: 'border-[#F5C542]/45 bg-[#151922]/95 text-amber-50 shadow-black/60',
        };
        const Icon =
          toast.kind === 'success'
            ? CheckCircle2
            : toast.kind === 'error'
              ? AlertCircle
              : Info;
        const iconColor =
          toast.kind === 'success'
            ? 'text-emerald-400'
            : toast.kind === 'error'
              ? 'text-[#F44336]'
              : 'text-[#F5C542]';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-xl backdrop-blur-md ${styleMap[toast.kind]}`}
          >
            <Icon
              className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`}
              aria-hidden="true"
            />
            <p className="flex-1 leading-snug">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-lg p-1 text-white/60 transition hover:bg-white/10 hover:text-white"
              aria-label="Bildirimi kapat"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </aside>
  );
}
