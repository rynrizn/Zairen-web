import type { ReactNode } from 'react';
import { Check, CircleAlert, Info, LoaderCircle, TriangleAlert } from 'lucide-react';

const icons = { success: Check, error: CircleAlert, info: Info, warning: TriangleAlert, loading: LoaderCircle };
export type ToastTone = keyof typeof icons;

export function ToastCard({ tone, children }: { tone: ToastTone; children: ReactNode }) {
  const Icon = icons[tone];
  return <div className="flex items-center gap-3">
    <Icon aria-hidden size={19} className={tone === 'loading' ? 'motion-safe:animate-spin' : ''} />
    <span>{children}</span>
  </div>;
}
