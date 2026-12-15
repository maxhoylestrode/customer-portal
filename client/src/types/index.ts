export type Role = 'client' | 'admin' | 'staff' | 'sales';

export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string;
  company_name?: string;
  website_url?: string;
  client_notes?: string;
  role: Role;
  is_active: boolean;
  has_pending_invite?: boolean;
  has_pending_reset?: boolean;
  created_at: string;
}

export interface Ticket {
  id: number;
  user_id: number;
  title: string;
  description: string;
  status: 'pending' | 'in_progress' | 'complete' | 'out_of_scope';
  scope_flag: 'in_scope' | 'out_of_scope' | 'unknown';
  priority: 'low' | 'normal' | 'high';
  admin_notes?: string;
  internal_notes?: string | null; // admin-only; never sent to clients
  client_name?: string;
  client_email?: string;
  company_name?: string;
  website_url?: string;
  attachment_count?: number;
  created_at: string;
  updated_at: string;
}

export interface Attachment {
  id: number;
  ticket_id: number;
  filename: string;
  filepath: string;
  uploaded_at: string;
}

export interface TicketMessage {
  id: number;
  ticket_id: number;
  user_id: number;
  message: string;
  created_at: string;
  author_name: string;
  author_role: Role;
}
