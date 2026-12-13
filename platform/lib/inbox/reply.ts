import type { Channel, Conversation } from '@/lib/types';
import { GraphError, replyToComment, sendMessage, sendPrivateReply } from '@/lib/meta/graph';

export type ReplyMode = 'public' | 'private';

const HOUR = 3600_000;

export class ReplyError extends Error {
  constructor(message: string, public needsReconnect = false) {
    super(message);
    this.name = 'ReplyError';
  }
}

export interface ReplyInput {
  conversation: Pick<Conversation, 'kind' | 'thread_key' | 'last_customer_message_at'>;
  channel: Pick<Channel, 'kind' | 'external_id' | 'meta'>;
  token: string | null;
  text: string;
  mode?: ReplyMode;
  /** Platform id of the customer's contact (PSID, Instagram-scoped id). */
  contactExternalId: string;
  /** Id of the customer's most recent comment in this thread (comment threads only). */
  lastCommentId?: string | null;
  now?: number;
}

export interface ReplyOutput {
  externalId: string | null;
  replyMode: ReplyMode | null;
}

/**
 * Sends one reply on the right platform for the thread.
 *   website chat          → nothing to send; the visitor's chat window picks it up
 *   Messenger / Instagram → direct message (within Meta's reply window)
 *   comment thread        → public reply under the comment, or one private message
 */
export async function deliverReply(input: ReplyInput): Promise<ReplyOutput> {
  const { conversation, channel, text } = input;
  if (channel.kind === 'webchat') return { externalId: null, replyMode: null };

  if (!input.token) throw new ReplyError('This channel is not connected. Reconnect it on the Channels page.', true);
  const pageId = channel.kind === 'instagram' ? String(channel.meta?.page_id ?? '') : channel.external_id;
  if (!pageId) throw new ReplyError('This Instagram account is missing its linked Facebook Page. Reconnect it on the Channels page.', true);

  try {
    if (conversation.kind === 'message') {
      const last = conversation.last_customer_message_at ? Date.parse(conversation.last_customer_message_at) : 0;
      const age = (input.now ?? Date.now()) - last;
      if (!last || age > 7 * 24 * HOUR) {
        throw new ReplyError("Meta only allows a reply within 7 days of the customer's last message. Wait for them to write again.");
      }
      const externalId = await sendMessage({
        pageId,
        token: input.token,
        text,
        recipientId: input.contactExternalId,
        platform: channel.kind,
        humanAgent: age > 24 * HOUR,
      });
      return { externalId, replyMode: null };
    }

    if (!input.lastCommentId) throw new ReplyError('There is no comment left to reply to in this thread.');
    if (input.mode === 'private') {
      const externalId = await sendPrivateReply({ pageId, token: input.token, text, commentId: input.lastCommentId });
      return { externalId, replyMode: 'private' };
    }
    const externalId = await replyToComment({ platform: channel.kind, commentId: input.lastCommentId, token: input.token, text });
    return { externalId, replyMode: 'public' };
  } catch (error) {
    if (error instanceof ReplyError) throw error;
    if (error instanceof GraphError) {
      if (error.needsReconnect) {
        throw new ReplyError('Facebook no longer accepts this connection. Reconnect the page on the Channels page.', true);
      }
      throw new ReplyError(`Meta did not accept the reply: ${error.message}`);
    }
    throw new ReplyError('The reply could not be sent. Check the connection and try again.');
  }
}
