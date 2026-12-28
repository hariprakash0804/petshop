import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star, ShieldCheck, Flag } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  CREATE_REVIEW,
  GET_PRODUCT_REVIEWS,
  REPORT_REVIEW,
} from '../../graphql/engagement';
import { useAuthStore } from '../../stores/authStore';

interface ReviewsResponse {
  productReviews: {
    summary: {
      averageRating: number;
      totalCount: number;
      verifiedCount: number;
    };
    items: Array<{
      id: string;
      rating: number;
      title?: string | null;
      comment: string;
      isVerifiedPurchase: boolean;
      authorName: string;
      createdAt: string;
    }>;
  };
}

export function CustomerReviewsSection({ productId }: { productId: string }) {
  const queryClient = useQueryClient();
  const isAuthenticated = Boolean(useAuthStore((s) => s.accessToken));
  const [ratingFilter, setRatingFilter] = useState<number | undefined>();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['product-reviews', productId, ratingFilter],
    queryFn: () =>
      graphqlRequest<ReviewsResponse>(GET_PRODUCT_REVIEWS, {
        productId,
        rating: ratingFilter,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(CREATE_REVIEW, {
        input: { productId, rating, title: title.trim() || null, comment },
      }),
    onSuccess: () => {
      setTitle('');
      setComment('');
      setFeedback('Review submitted!');
      void queryClient.invalidateQueries({ queryKey: ['product-reviews', productId] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const reportMutation = useMutation({
    mutationFn: (reviewId: string) =>
      graphqlRequest(REPORT_REVIEW, { reviewId, reason: 'Inappropriate content' }),
    onSuccess: () => setFeedback('Review reported for moderation.'),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  const summary = data?.productReviews.summary;

  return (
    <section className="mt-14 border-t border-secondary-dark pt-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-primary">Customer Reviews</h2>
          {summary && (
            <p className="text-sm text-charcoal/70">
              {summary.averageRating.toFixed(1)} / 5 ({summary.totalCount} reviews,{' '}
              {summary.verifiedCount} verified purchases)
            </p>
          )}
        </div>

        <select
          value={ratingFilter ?? ''}
          onChange={(e) => setRatingFilter(e.target.value ? Number(e.target.value) : undefined)}
          className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-sm"
        >
          <option value="">All Ratings</option>
          {[5, 4, 3, 2, 1].map((r) => (
            <option key={r} value={r}>
              {r} Stars
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <div className="rounded-xl bg-secondary px-4 py-2 text-sm font-medium text-primary">
          {feedback}
        </div>
      )}

      {isAuthenticated && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-secondary-dark bg-white p-5 space-y-3"
        >
          <h3 className="font-bold text-primary">Write a Review</h3>
          <div className="flex gap-3">
            <select
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            >
              {[5, 4, 3, 2, 1].map((r) => (
                <option key={r} value={r}>
                  {r} ★
                </option>
              ))}
            </select>
            <input
              placeholder="Headline (optional)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="flex-1 rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
          </div>
          <textarea
            rows={3}
            required
            placeholder="Share your experience with this product..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white"
          >
            Submit Review
          </button>
        </form>
      )}

      <div className="space-y-4">
        {data?.productReviews.items.map((rev) => (
          <div key={rev.id} className="rounded-2xl border border-secondary-dark bg-white p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-sm font-bold text-accent">
                  <Star className="h-4 w-4 fill-current" />
                  {rev.rating}
                </span>
                <span className="font-semibold text-charcoal">{rev.authorName}</span>
                {rev.isVerifiedPurchase && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                    <ShieldCheck className="h-3 w-3" />
                    Verified Purchase
                  </span>
                )}
              </div>
              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => reportMutation.mutate(rev.id)}
                  className="text-xs text-charcoal/50 hover:text-red-600 inline-flex items-center gap-1"
                >
                  <Flag className="h-3 w-3" />
                  Report
                </button>
              )}
            </div>
            {rev.title && <h4 className="mt-2 font-semibold text-charcoal">{rev.title}</h4>}
            <p className="mt-1 text-sm text-charcoal/80">{rev.comment}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
