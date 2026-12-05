/**
 * The PDC Tracker's list of cheques, built the one way both the PDC page and
 * the dashboard alerts read it: PDC-type BPV line items (grouped by cheque
 * no, amounts summed) + manually added cheques, BPV winning on a clash, saved
 * statuses merged in, hidden cheques dropped.
 *
 * Moved out of PDCPage so the dashboard can never disagree with the tracker
 * about which cheques exist or whether they are released.
 */
import axios from 'axios';
import { bpvApi } from '../services/api';
import { API_BASE as API_BASE_URL } from '../services/apiBase';
import { isHidden } from './chequeDelete';

/**
 * @param {object} [bpvResponse] an already-fetched `bpvApi.getAll()` result,
 *   so a caller that needs the vouchers for something else fetches them once.
 * @returns {Promise<{pdcs: object[], pdcVouchers: object[]}>}
 */
export async function buildPdcList(bpvResponse) {
  // 1. All BPV vouchers (throws if the backend is down: the caller decides)
  const bpv = bpvResponse || await bpvApi.getAll();

  // 2. PDC type vouchers only
  const pdcVouchers = (bpv.data || []).filter(v => v.pdcType === 'PDC');

  // 3. PDCs from BPV line items. Several items can share one cheque, so
  //    group by chequeNo within each voucher and sum the amounts.
  const bpvPdcRecords = pdcVouchers.flatMap(voucher => {
    const itemsWithCheque = (voucher.lineItems || [])
      .filter(item => item.chequeNo && item.chequeDate);

    const chequeMap = new Map();
    itemsWithCheque.forEach((item, idx) => {
      const key = item.chequeNo;
      if (chequeMap.has(key)) {
        chequeMap.get(key).amount += parseFloat(item.debit) || 0;
      } else {
        chequeMap.set(key, {
          id: `${voucher.bpvNo}-${idx}`,
          bpvNo: voucher.bpvNo,
          bpvDate: voucher.date,
          company: item.companyName || '',
          chequeNo: item.chequeNo,
          chequeDate: item.chequeDate,
          amount: parseFloat(item.debit) || 0,
          description: item.description || '',
          status: 'Not Released', // Default, merged with the saved status below
          source: 'bpv'
        });
      }
    });

    return Array.from(chequeMap.values());
  });

  // 4. Manually added PDCs
  let manualPdcRecords = [];
  try {
    const manualResponse = await axios.get(`${API_BASE_URL}/pdc`);
    if (manualResponse.data.success) {
      manualPdcRecords = manualResponse.data.data
        .filter(pdc => pdc.chequeNo && pdc.chequeDate) // Must have cheque info
        .map(pdc => ({
          id: `manual-${pdc.id}`,
          rowIndex: pdc.rowIndex, // for deletion
          bpvNo: pdc.bpvNo || '',
          company: pdc.company || '',
          chequeNo: pdc.chequeNo,
          chequeDate: pdc.chequeDate,
          amount: pdc.amount || 0,
          description: pdc.description || '',
          status: pdc.status || 'Not Released',
          source: 'manual'
        }));
    }
  } catch (manualErr) {
    console.warn('Could not fetch manual PDCs:', manualErr);
  }

  // 5. Merge: manual first so BPV records (correct amounts) overwrite them
  const allPdcs = [...manualPdcRecords, ...bpvPdcRecords];
  const uniquePdcs = Array.from(
    new Map(allPdcs.map(pdc => [pdc.chequeNo, pdc])).values()
  );

  // 6. Saved statuses, and drop cheques the user hid from the tracker
  let visiblePdcs = uniquePdcs;
  try {
    const statusResponse = await axios.get(`${API_BASE_URL}/pdc/statuses`);
    if (statusResponse.data.success) {
      const statusMap = statusResponse.data.data;
      uniquePdcs.forEach(pdc => {
        if (statusMap[pdc.chequeNo]) {
          pdc.status = statusMap[pdc.chequeNo];
        }
      });
      visiblePdcs = uniquePdcs.filter(pdc => !isHidden(statusMap, pdc));
    }
  } catch (statusErr) {
    console.warn('Could not fetch PDC statuses:', statusErr);
  }

  return { pdcs: visiblePdcs, pdcVouchers };
}
