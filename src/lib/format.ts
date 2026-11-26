export function formatInr(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || !Number.isFinite(paise)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export function formatShortDate(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function availabilityLabel(status: string): string {
  switch (status) {
    case 'available':
      return 'Available';
    case 'low_stock':
      return 'Low Stock';
    case 'out_of_stock':
      return 'Out of Stock';
    default:
      return status;
  }
}

export const ORDER_TIMELINE_STEPS = [
  'Order Request Submitted',
  'Pending Distributor Confirmation',
  'Confirmed',
  'Preparing Order',
  'Dispatched',
  'Out for Delivery',
  'Delivered',
] as const;

export function getStatusColorClass(status: string): string {
  switch (status) {
    case 'Delivered':
    case 'verified':
    case 'resolved':
      return 'text-[#16A34A]';
    case 'Cancelled':
    case 'Disputed':
    case 'rejected':
    case 'out_of_stock':
      return 'text-[#DC2626]';
    case 'Return Requested':
    case 'low_stock':
    case 'pending':
    case 'investigating':
      return 'text-[#D97706]';
    default:
      return 'text-[#18181B]';
  }
}
