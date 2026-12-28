import { useEffect, useState } from 'react';
import { Bell, CheckCheck, Settings } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  GET_MY_NOTIFICATIONS,
  MARK_ALL_READ,
  MARK_NOTIFICATION_READ,
} from '../../graphql/engagement';
import { useAuthStore } from '../../stores/authStore';

interface NotificationsResponse {
  myNotifications: {
    unreadCount: number;
    items: Array<{
      id: string;
      type: string;
      title: string;
      message: string;
      linkUrl?: string | null;
      readAt?: string | null;
      createdAt: string;
    }>;
  };
}

export function NotificationBell() {
  const queryClient = useQueryClient();
  const token = useAuthStore((s) => s.accessToken);
  const [open, setOpen] = useState(false);

  const { data } = useQuery({
    queryKey: ['my-notifications'],
    queryFn: () => graphqlRequest<NotificationsResponse>(GET_MY_NOTIFICATIONS),
    enabled: Boolean(token),
    refetchInterval: 60_000, // Graceful polling fallback
  });

  // Real-time SSE connection with automatic cleanup
  useEffect(() => {
    if (!token || typeof EventSource === 'undefined') return;

    const apiBase = import.meta.env.VITE_API_URL ?? '';
    const es = new EventSource(
      `${apiBase}/api/notifications/stream?token=${encodeURIComponent(token)}`,
    );

    es.addEventListener('notification', () => {
      void queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
    });

    return () => {
      es.close();
    };
  }, [token, queryClient]);

  const markReadMutation = useMutation({
    mutationFn: (id: string) => graphqlRequest(MARK_NOTIFICATION_READ, { id }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['my-notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => graphqlRequest(MARK_ALL_READ),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['my-notifications'] }),
  });

  if (!token) return null;

  const unread = data?.myNotifications.unreadCount ?? 0;
  const items = data?.myNotifications.items ?? [];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        className="relative inline-flex items-center rounded-xl border border-secondary-dark px-2.5 py-1.5 text-charcoal hover:bg-secondary"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="ml-1 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-white">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 rounded-2xl border border-secondary-dark bg-white p-4 shadow-xl z-50">
          <div className="flex items-center justify-between border-b border-secondary-dark pb-2">
            <span className="text-sm font-bold text-primary">Notifications</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => markAllMutation.mutate()}
                title="Mark all read"
                className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Read all
              </button>
              <Link
                to="/notifications/settings"
                onClick={() => setOpen(false)}
                aria-label="Notification settings"
                className="text-charcoal/60 hover:text-primary"
              >
                <Settings className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="mt-2 max-h-72 overflow-y-auto divide-y divide-secondary-dark">
            {items.length === 0 ? (
              <p className="py-6 text-center text-xs text-charcoal/60">No notifications yet.</p>
            ) : (
              items.slice(0, 8).map((n) => (
                <div
                  key={n.id}
                  onClick={() => !n.readAt && markReadMutation.mutate(n.id)}
                  className={`cursor-pointer py-2.5 text-xs ${n.readAt ? 'opacity-65' : 'font-semibold'}`}
                >
                  <div className="text-primary">{n.title}</div>
                  <div className="text-charcoal/80">{n.message}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
