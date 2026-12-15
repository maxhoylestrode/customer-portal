import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ticketsApi } from '../../api/tickets';
import { useToast } from '../Toast';
import { Composer, FeedList, FeedEntry } from './FeedPanel';
import { Lock } from 'lucide-react';

// Admin-only running notes on a ticket. Separate tab from the client chat so
// a private note can never be posted to the client by mistake. The server
// enforces admin-only access on every endpoint used here.
export const internalNotesKey = (ticketId: number) => ['ticket-internal-notes', ticketId];

export default function InternalNotesPanel({ ticketId, currentUserId }: { ticketId: number; currentUserId?: number }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const queryKey = internalNotesKey(ticketId);

  const { data } = useQuery({ queryKey, queryFn: () => ticketsApi.getInternalNotes(ticketId) });

  const errorMessage = (err: unknown, fallback: string) =>
    (err as { response?: { data?: { error?: string } } })?.response?.data?.error || fallback;

  const addMutation = useMutation({
    mutationFn: (note: string) => ticketsApi.addInternalNote(ticketId, note),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: (err) => toast(errorMessage(err, 'Failed to add note'), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (noteId: number) => ticketsApi.deleteInternalNote(ticketId, noteId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: (err) => toast(errorMessage(err, 'Failed to delete note'), 'error'),
  });

  // API returns newest first; the feed reads oldest to newest like the chat
  const entries: FeedEntry[] = [...(data?.data.notes ?? [])].reverse().map((n) => ({
    id: `n-${n.id}`,
    kind: 'comment',
    at: n.created_at,
    author: n.author_name,
    mine: n.user_id === currentUserId,
    tone: 'internal',
    content: n.note,
    onDelete: () => {
      if (confirm('Delete this note?')) deleteMutation.mutate(n.id);
    },
  }));

  return (
    <>
      <div className="flex shrink-0 items-center gap-1.5 border-b border-amber-100 bg-amber-50 px-5 py-2 text-xs text-amber-800">
        <Lock className="h-3.5 w-3.5 shrink-0" />
        Internal only. The client can't see these notes.
      </div>
      <FeedList entries={entries} emptyText="No internal notes yet." />
      <Composer
        tone="internal"
        placeholder="Add an internal note: progress, blockers, things to remember…"
        sending={addMutation.isPending}
        submitLabel="Add note"
        hint="Enter to add"
        onSend={(text) => addMutation.mutateAsync(text)}
      />
    </>
  );
}
