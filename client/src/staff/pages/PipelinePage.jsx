import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ChevronDown, ChevronRight, LayoutGrid, List, Lock, Plus, Search, Target, Trophy, X } from 'lucide-react';
import api from '../api';
import { useAuth } from '../context/AuthContext';
import useTeamUsers from '../hooks/useTeamUsers';
import LeadCard from '../components/pipeline/LeadCard';
import LeadFormModal from '../components/pipeline/LeadFormModal';
import LostReasonModal from '../components/pipeline/LostReasonModal';
import ConvertLeadModal from '../components/pipeline/ConvertLeadModal';
import PipelineSummary from '../components/pipeline/PipelineSummary';
import { markLost, moveStage } from '../components/pipeline/actions';
import DueDate from '../components/tasks/DueDate';
import { Avatar } from '../components/tasks/AssigneeAvatars';
import { apiError } from '../constants/tasks';
import {
  STAGES,
  SOURCES,
  SERVICES,
  isClosed,
  stageOf,
  sumValues,
  totalsLine,
  valueLine,
  lostReasonLabel,
} from '../constants/pipeline';

const selectCls =
  'rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-700 focus:border-brand-700 focus:outline-none';

function readView() {
  try {
    return localStorage.getItem('pipeline.view') === 'list' ? 'list' : 'board';
  } catch {
    return 'board';
  }
}

export default function PipelinePage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const get = (k) => searchParams.get(k) || '';

  const [leads, setLeads] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [view, setView] = useState(readView);
  const [search, setSearch] = useState(get('q'));
  const [collapsed, setCollapsed] = useState({});
  const [form, setForm] = useState({ open: false, stage: 'target' });
  const [lostFor, setLostFor] = useState(null);
  const [convertFor, setConvertFor] = useState(null);
  const [dragId, setDragId] = useState(null);
  const [overStage, setOverStage] = useState(null);
  const requestId = useRef(0);
  const team = useTeamUsers();

  const mine = get('mine') === '1';
  const due = get('due') === '1';
  const showClosed = get('closed') === '1';

  const setParam = (key, value) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true }
    );

  const setViewAndRemember = (v) => {
    setView(v);
    try {
      localStorage.setItem('pipeline.view', v);
    } catch {
      /* private mode: the choice just won't persist */
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if (search.trim() !== get('q')) setParam('q', search.trim());
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const paramsKey = searchParams.toString();
  useEffect(() => {
    const params = {};
    ['q', 'ownerId', 'source', 'service'].forEach((k) => {
      const v = searchParams.get(k);
      if (v) params[k] = v;
    });
    if (mine) params.mine = '1';
    if (due) params.due = '1';
    if (showClosed) params.includeClosed = '1';

    const myRequest = ++requestId.current;
    setLoading(true);
    api
      .get('/leads', { params })
      .then((r) => {
        if (myRequest === requestId.current) setLeads(Array.isArray(r.data) ? r.data : []);
      })
      .catch((err) => toast.error(apiError(err, 'Could not load the pipeline')))
      .finally(() => {
        if (myRequest === requestId.current) setLoading(false);
      });

    reloadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsKey, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const replaceLead = (updated) =>
    setLeads((prev) => {
      // Drop it from view if it just closed and closed leads are hidden
      if (isClosed(updated.stage) && !showClosed) return prev.filter((l) => l.id !== updated.id);
      return prev.map((l) => (l.id === updated.id ? { ...l, ...updated } : l));
    });

  // Drag/drop or select: Lost asks for a reason, Won offers to convert.
  const changeStage = async (lead, stage) => {
    if (lead.stage === stage) return;
    if (!lead.canEdit) {
      toast.error('You can only move leads you created');
      return;
    }
    if (stage === 'lost') {
      setLostFor(lead);
      return;
    }
    const before = lead;
    setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, stage } : l)));
    try {
      const updated = await moveStage(lead, stage);
      if (stage === 'won') {
        setConvertFor(updated);
        // keep it visible until the convert prompt is dealt with
        setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, ...updated } : l)));
      } else {
        replaceLead(updated);
      }
      reloadSummary();
    } catch (err) {
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? before : l)));
      toast.error(apiError(err, 'Could not move the lead'));
    }
  };

  // Summary follows the owner filter only (it's about the whole pipeline)
  function reloadSummary() {
    const summaryParams = mine ? { mine: '1' } : get('ownerId') ? { ownerId: get('ownerId') } : {};
    api
      .get('/leads/summary', { params: summaryParams })
      .then((r) => setSummary(r.data))
      .catch(() => {});
  }

  const confirmLost = async (reason, note) => {
    try {
      const updated = await markLost(lostFor, reason, note);
      replaceLead(updated);
      setLostFor(null);
      reloadSummary();
      toast.success('Marked as lost');
    } catch (err) {
      toast.error(apiError(err, 'Could not update the lead'));
    }
  };

  const anyFilter = get('q') || get('ownerId') || get('source') || get('service') || mine || due || showClosed;
  const clearFilters = () => {
    setSearch('');
    setSearchParams({}, { replace: true });
  };

  const byStage = (stage) => leads.filter((l) => l.stage === stage);

  const dropHandlers = (stage) => ({
    onDragOver: (e) => {
      e.preventDefault();
      setOverStage(stage);
    },
    onDragLeave: () => setOverStage((cur) => (cur === stage ? null : cur)),
    onDrop: (e) => {
      e.preventDefault();
      const id = Number(e.dataTransfer.getData('text/plain')) || dragId;
      const lead = leads.find((l) => l.id === id);
      setOverStage(null);
      setDragId(null);
      if (lead) changeStage(lead, stage);
    },
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-brand-700">Sales pipeline</h1>
          <p className="mt-0.5 text-sm text-gray-500">Prospects, where they're at, and what happens next</p>
        </div>
        <button
          onClick={() => setForm({ open: true, stage: 'target' })}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
        >
          <Plus className="h-4 w-4" /> New lead
        </button>
      </div>

      <PipelineSummary summary={summary} onFollowUps={() => setParam('due', '1')} />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leads…"
            className="w-44 rounded-lg border border-gray-300 bg-white py-2 pl-8 pr-3 text-xs focus:border-brand-700 focus:outline-none sm:w-52"
          />
        </div>

        <Chip active={mine} onClick={() => setParam('mine', mine ? '' : '1')}>
          My leads
        </Chip>
        {!mine && (
          <select className={selectCls} value={get('ownerId')} onChange={(e) => setParam('ownerId', e.target.value)}>
            <option value="">Any owner</option>
            {team.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        )}
        <select className={selectCls} value={get('source')} onChange={(e) => setParam('source', e.target.value)}>
          <option value="">Any source</option>
          {SOURCES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select className={selectCls} value={get('service')} onChange={(e) => setParam('service', e.target.value)}>
          <option value="">Any service</option>
          {SERVICES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        {due && (
          <Chip active onClick={() => setParam('due', '')}>
            Follow-ups due <X className="ml-1 inline h-3 w-3" />
          </Chip>
        )}
        <Chip active={showClosed} onClick={() => setParam('closed', showClosed ? '' : '1')}>
          Show won/lost
        </Chip>

        {anyFilter && (
          <button onClick={clearFilters} className="px-2 text-xs text-gray-500 hover:text-gray-800">
            Clear
          </button>
        )}

        <div className="ml-auto flex overflow-hidden rounded-lg border border-gray-300 bg-white">
          <button
            onClick={() => setViewAndRemember('board')}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium ${
              view === 'board' ? 'bg-brand-700 text-white' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Board
          </button>
          <button
            onClick={() => setViewAndRemember('list')}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium ${
              view === 'list' ? 'bg-brand-700 text-white' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <List className="h-3.5 w-3.5" /> List
          </button>
        </div>
      </div>

      {user?.role === 'sales' && (
        <p className="flex items-center gap-1.5 text-xs text-gray-500">
          <Lock className="h-3.5 w-3.5" /> You can see everyone's leads, but only edit the ones you've added.
        </p>
      )}

      {/* Content */}
      {loading && leads.length === 0 ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-200/70" />
          ))}
        </div>
      ) : leads.length === 0 && (view === 'list' || anyFilter) ? (
        <EmptyState filtered={!!anyFilter} onAdd={() => setForm({ open: true, stage: 'target' })} />
      ) : view === 'board' ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {STAGES.filter((s) => showClosed || !isClosed(s.value)).map((s) => {
            const col = byStage(s.value);
            const totals = totalsLine(sumValues(col));
            const closed = isClosed(s.value);
            return (
              <div
                key={s.value}
                {...dropHandlers(s.value)}
                className={`flex shrink-0 flex-col rounded-xl bg-gray-100/70 p-2.5 transition ${
                  showClosed ? 'w-64' : 'min-w-[220px] flex-1'
                } ${overStage === s.value ? 'ring-2 ring-brand-300' : ''}`}
              >
                <div className="mb-2 px-1" title={s.hint}>
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} />
                    <span className="text-sm font-semibold text-brand-700">{s.label}</span>
                    <span className="text-xs text-gray-400">{col.length}</span>
                  </div>
                  {totals && <p className="mt-0.5 pl-[18px] text-xs text-gray-500">{totals}</p>}
                </div>
                <div className="min-h-[3rem] space-y-2">
                  {col.map((l) => (
                    <LeadCard
                      key={l.id}
                      lead={l}
                      dragging={dragId === l.id}
                      onDragStart={(lead) => setDragId(lead.id)}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverStage(null);
                      }}
                    />
                  ))}
                  {col.length === 0 && <p className="px-1 py-3 text-center text-xs text-gray-400">Nothing here</p>}
                </div>
                {!closed && (
                  <button
                    onClick={() => setForm({ open: true, stage: s.value })}
                    className="mt-2 flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-gray-500 hover:bg-white hover:text-brand-600"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add lead
                  </button>
                )}
              </div>
            );
          })}

          {/* Won/Lost hidden: one slim column of drop zones instead */}
          {!showClosed && (
            <div className="flex w-36 shrink-0 flex-col gap-2">
              {STAGES.filter((s) => isClosed(s.value)).map((s) => (
                <div
                  key={s.value}
                  {...dropHandlers(s.value)}
                  className={`flex flex-1 flex-col items-center justify-center rounded-xl border-2 border-dashed p-3 text-center transition ${
                    overStage === s.value
                      ? s.value === 'won'
                        ? 'border-emerald-400 bg-emerald-50'
                        : 'border-red-300 bg-red-50'
                      : 'border-gray-200'
                  }`}
                >
                  {s.value === 'won' ? (
                    <Trophy className="mb-1 h-5 w-5 text-emerald-500" />
                  ) : (
                    <X className="mb-1 h-5 w-5 text-red-400" />
                  )}
                  <span className="text-sm font-semibold text-brand-700">{s.label}</span>
                  <span className="mt-0.5 text-[11px] text-gray-400">Drop a lead here</span>
                </div>
              ))}
              <button
                onClick={() => setParam('closed', '1')}
                className="rounded-lg px-2 py-1.5 text-xs text-gray-500 hover:bg-white hover:text-brand-600"
              >
                Show won/lost
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {STAGES.map((s) => {
            const group = byStage(s.value);
            if (group.length === 0) return null;
            const isCollapsed = collapsed[s.value];
            const totals = totalsLine(sumValues(group));
            return (
              <div key={s.value} className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                <button
                  onClick={() => setCollapsed((c) => ({ ...c, [s.value]: !c[s.value] }))}
                  className="flex w-full items-center gap-2 border-b border-gray-100 px-4 py-2.5 text-left"
                >
                  {isCollapsed ? <ChevronRight className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}
                  <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} />
                  <span className="text-sm font-semibold text-brand-700">{s.label}</span>
                  <span className="text-xs text-gray-400">{group.length}</span>
                  {totals && <span className="ml-auto text-xs text-gray-500">{totals}</span>}
                </button>
                {!isCollapsed && (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-sm">
                      <thead>
                        <tr className="border-b border-gray-100 text-left text-xs text-gray-400">
                          <th className="px-4 py-2 font-medium">Business</th>
                          <th className="px-4 py-2 font-medium">Value</th>
                          <th className="px-4 py-2 font-medium">Next action</th>
                          <th className="px-4 py-2 font-medium">Owner</th>
                          <th className="px-4 py-2 font-medium">Stage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {group.map((l) => (
                          <LeadRow key={l.id} lead={l} onStageChange={changeStage} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <LeadFormModal
        open={form.open}
        defaultStage={form.stage}
        onClose={() => setForm((f) => ({ ...f, open: false }))}
        onSaved={() => {
          setForm((f) => ({ ...f, open: false }));
          reload();
        }}
      />
      <LostReasonModal open={!!lostFor} lead={lostFor} onCancel={() => setLostFor(null)} onConfirm={confirmLost} />
      <ConvertLeadModal
        open={!!convertFor}
        lead={convertFor}
        onClose={() => {
          setConvertFor(null);
          reload();
        }}
        onConverted={() => setConvertFor(null)}
      />
    </div>
  );
}

function LeadRow({ lead, onStageChange }) {
  const s = stageOf(lead.stage);
  const editable = lead.canEdit && !lead.convertedClientId;
  return (
    <tr className="hover:bg-gray-50">
      <td className="px-4 py-2.5">
        <Link to={`/staff/pipeline/${lead.id}`} className="font-medium text-brand-700 hover:underline">
          {lead.businessName}
        </Link>
        {lead.contactName && <span className="block text-xs text-gray-500">{lead.contactName}</span>}
      </td>
      <td className="px-4 py-2.5 text-xs text-gray-700">{valueLine(lead) || <span className="text-gray-300">–</span>}</td>
      <td className="max-w-[240px] px-4 py-2.5">
        {isClosed(lead.stage) ? (
          lead.stage === 'lost' ? (
            <span className="text-xs text-red-600">{lostReasonLabel(lead.lostReason)}</span>
          ) : lead.convertedClient ? (
            <Link to={`/staff/clients/${lead.convertedClient.id}`} className="flex items-center gap-1 text-xs text-emerald-700 hover:underline">
              <Trophy className="h-3.5 w-3.5" /> {lead.convertedClient.name}
            </Link>
          ) : (
            <span className="text-xs text-gray-400">Not converted yet</span>
          )
        ) : lead.nextActionDate || lead.nextAction ? (
          <>
            <DueDate date={lead.nextActionDate} />
            {lead.nextAction && <span className="block truncate text-xs text-gray-500">{lead.nextAction}</span>}
          </>
        ) : (
          <span className="text-xs text-amber-600">No next step</span>
        )}
      </td>
      <td className="px-4 py-2.5">
        {lead.owner ? (
          <span className="flex items-center gap-1.5 text-xs text-gray-700">
            <Avatar user={lead.owner} size="h-6 w-6 text-[11px]" ring={false} /> {lead.owner.name}
          </span>
        ) : (
          <span className="text-xs text-gray-400">Nobody</span>
        )}
      </td>
      <td className="px-4 py-2.5">
        {editable ? (
          <select
            value={lead.stage}
            onChange={(e) => onStageChange(lead, e.target.value)}
            className={`rounded-full border-0 px-2 py-1 text-xs font-medium ${s.pill} focus:outline-none focus:ring-2 focus:ring-brand-300`}
          >
            {STAGES.map((st) => (
              <option key={st.value} value={st.value}>
                {st.label}
              </option>
            ))}
          </select>
        ) : (
          <span className={`rounded-full px-2 py-1 text-xs font-medium ${s.pill}`}>{s.label}</span>
        )}
      </td>
    </tr>
  );
}

function EmptyState({ filtered, onAdd }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white py-16 text-center">
      <Target className="mx-auto mb-3 h-8 w-8 text-gray-300" />
      <p className="text-gray-500">{filtered ? 'No leads match those filters' : 'No leads yet'}</p>
      {!filtered && (
        <p className="mx-auto mt-1 max-w-sm text-xs text-gray-400">
          Start with a handful of businesses you'd love to work with, and give each one a next step.
        </p>
      )}
      <button
        onClick={onAdd}
        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
      >
        <Plus className="h-4 w-4" /> New lead
      </button>
    </div>
  );
}

function Chip({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
        active
          ? 'border-brand-600 bg-brand-100 text-brand-600'
          : 'border-gray-300 bg-white text-gray-600 hover:border-gray-400'
      }`}
    >
      {children}
    </button>
  );
}
