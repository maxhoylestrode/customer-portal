import { useEffect, useState } from 'react';
import Modal from '../Modal';
import { LOST_REASONS } from '../../constants/pipeline';

// Asked whenever a lead is moved to Lost. The reason is what makes the
// "why are we losing deals" question answerable later.
export default function LostReasonModal({ open, lead, onCancel, onConfirm }) {
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setReason('');
      setNote('');
      setSaving(false);
    }
  }, [open]);

  const submit = async (e) => {
    e.preventDefault();
    if (!reason) return;
    setSaving(true);
    try {
      await onConfirm(reason, note.trim());
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onCancel} title={`Why did we lose ${lead?.businessName ?? 'this lead'}?`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {LOST_REASONS.map((r) => (
            <label
              key={r.value}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                reason === r.value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <input
                type="radio"
                name="lost-reason"
                value={r.value}
                checked={reason === r.value}
                onChange={() => setReason(r.value)}
                className="accent-brand-700"
              />
              {r.label}
            </label>
          ))}
        </div>
        <textarea
          className="input-field min-h-[70px]"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Anything worth remembering? (optional, goes in the timeline)"
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="btn-secondary text-sm">
            Cancel
          </button>
          <button type="submit" disabled={!reason || saving} className="btn-danger text-sm">
            {saving ? 'Saving…' : 'Mark as lost'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
