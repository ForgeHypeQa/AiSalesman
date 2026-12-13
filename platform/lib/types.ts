export type ChannelKind = 'messenger' | 'instagram' | 'webchat';
export type ConversationKind = 'message' | 'comment';

export interface Channel {
  id: string;
  shop_id: string;
  kind: ChannelKind;
  external_id: string;
  name: string | null;
  status: 'active' | 'needs_reconnect' | 'disabled';
  status_detail: string | null;
  meta: { page_id?: string; username?: string; greeting?: string } & Record<string, unknown>;
  created_at: string;
}

export interface Contact {
  id: string;
  external_id: string;
  name: string | null;
  username: string | null;
  avatar_url: string | null;
}

export interface Conversation {
  id: string;
  shop_id: string;
  channel_id: string;
  contact_id: string;
  kind: ConversationKind;
  thread_key: string;
  title: string | null;
  post_url: string | null;
  status: 'open' | 'closed';
  assigned_to: string | null;
  unread_count: number;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_customer_message_at: string | null;
  created_at: string;
  contact?: Contact | null;
  channel?: Pick<Channel, 'id' | 'kind' | 'name' | 'status'> | null;
}

export interface Attachment {
  type: string;
  url?: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  direction: 'in' | 'out';
  sender: 'customer' | 'staff' | 'ai' | 'system';
  sent_by: string | null;
  body: string | null;
  attachments: Attachment[];
  external_id: string | null;
  reply_mode: 'public' | 'private' | null;
  status: 'sent' | 'failed';
  error: string | null;
  deleted_at: string | null;
  created_at: string;
}
