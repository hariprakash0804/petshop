import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  ADMIN_MARKETPLACE_DATA,
  APPROVE_PET_LISTING,
  REJECT_PET_LISTING,
  SUSPEND_SELLER,
  VERIFY_SELLER,
} from '../../graphql/marketplace';

interface AdminMarketplaceResponse {
  adminSellers: Array<{
    id: string;
    businessName: string;
    sellerType: string;
    state: string;
    status: string;
    certificateNumber: string;
    certificateAuthority: string;
  }>;
  adminPetListings: Array<{
    id: string;
    petName: string;
    species: string;
    breed: string;
    status: string;
    veterinaryCertificateRef: string;
    seller: { businessName: string };
  }>;
}

export function AdminMarketplacePage() {
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['admin-marketplace'],
    queryFn: () => graphqlRequest<AdminMarketplaceResponse>(ADMIN_MARKETPLACE_DATA),
  });

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin-marketplace'] });

  const verifyMutation = useMutation({
    mutationFn: (sellerId: string) =>
      graphqlRequest(VERIFY_SELLER, {
        sellerId,
        productsApproved: true,
        livePetsApproved: true,
      }),
    onSuccess: refresh,
  });

  const suspendMutation = useMutation({
    mutationFn: (sellerId: string) =>
      graphqlRequest(SUSPEND_SELLER, { sellerId, reason: 'Compliance review suspension' }),
    onSuccess: refresh,
  });

  const approvePetMutation = useMutation({
    mutationFn: (id: string) => graphqlRequest(APPROVE_PET_LISTING, { id }),
    onSuccess: refresh,
  });

  const rejectPetMutation = useMutation({
    mutationFn: (id: string) =>
      graphqlRequest(REJECT_PET_LISTING, { id, reason: 'Incomplete compliance documentation' }),
    onSuccess: refresh,
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-10">
      <h1 className="text-2xl font-bold text-primary">
        Admin Marketplace &amp; Welfare Moderation
      </h1>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-primary">Seller Applications &amp; Credentials</h2>
        <div className="space-y-3">
          {data?.adminSellers.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-4 text-sm"
            >
              <div>
                <div className="font-bold text-charcoal">
                  {s.businessName} ({s.sellerType})
                </div>
                <div className="text-xs text-charcoal/70">
                  {s.state} • Cert: {s.certificateNumber} ({s.certificateAuthority}) • Status:{' '}
                  <span className="font-semibold text-accent">{s.status}</span>
                </div>
              </div>
              <div className="flex gap-2">
                {s.status !== 'APPROVED' && (
                  <button
                    type="button"
                    onClick={() => verifyMutation.mutate(s.id)}
                    className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Approve Products &amp; Live Pets
                  </button>
                )}
                {s.status === 'APPROVED' && (
                  <button
                    type="button"
                    onClick={() => suspendMutation.mutate(s.id)}
                    className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Suspend
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-bold text-primary">Live Pet Listing Moderation</h2>
        <div className="space-y-3">
          {data?.adminPetListings.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-4 text-sm"
            >
              <div>
                <div className="font-bold text-charcoal">
                  {p.petName} — {p.species} ({p.breed})
                </div>
                <div className="text-xs text-charcoal/70">
                  Seller: {p.seller.businessName} • Vet Ref: {p.veterinaryCertificateRef} • Status:{' '}
                  {p.status}
                </div>
              </div>
              <div className="flex gap-2">
                {p.status === 'PENDING_REVIEW' && (
                  <>
                    <button
                      type="button"
                      onClick={() => approvePetMutation.mutate(p.id)}
                      className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Approve Listing
                    </button>
                    <button
                      type="button"
                      onClick={() => rejectPetMutation.mutate(p.id)}
                      className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700"
                    >
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
export default AdminMarketplacePage;
