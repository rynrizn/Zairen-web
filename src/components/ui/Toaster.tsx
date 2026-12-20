import '../../styles/notices.css';
import { Toaster as SonnerToaster } from 'sonner';

export function Toaster() {
  return (
    <SonnerToaster position="bottom-center" toastOptions={{
      className: 'lab-notice',
      style: {
        background: 'var(--color-store-ink)',
        color: 'var(--color-store-paper)',
        border: '1px solid var(--color-brand-graphite)',
        borderRadius: 0,
        fontFamily: 'var(--font-body)',
      },
    }} />
  );
}
