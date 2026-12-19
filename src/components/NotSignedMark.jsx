import React, { useCallback, useEffect, useState } from 'react';
import { getUnsigned, setSigned, rowKey } from '../services/chequeSignatureApi';

// The "Not signed" mark on PDC / CDC tracker rows. The list of unsigned
// cheques comes from the server (cheque_signature_service.unsigned), so the
// rule lives in one place; see directives/cheque_signatures.md.

export function useUnsignedCheques() {
  const [keys, setKeys] = useState(new Set());

  const reload = useCallback(async () => {
    try {
      const list = await getUnsigned();
      setKeys(new Set(list.map(c => `${c.kind}|${c.bpvNo}|${c.chequeNo}`)));
    } catch (err) {
      console.warn('Could not load unsigned cheques:', err); // the tracker still works without the marks
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const isUnsigned = useCallback((kind, row) => keys.has(rowKey(kind, row)), [keys]);

  const markSigned = useCallback(async (kind, row) => {
    const key = rowKey(kind, row);
    const [k, bpvNo, ...rest] = key.split('|');
    await setSigned([{ kind: k, bpvNo, chequeNo: rest.join('|') }], true);
    setKeys(prev => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }, []);

  return { isUnsigned, markSigned, reload };
}

// paid: the row is already Released / Cleared, which counts as signed.
export default function NotSignedMark({ kind, row, paid, unsigned }) {
  const [saving, setSaving] = useState(false);
  if (paid || !unsigned.isUnsigned(kind, row)) return null;

  const onClick = async (e) => {
    e.stopPropagation();
    if (!window.confirm(`Mark cheque ${row.chequeNo} as signed by the manager?`)) return;
    setSaving(true);
    try {
      await unsigned.markSigned(kind, row);
    } catch (err) {
      window.alert(`Couldn't save: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={saving}
      title="The manager hasn't signed this cheque yet. Click once he has."
      className="block text-xs font-medium text-red-600 hover:text-red-800 hover:underline mt-0.5"
    >
      {saving ? 'Saving…' : 'Not signed'}
    </button>
  );
}
