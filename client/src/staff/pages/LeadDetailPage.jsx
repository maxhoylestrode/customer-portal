import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  ArrowRightLeft,
  CalendarClock,
  ExternalLink,
  Lock,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  StickyNote,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import LeadFormModal from '../components/pipeline/LeadFormModal';
import LostReasonModal from '../components/pipeline/LostReasonModal';
import ConvertLeadModal from '../components/pipeline/ConvertLeadModal';
import { markLost, moveStage, winLead } from '../components/pipeline/actions';
import { wonToast } from '../components/pipeline/wonToast';
import DueDate from '../components/tasks/DueDate';
import { Avatar } from '../components/tasks/AssigneeAvatars';
import { apiError, dayKey, formatDay } from '../constants/tasks';
import {
  ACTIVITY_TYPES,
  STAGES,
  formatMoney,
  isClosed,
  lostReasonLabel,
  serviceLabel,
  sourceLabel,
  stageOf,
} from '../constants/pipeline';

const MANUAL = ['call', 'email', 'meeting', 'note'];

const ACTIVITY_ICON = {
  call: PhoneCall,
  email: Mail,
  meeting: Users,
  note: StickyNote,
  created: Plus,
  stage_changed: ArrowRightLeft,
  owner_changed: UserPlus,
  next_action_set: CalendarClock,
  converted: Trophy,
};

function websiteHref(url) {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function timeAgo(iso) {
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function LeadDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [lead, setLead] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [editing, setEditing] = useState(false);
  const [askLost, setAskLost] = useState(false);
  const [askConvert, setAskConvert] = useState(false);

  useEffect(() => {
    setLead(null);
    setNotFound(false);
    api
      .get(`/leads/${id}`)
      .then((r) => setLead(r.data))
      .catch((err) => {
        if (err?.response?.status === 404) setNotFound(true);
        else toast.error(apiError(err, 'Could not load the lead'));
      });
  }, [id]);

  if (notFound) {
    return (
      <div className="py-16 text-center">
        <p className="text-gray-500">That lead doesn't exist (it may have been deleted).</p>
        <Link to="/staff/pipeline" className="mt-3 inline-block text-sm text-brand-600 hover:underline">
          Back to the pipeline
        </Link>
      </div>
    );
  }
  if (!lead) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-gray-200/70" />
        <div className="h-48 animate-pulse rounded-xl bg-gray-200/70" />
      </div>
    );
  }

  const stage = stageOf(lead.stage);
  const editable = lead.canEdit;
  const stageLocked = !editable || !!lead.convertedClientId;
  const closed = isClosed(lead.stage);

  const changeStage = async (next) => {
    if (next === lead.stage) return;
    if (next === 'lost') return setAskLost(true);
    try {
      if (next === 'won') {
        const res = await winLead(lead);
        setLead(res.lead);
        wonToast(lead.businessName, res.clientId, navigate);
      } else {
        setLead(await moveStage(lead, next));
      }
    } catch (err) {
      toast.error(apiError(err, next === 'won' ? 'Could not create the client' : 'Could not move the lead'));
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete ${lead.businessName} and its whole history? This can't be undone.`)) return;
    try {
      await api.delete(`/leads/${lead.id}`);
      toast.success('Lead deleted');
      navigate('/staff/pipeline');
    } catch (err) {
      toast.error(apiError(err, 'Could not delete the lead'));
    }
  };

  return (
    <div className="space-y-5">
      <Link to="/staff/pipeline" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-brand-600">
        <ArrowLeft className="h-4 w-4" /> Pipeline
      </Link>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold text-brand-700">{lead.businessName}</h1>
          <p className="mt-0.5 text-sm text-gray-500">
            {lead.contactName ? `${lead.contactName} · ` : ''}
            {sourceLabel(lead.source)} · added {formatDay(lead.createdAt, true)}
            {lead.createdBy ? ` by ${lead.createdBy.name}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {stageLocked ? (
            <span className={`rounded-full px-3 py-1.5 text-xs font-medium ${stage.pill}`}>{stage.label}</span>
          ) : (
            <select
              value={lead.stage}
              onChange={(e) => changeStage(e.target.value)}
              className={`rounded-full border-0 px-3 py-1.5 text-xs font-medium ${stage.pill} focus:outline-none focus:ring-2 focus:ring-brand-300`}
            >
              {STAGES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
          {editable && (
            <>
              <button onClick={() => setEditing(true)} className="btn-secondary inline-flex items-center gap-1.5 text-sm">
                <Pencil className="h-3.5 w-3.5" /> Edit
              </button>
              <button
                onClick={remove}
                className="rounded-lg border border-gray-200 p-2 text-gray-400 hover:border-red-200 hover:text-red-600"
                title="Delete lead"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {!editable && (
        <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-600">
          <Lock className="h-4 w-4 shrink-0 text-gray-400" />
          View only. Only {lead.createdBy?.name ?? 'the person who added it'} or an admin can change this lead.
        </div>
      )}

      {/* Won / converted banners */}
      {lead.convertedClient ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
          <span className="flex items-center gap-2 text-sm text-emerald-800">
            <Trophy className="h-4 w-4" /> Won and converted to a client
          </span>
          <Link to={`/staff/clients/${lead.convertedClient.id}`} className="text-sm font-medium text-emerald-700 hover:underline">
            Open {lead.convertedClient.name} →
          </Link>
        </div>
      ) : (
        editable &&
        lead.stage !== 'lost' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3">
            <span className="text-sm text-gray-600">
              {lead.stage === 'won' ? 'Won, but not set up as a client yet.' : 'Signed them up?'}
            </span>
            <button onClick={() => setAskConvert(true)} className="btn-primary inline-flex items-center gap-1.5 text-sm">
              <Trophy className="h-4 w-4" /> Convert to client
            </button>
          </div>
        )
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Left: details */}
        <div className="space-y-5 lg:col-span-1">
          {!closed && <NextStepCard lead={lead} editable={editable} onSaved={setLead} />}

          {lead.stage === 'lost' && (
            <section className="card p-5">
              <h2 className="text-sm font-semibold text-brand-700">Lost</h2>
              <p className="mt-1 text-sm text-red-600">{lostReasonLabel(lead.lostReason)}</p>
              {lead.closedAt && <p className="mt-1 text-xs text-gray-500">on {formatDay(lead.closedAt, true)}</p>}
            </section>
          )}

          <section className="card space-y-3 p-5">
            <h2 className="text-sm font-semibold text-brand-700">Details</h2>
            <Detail label="Value">
              <div className="space-y-0.5">
                {lead.valueOneOff ? <p>{formatMoney(lead.valueOneOff)} one-off</p> : null}
                {lead.valueMonthly ? <p>{formatMoney(lead.valueMonthly)} / month</p> : null}
                {lead.valueAnnual ? <p>{formatMoney(lead.valueAnnual)} / year</p> : null}
                {!lead.valueOneOff && !lead.valueMonthly && !lead.valueAnnual && <p className="text-gray-400">Not set</p>}
              </div>
            </Detail>
            <Detail label="Interested in">
              {lead.services?.length ? lead.services.map(serviceLabel).join(', ') : <span className="text-gray-400">Not set</span>}
            </Detail>
            <Detail label="Owner">
              {lead.owner ? (
                <span className="flex items-center gap-1.5">
                  <Avatar user={lead.owner} size="h-6 w-6 text-[11px]" ring={false} /> {lead.owner.name}
                </span>
              ) : (
                <span className="text-gray-400">Nobody</span>
              )}
            </Detail>
            {lead.email && (
              <Detail label="Email">
                <a href={`mailto:${lead.email}`} className="flex items-center gap-1.5 text-brand-600 hover:underline">
                  <Mail className="h-3.5 w-3.5" /> {lead.email}
                </a>
              </Detail>
            )}
            {lead.phone && (
              <Detail label="Phone">
                <a href={`tel:${lead.phone}`} className="flex items-center gap-1.5 text-brand-600 hover:underline">
                  <Phone className="h-3.5 w-3.5" /> {lead.phone}
                </a>
              </Detail>
            )}
            {lead.website && (
              <Detail label="Website">
                <a
                  href={websiteHref(lead.website)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 break-all text-brand-600 hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" /> {lead.website}
                </a>
              </Detail>
            )}
            {lead.notes && (
              <Detail label="Notes">
                <p className="whitespace-pre-wrap">{lead.notes}</p>
              </Detail>
            )}
          </section>
        </div>

        {/* Right: activity */}
        <div className="space-y-5 lg:col-span-2">
          {editable && <LogActivity lead={lead} onSaved={setLead} />}
          <Timeline lead={lead} user={user} editable={editable} onChanged={setLead} />
        </div>
      </div>

      <LeadFormModal
        open={editing}
        lead={lead}
        onClose={() => setEditing(false)}
        onSaved={(updated) => {
          setEditing(false);
          setLead(updated);
        }}
      />
      <LostReasonModal
        open={askLost}
        lead={lead}
        onCancel={() => setAskLost(false)}
        onConfirm={async (reason, note) => {
          try {
            setLead(await markLost(lead, reason, note));
            setAskLost(false);
            toast.success('Marked as lost');
          } catch (err) {
            toast.error(apiError(err, 'Could not update the lead'));
          }
        }}
      />
      <ConvertLeadModal open={askConvert} lead={lead} onClose={() => setAskConvert(false)} onConverted={setLead} />
    </div>
  );
}

function Detail({ label, children }) {
  return (
    <div>
      <p className="text-xs text-gray-400">{label}</p>
      <div className="mt-0.5 text-sm text-gray-800">{children}</div>
    </div>
  );
}

// The single most important thing on a lead: what happens next, and when.
function NextStepCard({ lead, editable, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [action, setAction] = useState('');
  const [date, setDate] = useState('');
  const [saving, setSaving] = useState(false);

  const start = () => {
    setAction(lead.nextAction || '');
    setDate(dayKey(lead.nextActionDate));
    setEditing(true);
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put(`/leads/${lead.id}`, { nextAction: action, nextActionDate: date || null });
      onSaved(res.data);
      setEditing(false);
    } catch (err) {
      toast.error(apiError(err, 'Could not save the next step'));
    } finally {
      setSaving(false);
    }
  };

  const missing = !lead.nextAction && !lead.nextActionDate;

  return (
    <section className={`card p-5 ${missing ? 'border-amber-200' : ''}`}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-brand-700">Next step</h2>
        {editable && !editing && (
          <button onClick={start} className="text-xs text-brand-600 hover:underline">
            {missing ? 'Set one' : 'Change'}
          </button>
        )}
      </div>
      {editing ? (
        <form onSubmit={save} className="space-y-2">
          <input
            className="input"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder="e.g. Chase the proposal"
            autoFocus
          />
          <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} className="btn-secondary text-xs">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary text-xs">
              Save
            </button>
          </div>
        </form>
      ) : missing ? (
        <p className="text-sm text-amber-700">No next step. Leads without one are the ones that quietly die.</p>
      ) : (
        <div>
          <p className="text-sm text-gray-800">{lead.nextAction || 'Follow up'}</p>
          {lead.nextActionDate && <DueDate date={lead.nextActionDate} className="mt-1 inline-block" />}
        </div>
      )}
    </section>
  );
}

function LogActivity({ lead, onSaved }) {
  const [type, setType] = useState('call');
  const [body, setBody] = useState('');
  const [setNext, setSetNext] = useState(false);
  const [nextAction, setNextAction] = useState('');
  const [nextDate, setNextDate] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    setSaving(true);
    try {
      const payload = { type, body };
      if (setNext) {
        payload.nextAction = nextAction;
        payload.nextActionDate = nextDate || null;
      }
      const res = await api.post(`/leads/${lead.id}/activities`, payload);
      onSaved(res.data);
      setBody('');
      setSetNext(false);
      setNextAction('');
      setNextDate('');
    } catch (err) {
      toast.error(apiError(err, 'Could not save that'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card p-5">
      <form onSubmit={submit} className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {ACTIVITY_TYPES.map((t) => {
            const Icon = ACTIVITY_ICON[t.value];
            return (
              <button
                type="button"
                key={t.value}
                onClick={() => setType(t.value)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                  type === t.value
                    ? 'border-brand-600 bg-brand-100 text-brand-600'
                    : 'border-gray-300 bg-white text-gray-600 hover:border-gray-400'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
        <textarea
          className="input min-h-[70px]"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={
            type === 'call'
              ? 'How did the call go?'
              : type === 'email'
                ? 'What did you send or hear back?'
                : type === 'meeting'
                  ? 'What came out of the meeting?'
                  : 'Write a note…'
          }
        />
        <label className="flex items-center gap-2 text-xs text-gray-600">
          <input type="checkbox" checked={setNext} onChange={(e) => setSetNext(e.target.checked)} className="accent-brand-700" />
          Set the next step while I'm here
        </label>
        {setNext && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              className="input sm:col-span-2"
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="Next action"
            />
            <input type="date" className="input" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
          </div>
        )}
        <div className="flex justify-end">
          <button type="submit" disabled={saving || !body.trim()} className="btn-primary inline-flex items-center gap-1.5 text-sm">
            <MessageSquare className="h-4 w-4" /> {saving ? 'Saving…' : 'Log it'}
          </button>
        </div>
      </form>
    </section>
  );
}

function Timeline({ lead, user, editable, onChanged }) {
  const remove = async (a) => {
    if (!window.confirm('Delete this entry?')) return;
    try {
      await api.delete(`/leads/${lead.id}/activities/${a.id}`);
      onChanged({ ...lead, activities: lead.activities.filter((x) => x.id !== a.id) });
    } catch (err) {
      toast.error(apiError(err, 'Could not delete that'));
    }
  };

  const list = lead.activities || [];

  return (
    <section className="card p-5">
      <h2 className="mb-3 text-sm font-semibold text-brand-700">History</h2>
      {list.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-400">Nothing logged yet</p>
      ) : (
        <ol className="space-y-4">
          {list.map((a) => {
            const Icon = ACTIVITY_ICON[a.type] || StickyNote;
            const manual = MANUAL.includes(a.type);
            const canDelete = editable && manual && (user?.role !== 'sales' || a.userId === user?.id);
            return (
              <li key={a.id} className="group flex gap-3">
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                    manual ? 'bg-brand-100 text-brand-600' : 'bg-gray-100 text-gray-400'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  {manual ? (
                    <>
                      <p className="text-xs text-gray-500">
                        <span className="font-medium text-gray-700">{a.user?.name ?? 'Someone'}</span> logged a{' '}
                        {ACTIVITY_TYPES.find((t) => t.value === a.type)?.label.toLowerCase()} · {timeAgo(a.createdAt)}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{a.body}</p>
                    </>
                  ) : (
                    <p className="text-sm text-gray-600">
                      <span className="font-medium text-gray-700">{a.user?.name ?? 'Someone'}</span> {a.body}
                      <span className="text-xs text-gray-400"> · {timeAgo(a.createdAt)}</span>
                    </p>
                  )}
                </div>
                {canDelete && (
                  <button
                    onClick={() => remove(a)}
                    className="h-fit rounded p-1 text-gray-300 hover:text-red-600 focus:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
