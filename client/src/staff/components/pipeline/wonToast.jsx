import toast from 'react-hot-toast';
import { Trophy } from 'lucide-react';

// "Rose Bakery is now a client · Open client". The Toaster sits outside the
// router, so this takes the page's navigate() rather than rendering a <Link>.
export function wonToast(businessName, clientId, navigate) {
  toast.success(
    (t) => (
      <span className="flex items-center gap-3">
        <span>
          <b>{businessName}</b> is now a client
        </span>
        <button
          onClick={() => {
            toast.dismiss(t.id);
            navigate(`/staff/clients/${clientId}`);
          }}
          className="shrink-0 font-medium text-brand-600 hover:underline"
        >
          Open client
        </button>
      </span>
    ),
    { duration: 6000, icon: <Trophy className="h-4 w-4 text-emerald-500" /> }
  );
}
