import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  CREATE_SUPPORT_TICKET,
  GET_CONVERSATION,
  GET_CONVERSATIONS,
  GET_MY_TICKETS,
  GET_NOTIFICATION_PREFS,
  GET_TICKET,
  REPLY_SUPPORT_TICKET,
  SEND_MESSAGE,
  UPDATE_NOTIFICATION_PREFS,
} from '../../graphql/engagement';

export function MessagingPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [body, setBody] = useState('');

  const { data: convs } = useQuery({
    queryKey: ['my-conversations'],
    queryFn: () =>
      graphqlRequest<{
        myConversations: Array<{
          id: string;
          contextType: string;
          status: string;
          lastMessage?: string | null;
        }>;
      }>(GET_CONVERSATIONS),
  });

  const { data: detail } = useQuery({
    queryKey: ['conversation', selectedId],
    queryFn: () =>
      graphqlRequest<{
        conversation: {
          id: string;
          messages: Array<{ id: string; senderName: string; body: string; createdAt: string }>;
        };
      }>(GET_CONVERSATION, { id: selectedId }),
    enabled: Boolean(selectedId),
  });

  const sendMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(SEND_MESSAGE, { input: { conversationId: selectedId, body } }),
    onSuccess: () => {
      setBody('');
      void queryClient.invalidateQueries({ queryKey: ['conversation', selectedId] });
      void queryClient.invalidateQueries({ queryKey: ['my-conversations'] });
    },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold text-primary">Messages</h1>
      <div className="mt-6 grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl border bg-white divide-y">
          {convs?.myConversations.length === 0 ? (
            <p className="p-6 text-sm text-charcoal/60">No conversations yet.</p>
          ) : (
            convs?.myConversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`w-full text-left p-4 text-sm hover:bg-surface ${
                  selectedId === c.id ? 'bg-secondary' : ''
                }`}
              >
                <div className="font-semibold text-primary">{c.contextType}</div>
                <div className="truncate text-xs text-charcoal/70">{c.lastMessage}</div>
              </button>
            ))
          )}
        </div>

        <div className="md:col-span-2 rounded-2xl border bg-white p-5 flex flex-col min-h-[360px]">
          {!selectedId ? (
            <p className="m-auto text-sm text-charcoal/60">Select a conversation to view messages.</p>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto">
                {detail?.conversation.messages.map((m) => (
                  <div key={m.id} className="rounded-xl bg-surface p-3 text-sm">
                    <div className="text-xs font-bold text-primary">{m.senderName}</div>
                    <div>{m.body}</div>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (body.trim()) sendMutation.mutate();
                }}
                className="mt-4 flex gap-2"
              >
                <input
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 rounded-xl border px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
                >
                  Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function SupportPage() {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState('ORDERS');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [reply, setReply] = useState('');

  const { data: tickets } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: () =>
      graphqlRequest<{
        mySupportTickets: Array<{
          id: string;
          ticketNumber: string;
          category: string;
          status: string;
          subject: string;
        }>;
      }>(GET_MY_TICKETS),
  });

  const { data: ticketDetail } = useQuery({
    queryKey: ['ticket-detail', selectedTicketId],
    queryFn: () =>
      graphqlRequest<{
        supportTicket: {
          id: string;
          ticketNumber: string;
          subject: string;
          status: string;
          messages: Array<{ id: string; body: string; createdAt: string }>;
        };
      }>(GET_TICKET, { id: selectedTicketId }),
    enabled: Boolean(selectedTicketId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(CREATE_SUPPORT_TICKET, { input: { category, subject, description } }),
    onSuccess: () => {
      setSubject('');
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
  });

  const replyMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(REPLY_SUPPORT_TICKET, { ticketId: selectedTicketId, body: reply }),
    onSuccess: () => {
      setReply('');
      void queryClient.invalidateQueries({ queryKey: ['ticket-detail', selectedTicketId] });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8">
      <h1 className="text-2xl font-bold text-primary">Customer Support</h1>

      <div className="grid gap-8 lg:grid-cols-3">
        <form onSubmit={handleSubmit} className="rounded-2xl border bg-white p-6 space-y-4 h-fit">
          <h2 className="font-bold text-primary">New Support Ticket</h2>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-xl border bg-surface px-3 py-2 text-sm"
          >
            {['ORDERS', 'PAYMENTS', 'RETURNS', 'PRODUCTS', 'SELLER_DISPUTES', 'PET_WELFARE', 'ACCOUNT_ISSUES', 'OTHER'].map(
              (c) => (
                <option key={c} value={c}>
                  {c.replace(/_/g, ' ')}
                </option>
              ),
            )}
          </select>
          <input
            required
            placeholder="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full rounded-xl border bg-surface px-3 py-2 text-sm"
          />
          <textarea
            required
            rows={3}
            placeholder="Describe your issue..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border bg-surface px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white"
          >
            Submit Ticket
          </button>
        </form>

        <div className="lg:col-span-2 space-y-4">
          {tickets?.mySupportTickets.map((t) => (
            <div key={t.id} className="rounded-2xl border bg-white p-4 space-y-2">
              <div className="flex justify-between">
                <button
                  type="button"
                  onClick={() => setSelectedTicketId(t.id)}
                  className="font-bold text-primary hover:underline"
                >
                  #{t.ticketNumber} — {t.subject}
                </button>
                <span className="text-xs font-semibold text-accent">{t.status}</span>
              </div>
            </div>
          ))}

          {ticketDetail && (
            <div className="rounded-2xl border border-primary bg-white p-5 space-y-3">
              <h3 className="font-bold text-primary">
                #{ticketDetail.supportTicket.ticketNumber} — {ticketDetail.supportTicket.subject}
              </h3>
              <div className="space-y-2">
                {ticketDetail.supportTicket.messages.map((m) => (
                  <div key={m.id} className="rounded-xl bg-surface p-3 text-sm">
                    {m.body}
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Reply to support..."
                  className="flex-1 rounded-xl border px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => replyMutation.mutate()}
                  className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
                >
                  Reply
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function NotificationSettingsPage() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['notification-prefs'],
    queryFn: () =>
      graphqlRequest<{
        myNotificationPreferences: {
          orderUpdates: boolean;
          promotional: boolean;
          emailEnabled: boolean;
          inAppEnabled: boolean;
          securityAlerts: boolean;
        };
      }>(GET_NOTIFICATION_PREFS),
  });

  const updateMutation = useMutation({
    mutationFn: (patch: Record<string, boolean>) =>
      graphqlRequest(UPDATE_NOTIFICATION_PREFS, { input: patch }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notification-prefs'] }),
  });

  const prefs = data?.myNotificationPreferences;

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="rounded-2xl border bg-white p-6 space-y-4">
        <h1 className="text-2xl font-bold text-primary">Notification Preferences</h1>
        {prefs && (
          <div className="space-y-3 text-sm">
            {[
              { key: 'orderUpdates', label: 'Order & Delivery Updates', val: prefs.orderUpdates },
              { key: 'promotional', label: 'Promotional Offers & New Arrivals', val: prefs.promotional },
              { key: 'emailEnabled', label: 'Email Notifications', val: prefs.emailEnabled },
              { key: 'inAppEnabled', label: 'In-App Notifications', val: prefs.inAppEnabled },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between py-2 border-b">
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={item.val}
                  onChange={(e) => updateMutation.mutate({ [item.key]: e.target.checked })}
                />
              </label>
            ))}
            <div className="flex items-center justify-between py-2 text-charcoal/60">
              <span>Account Security Alerts (Mandatory)</span>
              <input type="checkbox" checked={prefs.securityAlerts} disabled />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
