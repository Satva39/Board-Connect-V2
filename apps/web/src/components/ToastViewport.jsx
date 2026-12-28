import { useEffect } from 'react';
import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import { useUiStore } from '../lib/uiStore.js';

export default function ToastViewport() {
  const { toast, clearToast } = useUiStore();
  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(clearToast, 3600);
    return () => window.clearTimeout(timeout);
  }, [toast, clearToast]);
  if (!toast) return null;
  const Icon = toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertCircle : Info;
  return <div className={`toast toast-${toast.tone}`} role="status"><Icon size={17} /><span>{toast.message}</span><button onClick={clearToast} aria-label="Dismiss notification"><X size={15} /></button></div>;
}
