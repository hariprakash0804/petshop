import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  ADMIN_BANNERS,
  ADMIN_SUPPORT_TICKETS,
  CREATE_BANNER,
  REPLY_SUPPORT_TICKET,
} from '../../graphql/engagement';

export function AdminPromotionsPage() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [imageUrl, setImageUrl] = useState('/images/banners/hero.jpg');
  const [linkUrl, setLinkUrl] = useState('/products');

  const { data } = useQuery({
    queryKey: ['admin-banners'],
    queryFn: () =>
      graphqlRequest<{
        adminPromotionalBanners: Array<{
          id: string;
          title: string;
          placement: string;
          isActive: boolean;
        }>;
      }>(ADMIN_BANNERS),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(CREATE_BANNER, {
        input: { title, imageUrl, linkUrl, placement: 'HOME_HERO', isActive: true },
      }),
    onSuccess: () => {
      setTitle('');
      void queryClient.invalidateQueries({ queryKey: ['admin-banners'] });
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-primary">Promotional Banners</h1>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-3">
          {data?.adminPromotionalBanners.map((b) => (
            <div key={b.id} className="rounded-2xl border bg-white p-4 flex justify-between text-sm">
              <span className="font-semibold">{b.title}</span>
              <span className="text-xs text-primary">{b.isActive ? 'Active' : 'Inactive'}</span>
            </div>
          ))}
        </div>
        <div className="rounded-2xl border bg-white p-5 space-y-3 h-fit">
          <h2 className="font-bold text-primary">New Banner</h2>
          <input
            placeholder="Banner Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border px-3 py-2 text-sm"
          />
          <input
            placeholder="Desktop Image URL"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            className="w-full rounded-xl border px-3 py-2 text-sm"
          />
          <input
            placeholder="Destination URL (e.g. /products)"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            className="w-full rounded-xl border px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => createMutation.mutate()}
            className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white"
          >
            Create Banner
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminSupportPage() {
  const queryClient = useQueryClient();
  const [reply, setReply] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['admin-support-tickets'],
    queryFn: () =>
      graphqlRequest<{
        adminSupportTickets: Array<{
          id: string;
          ticketNumber: string;
          category: string;
          priority: string;
          status: string;
          subject: string;
        }>;
      }>(ADMIN_SUPPORT_TICKETS),
  });

  const replyMutation = useMutation({
    mutationFn: (isInternalNote: boolean) =>
      graphqlRequest(REPLY_SUPPORT_TICKET, {
        ticketId: selectedTicketId,
        body: reply,
        isInternalNote,
      }),
    onSuccess: () => {
      setReply('');
      void queryClient.invalidateQueries({ queryKey: ['admin-support-tickets'] });
    },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-primary">Support Ticket Queue</h1>
      <div className="space-y-3">
        {data?.adminSupportTickets.map((t) => (
          <div key={t.id} className="rounded-2xl border bg-white p-4 flex justify-between text-sm">
            <div>
              <div className="font-bold text-primary">
                #{t.ticketNumber} — {t.subject}
              </div>
              <div className="text-xs text-charcoal/60">
                {t.category} • Priority: {t.priority} • Status: {t.status}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedTicketId(t.id)}
              className="rounded-xl border px-3 py-1.5 text-xs font-semibold"
            >
              Respond
            </button>
          </div>
        ))}
      </div>

      {selectedTicketId && (
        <div className="rounded-2xl border border-primary bg-white p-5 space-y-3">
          <textarea
            rows={3}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder="Write customer reply or internal note..."
            className="w-full rounded-xl border px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => replyMutation.mutate(false)}
              className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white"
            >
              Send Customer Reply
            </button>
            <button
              type="button"
              onClick={() => replyMutation.mutate(true)}
              className="rounded-xl border border-accent px-4 py-2 text-xs font-semibold text-accent"
            >
              Add Internal Note
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
