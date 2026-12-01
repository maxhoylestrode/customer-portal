import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../api';
import Modal from '../Modal';
import { useAuth } from '../../context/AuthContext';
import useTeamUsers from '../../hooks/useTeamUsers';
import { dayKey, apiError } from '../../constants/tasks';
import { STAGES, OPEN_STAGES, SOURCES, SERVICES, poundsToPence, penceToPounds } from '../../constants/pipeline';

const inputCls =
  'w-full rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-brand-700 focus:outline-none focus:ring-1 focus:ring-brand-700';

const EMPTY = {
  businessName: '',
  contactName: '',
  email: '',
  phone: '',
  website: '',
  source: 'other',
  services: [],
  stage: 'target',
  valueOneOff: '',
  valueMonthly: '',
  valueAnnual: '',
  nextAction: '',
  nextActionDate: '',
  notes: '',
  ownerId: '',
};

// Create or edit a lead. Stage is only picked when creating; after that it
// moves on the board or the detail page, so Lost always asks for a reason.
//  - lead: existing lead to edit (omit to create)
//  - defaultStage: starting stage for a new lead
//  - onSaved(lead)
export default function LeadFormModal({ open, lead, defaultStage, onClose, onSaved }) {
  const { user } = useAuth();
  const team = useTeamUsers();
  const isEdit = !!lead;
  const isSales = user?.role === 'sales';
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (lead) {
      setForm({
        businessName: lead.businessName || '',
        contactName: lead.contactName || '',
        email: lead.email || '',
        phone: lead.phone || '',
        website: lead.website || '',
        source: lead.source || 'other',
        services: lead.services || [],
        stage: lead.stage,
        valueOneOff: penceToPounds(lead.valueOneOff),
        valueMonthly: penceToPounds(lead.valueMonthly),
        valueAnnual: penceToPounds(lead.valueAnnual),
        nextAction: lead.nextAction || '',
        nextActionDate: dayKey(lead.nextActionDate),
        notes: lead.notes || '',
        ownerId: lead.ownerId ?? '',
      });
    } else {
      setForm({
        ...EMPTY,
        stage: OPEN_STAGES.includes(defaultStage) ? defaultStage : 'target',
        ownerId: user?.id ?? '',
      });
    }
  }, [open, lead, defaultStage, user?.id]);

  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));
  const toggleService = (v) =>
    setForm((f) => ({ ...f, services: f.services.includes(v) ? f.services.filter((s) => s !== v) : [...f.services, v] }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const values = {
      valueOneOff: poundsToPence(form.valueOneOff),
      valueMonthly: poundsToPence(form.valueMonthly),
      valueAnnual: poundsToPence(form.valueAnnual),
    };
    if (Object.values(values).some((v) => v === undefined)) {
      toast.error('Values need to be numbers, e.g. 1500 or 49.99');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        businessName: form.businessName,
        contactName: form.contactName,
        email: form.email,
        phone: form.phone,
        website: form.website,
        source: form.source,
        services: form.services,
        ...values,
        nextAction: form.nextAction,
        nextActionDate: form.nextActionDate || null,
        notes: form.notes,
      };
      if (!isSales) payload.ownerId = form.ownerId === '' ? null : Number(form.ownerId);
      if (!isEdit) payload.stage = form.stage;

      const res = isEdit ? await api.put(`/leads/${lead.id}`, payload) : await api.post('/leads', payload);
      toast.success(isEdit ? 'Lead updated' : 'Lead added');
      onSaved?.(res.data);
    } catch (err) {
      toast.error(apiError(err, 'Could not save the lead'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={isEdit ? 'Edit lead' : 'New lead'} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Business name *">
          <input
            className={inputCls}
            value={form.businessName}
            onChange={(e) => set('businessName', e.target.value)}
            placeholder="e.g. Rose Bakery"
            required
            autoFocus
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Contact name">
            <input className={inputCls} value={form.contactName} onChange={(e) => set('contactName', e.target.value)} />
          </Field>
          <Field label="Email">
            <input type="email" className={inputCls} value={form.email} onChange={(e) => set('email', e.target.value)} />
          </Field>
          <Field label="Phone">
            <input type="tel" className={inputCls} value={form.phone} onChange={(e) => set('phone', e.target.value)} />
          </Field>
          <Field label="Website">
            <input
              className={inputCls}
              value={form.website}
              onChange={(e) => set('website', e.target.value)}
              placeholder="their current site, if any"
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {!isEdit && (
            <Field label="Stage">
              <select className={inputCls} value={form.stage} onChange={(e) => set('stage', e.target.value)}>
                {STAGES.filter((s) => OPEN_STAGES.includes(s.value)).map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Source">
            <select className={inputCls} value={form.source} onChange={(e) => set('source', e.target.value)}>
              {SOURCES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          {!isSales && (
            <Field label="Owner">
              <select className={inputCls} value={form.ownerId} onChange={(e) => set('ownerId', e.target.value)}>
                <option value="">Nobody</option>
                {team.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

        <Field label="Interested in">
          <div className="flex flex-wrap gap-2">
            {SERVICES.map((s) => {
              const on = form.services.includes(s.value);
              return (
                <button
                  type="button"
                  key={s.value}
                  onClick={() => toggleService(s.value)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                    on ? 'border-brand-600 bg-brand-100 text-brand-600' : 'border-gray-300 bg-white text-gray-600 hover:border-gray-400'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </Field>

        <div>
          <p className="mb-1 text-sm font-medium text-gray-700">Estimated value</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <MoneyInput label="One-off" value={form.valueOneOff} onChange={(v) => set('valueOneOff', v)} />
            <MoneyInput label="Monthly" value={form.valueMonthly} onChange={(v) => set('valueMonthly', v)} />
            <MoneyInput label="Annual" value={form.valueAnnual} onChange={(v) => set('valueAnnual', v)} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Field label="Next action">
              <input
                className={inputCls}
                value={form.nextAction}
                onChange={(e) => set('nextAction', e.target.value)}
                placeholder="e.g. Call to book a discovery chat"
              />
            </Field>
          </div>
          <Field label="When">
            <input
              type="date"
              className={inputCls}
              value={form.nextActionDate}
              onChange={(e) => set('nextActionDate', e.target.value)}
            />
          </Field>
        </div>

        <Field label="Notes">
          <textarea
            className={`${inputCls} min-h-[80px]`}
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
            placeholder="Why they're a good fit, who referred them, anything useful"
          />
        </Field>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary text-sm">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn-primary text-sm">
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add lead'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      {children}
    </label>
  );
}

function MoneyInput({ label, value, onChange }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-gray-500">{label}</span>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">£</span>
        <input
          inputMode="decimal"
          className={`${inputCls} pl-7`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0"
        />
      </div>
    </label>
  );
}
