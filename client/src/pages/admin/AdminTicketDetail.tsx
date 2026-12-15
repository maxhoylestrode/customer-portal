import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ticketsApi } from '../../api/tickets';
import { useAuth } from '../../hooks/useAuth';
import { PageHeader } from '../../components/Layout';
import { PageSpinner } from '../../components/Spinner';
import Spinner from '../../components/Spinner';
import Modal from '../../components/Modal';
import { useToast } from '../../components/Toast';
import { STATUS_OPTIONS, SCOPE_OPTIONS, PRIORITY_OPTIONS } from '../../components/PillSelect';
import { DetailLayout, Section, PropertyGrid, Property } from '../../components/detail/DetailLayout';
import PillDropdown from '../../components/detail/PillDropdown';
import { PanelShell, FeedList, Composer, FeedEntry } from '../../components/detail/FeedPanel';
import Attachments from '../../components/detail/Attachments';
import InternalNotesPanel, { internalNotesKey } from '../../components/detail/InternalNotesPanel';
import { describeActivity } from '../../components/detail/TicketActivityText';
import { formatDate, formatDateTime } from '../../utils/formatters';
import {
  Trash2, FileText, Send, User, AlertCircle, CheckCircle2, ArrowRightLeft, Eye,
  CircleDot, Flag, Target, Calendar, Clock, Globe, Lock,
} from 'lucide-react';

interface FormState {
  status: string;
  scope_flag: string;
  priority: string;
}

const FEED_POLL_MS = 4000;

export default function AdminTicketDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [tab, setTab] = useState<'comments' | 'internal'>('comments');

  // Local pending state, only committed on the Update Ticket button
  const [form, setForm] = useState<FormState | null>(null);
  const [notesValue, setNotesValue] = useState<string | null>(null);

  const ticketId = Number(id);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-ticket', id],
    queryFn: () => ticketsApi.getById(ticketId),
  });

  const { data: feedData } = useQuery({
    queryKey: ['ticket-feed', ticketId],
    queryFn: () => ticketsApi.getFeed(ticketId),
    refetchInterval: FEED_POLL_MS,
  });

  // Only used for the tab count; the panel itself shares the same query key
  const { data: internalData } = useQuery({
    queryKey: internalNotesKey(ticketId),
    queryFn: () => ticketsApi.getInternalNotes(ticketId),
  });

  // Sync the form with server state when the saved values change. Keyed on the
  // three fields (not the whole response) so refetches triggered by uploads or
  // chat don't wipe changes you haven't saved yet.
  const loaded = data?.data?.ticket;
  useEffect(() => {
    if (loaded) {
      setForm({ status: loaded.status, scope_flag: loaded.scope_flag, priority: loaded.priority });
    }
  }, [loaded?.status, loaded?.scope_flag, loaded?.priority]); // eslint-disable-line react-hooks/exhaustive-deps

  const errorMessage = (err: unknown, fallback: string) =>
    (err as { response?: { data?: { error?: string } } })?.response?.data?.error || fallback;

  const refreshFeed = () => queryClient.invalidateQueries({ queryKey: ['ticket-feed', ticketId] });

  const updateMutation = useMutation({
    mutationFn: (updates: Record<string, unknown>) => ticketsApi.update(ticketId, updates as never),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-ticket', id] });
      queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
      refreshFeed(); // the change log entries show up straight away
      toast('Ticket updated', 'success');
      setNotesValue(null);
    },
    onError: () => toast('Failed to update ticket', 'error'),
  });

  const sendMutation = useMutation({
    mutationFn: (message: string) => ticketsApi.sendMessage(ticketId, message),
    onSuccess: refreshFeed,
    onError: (err) => toast(errorMessage(err, 'Failed to send message'), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => ticketsApi.delete(ticketId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-tickets'] });
      toast('Ticket deleted', 'success');
      navigate('/admin/tickets');
    },
    onError: () => toast('Failed to delete ticket', 'error'),
  });

  const uploadMutation = useMutation({
    mutationFn: (files: File[]) => {
      const fd = new FormData();
      files.forEach((f) => fd.append('attachments', f));
      return ticketsApi.uploadAttachment(ticketId, fd);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-ticket', id] });
      refreshFeed();
      toast('File uploaded', 'success');
    },
    onError: (err) => toast(errorMessage(err, 'Failed to upload file'), 'error'),
  });

  const deleteAttachmentMutation = useMutation({
    mutationFn: (attachmentId: number) => ticketsApi.deleteAttachment(ticketId, attachmentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-ticket', id] });
      refreshFeed();
      toast('Attachment removed', 'success');
    },
    onError: () => toast('Failed to remove attachment', 'error'),
  });

  if (isLoading || !form) return <PageSpinner />;
  if (!data) return <div className="text-center py-16"><p className="text-gray-500">Ticket not found</p></div>;

  const { ticket, attachments } = data.data;
  const notes = notesValue !== null ? notesValue : (ticket.admin_notes || '');

  // Compute pending changes
  const changes: Record<string, string> = {};
  if (form.status !== ticket.status) changes.status = form.status;
  if (form.scope_flag !== ticket.scope_flag) changes.scope_flag = form.scope_flag;
  if (form.priority !== ticket.priority) changes.priority = form.priority;
  if (notes !== (ticket.admin_notes || '')) changes.admin_notes = notes;
  const changeCount = Object.keys(changes).length;
  const hasChanges = changeCount > 0;
  const willSendEmail = 'status' in changes;

  function handleUpdate() {
    if (!hasChanges) return;
    updateMutation.mutate(changes);
  }

  function discard() {
    setForm({ status: ticket.status, scope_flag: ticket.scope_flag, priority: ticket.priority });
    setNotesValue(null);
  }

  function setField(field: keyof FormState, value: string) {
    setForm((prev) => (prev ? { ...prev, [field]: value } : prev));
  }

  // Chat messages and the change log, as one feed
  const entries: FeedEntry[] = (feedData?.data.items ?? []).map((item) =>
    item.kind === 'message'
      ? {
          id: item.id,
          kind: 'comment',
          at: item.created_at,
          author: item.author_name,
          mine: item.user_id === user?.id,
          badge: item.author_role === 'client' ? 'Client' : undefined,
          content: item.message,
        }
      : {
          id: item.id,
          kind: 'event',
          at: item.created_at,
          author: item.author_name,
          mine: item.user_id === user?.id,
          content: describeActivity(item.action, item.detail),
        }
  );

  const internalCount = internalData?.data.notes.length ?? 0;

  return (
    <div>
      <PageHeader
        title={`#${ticket.id}: ${ticket.title}`}
        breadcrumb={[
          { label: 'Tickets', to: '/admin/tickets' },
          { label: `#${ticket.id}`, to: `/admin/tickets/${ticket.id}` },
        ]}
        action={
          <div className="flex items-center gap-2">
            <button
              onClick={handleUpdate}
              disabled={!hasChanges || updateMutation.isPending}
              className="btn-primary text-sm py-1.5 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {updateMutation.isPending ? (
                <Spinner className="w-4 h-4" />
              ) : willSendEmail ? (
                <Send className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Update Ticket
              {hasChanges && (
                <span className="bg-white/20 text-white text-xs rounded-full px-1.5 py-0.5 leading-none">{changeCount}</span>
              )}
            </button>
            <button
              onClick={() => setDeleteOpen(true)}
              className="btn-danger flex items-center gap-2 text-sm py-1.5"
              aria-label="Delete ticket"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          </div>
        }
      />

      <DetailLayout
        main={
          <>
            {/* Properties: click a pill to change it, then Update Ticket */}
            <div className="rounded-xl border border-gray-200 bg-white p-5">
              <PropertyGrid>
                <Property icon={<CircleDot className="h-4 w-4" />} label="Status">
                  <PillDropdown label="Status" options={STATUS_OPTIONS} value={form.status} original={ticket.status} onChange={(v) => setField('status', v)} />
                </Property>
                <Property icon={<User className="h-4 w-4" />} label="Client">
                  <Link to={`/admin/users/${ticket.user_id}`} className="font-medium text-brand-600 hover:underline">
                    {ticket.company_name || ticket.client_name}
                  </Link>
                </Property>
                <Property icon={<Flag className="h-4 w-4" />} label="Priority">
                  <PillDropdown label="Priority" options={PRIORITY_OPTIONS} value={form.priority} original={ticket.priority} onChange={(v) => setField('priority', v)} />
                </Property>
                <Property icon={<Calendar className="h-4 w-4" />} label="Submitted">
                  <span className="num">{formatDate(ticket.created_at)}</span>
                </Property>
                <Property icon={<Target className="h-4 w-4" />} label="Scope">
                  <PillDropdown label="Scope" options={SCOPE_OPTIONS} value={form.scope_flag} original={ticket.scope_flag} onChange={(v) => setField('scope_flag', v)} />
                </Property>
                <Property icon={<Clock className="h-4 w-4" />} label="Updated">
                  <span className="num">{formatDateTime(ticket.updated_at)}</span>
                </Property>
                {ticket.client_email && (
                  <Property icon={<Send className="h-4 w-4" />} label="Email">
                    <span className="block truncate text-gray-600" title={ticket.client_email}>{ticket.client_email}</span>
                  </Property>
                )}
                {ticket.website_url && (
                  <Property icon={<Globe className="h-4 w-4" />} label="Website">
                    <a href={ticket.website_url} target="_blank" rel="noopener noreferrer" className="block truncate text-brand-600 hover:underline" title={ticket.website_url}>
                      {ticket.website_url}
                    </a>
                  </Property>
                )}
              </PropertyGrid>

              {hasChanges && (
                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
                  <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" />
                  <span className="flex-1">
                    {changeCount} unsaved {changeCount === 1 ? 'change' : 'changes'}.
                    {willSendEmail && <strong className="ml-1 font-semibold">A status update email will be sent to the client.</strong>}
                  </span>
                  <button type="button" onClick={discard} className="font-medium underline hover:no-underline">
                    Discard
                  </button>
                </div>
              )}
            </div>

            <Section title="Description" icon={<FileText className="h-4 w-4" />}>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-700">{ticket.description}</p>
            </Section>

            <Section
              title="Notes for client"
              icon={<Eye className="h-4 w-4" />}
              action={<span className="text-xs text-gray-400">Visible to the client</span>}
            >
              <textarea
                rows={3}
                className="input resize-none"
                placeholder="Add notes the client will see on their ticket…"
                value={notes}
                onChange={(e) => setNotesValue(e.target.value)}
              />
              {notes !== (ticket.admin_notes || '') && (
                <p className="mt-2 flex items-center gap-1 text-xs text-amber-600">
                  <AlertCircle className="h-3 w-3" />
                  Unsaved. Click <strong className="mx-0.5">Update Ticket</strong> to save
                </p>
              )}
            </Section>

            <Attachments
              items={attachments.map((a) => ({
                id: a.id,
                filename: a.filename,
                href: `/api/tickets/${a.ticket_id}/attachments/${a.id}`,
                meta: formatDate(a.uploaded_at),
              }))}
              onUpload={(files) => uploadMutation.mutate(files)}
              onDelete={(attId) => deleteAttachmentMutation.mutate(attId)}
              uploading={uploadMutation.isPending}
            />
          </>
        }
        panel={
          <PanelShell
            tabs={[
              { key: 'comments', label: 'Comments', active: tab === 'comments', onClick: () => setTab('comments') },
              {
                key: 'internal',
                label: (
                  <span className="flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5" />
                    Internal notes
                    {internalCount > 0 && (
                      <span className="num rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium leading-none text-amber-800">
                        {internalCount}
                      </span>
                    )}
                  </span>
                ),
                active: tab === 'internal',
                onClick: () => setTab('internal'),
              },
            ]}
          >
            {tab === 'comments' ? (
              <>
                <FeedList entries={entries} emptyText="No activity yet." />
                <Composer
                  placeholder="Write a comment to the client…"
                  sending={sendMutation.isPending}
                  hint="Visible to the client · they're emailed"
                  onSend={(text) => sendMutation.mutateAsync(text)}
                />
              </>
            ) : (
              <InternalNotesPanel ticketId={ticketId} currentUserId={user?.id} />
            )}
          </PanelShell>
        }
      />

      {/* Delete modal */}
      <Modal isOpen={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete Ticket" size="sm">
        <p className="text-sm text-gray-600 mb-6">
          Are you sure you want to delete ticket <strong>#{ticket.id}</strong>? This cannot be undone.
        </p>
        <div className="flex gap-3 justify-end">
          <button onClick={() => setDeleteOpen(false)} className="btn-secondary text-sm">
            Cancel
          </button>
          <button
            onClick={() => deleteMutation.mutate()}
            disabled={deleteMutation.isPending}
            className="btn-danger text-sm flex items-center gap-2"
          >
            {deleteMutation.isPending ? <Spinner className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
}
