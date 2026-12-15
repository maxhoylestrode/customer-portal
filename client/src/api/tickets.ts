import api from './axios';
import { Ticket, Attachment, TicketMessage, TicketInternalNote, TicketFeedItem } from '../types';

export const ticketsApi = {
  getAll: (params?: { status?: string; scope_flag?: string; client_id?: number }) =>
    api.get<{ tickets: Ticket[] }>('/tickets', { params }),

  getById: (id: number) =>
    api.get<{ ticket: Ticket; attachments: Attachment[] }>(`/tickets/${id}`),

  create: (formData: FormData) =>
    api.post<{ ticket: Ticket }>('/tickets', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  update: (id: number, data: Partial<Ticket>) =>
    api.patch<{ ticket: Ticket }>(`/tickets/${id}`, data),

  delete: (id: number) => api.delete(`/tickets/${id}`),

  uploadAttachment: (ticketId: number, formData: FormData) =>
    api.post<{ attachments: Attachment[] }>(`/tickets/${ticketId}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  deleteAttachment: (ticketId: number, attachmentId: number) =>
    api.delete(`/tickets/${ticketId}/attachments/${attachmentId}`),

  getMessages: (ticketId: number) =>
    api.get<{ messages: TicketMessage[] }>(`/tickets/${ticketId}/messages`),

  // Chat messages and the change log, interleaved oldest to newest
  getFeed: (ticketId: number) =>
    api.get<{ items: TicketFeedItem[] }>(`/tickets/${ticketId}/feed`),

  sendMessage: (ticketId: number, message: string) =>
    api.post<{ message: TicketMessage }>(`/tickets/${ticketId}/messages`, { message }),

  // Admin-only; the server rejects these for clients
  getInternalNotes: (ticketId: number) =>
    api.get<{ notes: TicketInternalNote[] }>(`/tickets/${ticketId}/internal-notes`),

  addInternalNote: (ticketId: number, note: string) =>
    api.post<{ note: TicketInternalNote }>(`/tickets/${ticketId}/internal-notes`, { note }),

  deleteInternalNote: (ticketId: number, noteId: number) =>
    api.delete(`/tickets/${ticketId}/internal-notes/${noteId}`),
};
