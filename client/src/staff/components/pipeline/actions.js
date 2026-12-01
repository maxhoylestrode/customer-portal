import api from '../../api';

// Stage moves shared by the board and the detail page.

export async function moveStage(lead, stage) {
  const res = await api.put(`/leads/${lead.id}`, { stage });
  return res.data;
}

// Lost needs a reason; an optional note is saved to the timeline as well.
export async function markLost(lead, lostReason, note) {
  const res = await api.put(`/leads/${lead.id}`, { stage: 'lost', lostReason });
  if (!note) return res.data;
  const withNote = await api.post(`/leads/${lead.id}/activities`, { type: 'note', body: note });
  return withNote.data;
}
