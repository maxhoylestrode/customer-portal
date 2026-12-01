import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../api';
import Modal from '../Modal';
import { useAuth } from '../../context/AuthContext';
import { apiError } from '../../constants/tasks';
import { SERVICES, serviceLabel } from '../../constants/pipeline';

// Turns a lead into a real Client (and optionally their first task), and
// marks the lead Won. Sales users can convert but can't create tasks.
export default function ConvertLeadModal({ open, lead, onClose, onConverted }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const canCreateTask = user?.role !== 'sales';
  const [createTask, setCreateTask] = useState(true);
  const [taskName, setTaskName] = useState('');
  const [taskType, setTaskType] = useState('other');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !lead) return;
    const first = lead.services?.[0] || 'other';
    setCreateTask(canCreateTask);
    setTaskType(first);
    setTaskName(first === 'other' ? `${lead.businessName} kick-off` : `${serviceLabel(first)} for ${lead.businessName}`);
  }, [open, lead, canCreateTask]);

  if (!lead) return null;

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post(`/leads/${lead.id}/convert`, {
        createTask: canCreateTask && createTask,
        taskName,
        taskType,
      });
      toast.success(`${lead.businessName} is now a client`);
      onConverted?.(res.data.lead);
      if (res.data.taskId) navigate(`/staff/tasks/${res.data.taskId}`);
      else navigate(`/staff/clients/${res.data.clientId}`);
    } catch (err) {
      toast.error(apiError(err, 'Could not convert the lead'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Convert ${lead.businessName} to a client`}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-gray-600">
          This creates a client record using the lead's contact details, marks the lead as <b>Won</b> and links the two.
          You can add a portal login and files from the client page afterwards.
        </p>

        {canCreateTask && (
          <div className="rounded-lg border border-gray-200 p-3">
            <label className="flex items-center gap-2 text-sm font-medium text-gray-800">
              <input
                type="checkbox"
                checked={createTask}
                onChange={(e) => setCreateTask(e.target.checked)}
                className="accent-brand-700"
              />
              Also create their first task
            </label>
            {createTask && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  className="input-field sm:col-span-2"
                  value={taskName}
                  onChange={(e) => setTaskName(e.target.value)}
                  placeholder="Task name"
                  required
                />
                <select className="input-field" value={taskType} onChange={(e) => setTaskType(e.target.value)}>
                  {SERVICES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary text-sm">
            Not now
          </button>
          <button type="submit" disabled={saving} className="btn-primary text-sm">
            {saving ? 'Converting…' : 'Convert to client'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
