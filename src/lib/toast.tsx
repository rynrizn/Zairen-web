import { reactWithZary } from '../stores/zary';
import { toast as sonner, type ExternalToast } from 'sonner';
import type { ReactNode } from 'react';
import { ToastCard, type ToastTone } from '../components/ui/ToastCard';

function variant(tone: ToastTone) {
  return (message: ReactNode, options?: ExternalToast) => {
    if (tone === 'success') reactWithZary('success');
    return sonner[tone](<ToastCard tone={tone}>{message}</ToastCard>, { ...options, icon: null });
  };
}

export const toast = Object.assign(
  (...args: Parameters<typeof sonner>) => sonner(...args), sonner, {
    success: variant('success'),
    error: variant('error'),
    info: variant('info'),
    warning: variant('warning'),
    loading: variant('loading'),
  }
);
