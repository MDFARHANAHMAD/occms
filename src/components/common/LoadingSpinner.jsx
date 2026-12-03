import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Loading judicial records...', fullScreen = false }) {
  if (fullScreen) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6">
        <Loader2 className="h-9 w-9 animate-spin text-navy-800" />
        <p className="mt-3 text-sm font-medium text-slate-600">{label}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <Loader2 className="h-7 w-7 animate-spin text-navy-700" />
      <p className="mt-2.5 text-sm font-medium text-slate-500">{label}</p>
    </div>
  );
}
