import { useCallback, useEffect, useRef, useState } from 'react';
import { listOrders, listByLpo } from '../services/deliveryOrdersApi';

// The office's Delivery Orders page: every delivery order, and the LPOs they
// deliver. While any is still being read by the AI it refreshes every few
// seconds, so the supplier and items appear by themselves.
export default function useDeliveryOrders() {
  const [data, setData] = useState(null);
  const [lpos, setLpos] = useState(null);
  const [error, setError] = useState(null);
  const timer = useRef(null);

  const reload = useCallback(async () => {
    try {
      const [orders, byLpo] = await Promise.all([listOrders(), listByLpo()]);
      setData(orders);
      setLpos(byLpo);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const reading = data?.orders.filter((o) => o.aiStatus === 'pending').length || 0;
  useEffect(() => {
    clearTimeout(timer.current);
    if (reading) timer.current = setTimeout(reload, 5000);
    return () => clearTimeout(timer.current);
  }, [reading, data, reload]);

  return { data, lpos, reading, error, setError, reload };
}
