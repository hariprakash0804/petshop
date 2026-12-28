import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  CONFIRM_PET_HANDOVER,
  CREATE_PET_LISTING,
  GET_SELLER_DASHBOARD,
  SUBMIT_PET_LISTING,
  UPDATE_PET_PURCHASE_REQUEST,
} from '../../graphql/marketplace';

type SellerTab = 'overview' | 'pets' | 'requests' | 'orders' | 'earnings';

interface SellerDashboardData {
  sellerProfile: {
    id: string;
    businessName: string;
    status: string;
    canSellProducts: boolean;
    canSellLivePets: boolean;
    certificateNumber: string;
    certificateExpiryDate: string;
  };
  mySellerListings: Array<{
    id: string;
    petName: string;
    species: string;
    breed: string;
    status: string;
    askingPrice: number;
  }>;
  mySellerOrders: Array<{
    id: string;
    status: string;
    grossAmount: number;
    commissionAmount: number;
    netSellerEarnings: number;
  }>;
  mySellerEarnings: {
    totalGross: number;
    totalCommission: number;
    totalNetEarnings: number;
    eligibleForPayout: number;
    pendingFulfillment: number;
  };
  mySellerPurchaseRequests: Array<{
    id: string;
    suitabilityNotes: string;
    proposedHandoverCity: string;
    status: string;
    listing: { petName: string; breed: string };
  }>;
}

export function SellerDashboardPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<SellerTab>('overview');
  const [feedback, setFeedback] = useState<string | null>(null);

  const [petName, setPetName] = useState('');
  const [species, setSpecies] = useState('DOG');
  const [breed, setBreed] = useState('');
  const [ageWeeks, setAgeWeeks] = useState('12');
  const [askingPrice, setAskingPrice] = useState('450');
  const [vetCert, setVetCert] = useState('');
  const [city, setCity] = useState('Chennai');
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [description, setDescription] = useState('');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['seller-dashboard'],
    queryFn: () => graphqlRequest<SellerDashboardData>(GET_SELLER_DASHBOARD),
    retry: false,
  });

  const createListingMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(CREATE_PET_LISTING, {
        input: {
          petName,
          species,
          breed,
          ageWeeks: Number(ageWeeks),
          askingPrice: Number(askingPrice),
          veterinaryCertificateRef: vetCert,
          healthStatus: 'Healthy & Vaccinated',
          locationCity: city,
          locationState: stateName,
          description,
          imageUrls: ['/images/pets/sample-pet.jpg'],
          welfareDeclarationAccepted: true,
        },
      }),
    onSuccess: () => {
      setPetName('');
      setBreed('');
      setDescription('');
      setFeedback('Draft pet listing created. Submit for admin review.');
      void queryClient.invalidateQueries({ queryKey: ['seller-dashboard'] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const submitListingMutation = useMutation({
    mutationFn: (id: string) => graphqlRequest(SUBMIT_PET_LISTING, { id }),
    onSuccess: () => {
      setFeedback('Listing submitted for admin compliance review.');
      void queryClient.invalidateQueries({ queryKey: ['seller-dashboard'] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const confirmRequestMutation = useMutation({
    mutationFn: (id: string) =>
      graphqlRequest(UPDATE_PET_PURCHASE_REQUEST, {
        id,
        input: { status: 'CONFIRMED', sellerNotes: 'Approved for handover' },
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['seller-dashboard'] }),
  });

  const handoverMutation = useMutation({
    mutationFn: (purchaseRequestId: string) =>
      graphqlRequest(CONFIRM_PET_HANDOVER, { purchaseRequestId }),
    onSuccess: () => {
      setFeedback('Handover confirmed and ownership record transferred.');
      void queryClient.invalidateQueries({ queryKey: ['seller-dashboard'] });
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-2xl bg-secondary" />
      </div>
    );
  }

  if (isError || !data?.sellerProfile) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-primary">Become a Verified Seller</h1>
        <p className="text-sm text-charcoal/70">
          Register your pet shop or breeding credentials to access the Seller Portal.
        </p>
        <Link
          to="/seller/register"
          className="inline-block rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white"
        >
          Apply as Seller
        </Link>
      </div>
    );
  }

  const { sellerProfile, mySellerListings, mySellerOrders, mySellerEarnings, mySellerPurchaseRequests } = data;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary">{sellerProfile.businessName}</h1>
          <p className="text-xs text-charcoal/70">
            Status: <span className="font-bold text-accent">{sellerProfile.status}</span> •
            Products: {sellerProfile.canSellProducts ? 'Approved' : 'Pending'} • Live Pets:{' '}
            {sellerProfile.canSellLivePets ? 'Approved' : 'Pending'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['overview', 'pets', 'requests', 'orders', 'earnings'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold capitalize ${
                tab === t
                  ? 'bg-primary text-white'
                  : 'border border-secondary-dark bg-white text-charcoal'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-secondary px-4 py-3 text-sm font-medium text-primary">
          {feedback}
        </div>
      )}

      {tab === 'overview' && (
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border bg-white p-5">
            <div className="text-xs text-charcoal/60">Pet Listings</div>
            <div className="mt-1 text-2xl font-bold text-primary">{mySellerListings.length}</div>
          </div>
          <div className="rounded-2xl border bg-white p-5">
            <div className="text-xs text-charcoal/60">Purchase Requests</div>
            <div className="mt-1 text-2xl font-bold text-primary">
              {mySellerPurchaseRequests.length}
            </div>
          </div>
          <div className="rounded-2xl border bg-white p-5">
            <div className="text-xs text-charcoal/60">Net Earnings</div>
            <div className="mt-1 text-2xl font-bold text-primary">
              ${mySellerEarnings.totalNetEarnings.toFixed(2)}
            </div>
          </div>
          <div className="rounded-2xl border bg-white p-5">
            <div className="text-xs text-charcoal/60">Certificate Expires</div>
            <div className="mt-1 text-sm font-bold text-charcoal">
              {new Date(sellerProfile.certificateExpiryDate).toLocaleDateString()}
            </div>
          </div>
        </div>
      )}

      {tab === 'pets' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-3">
            {mySellerListings.map((l) => (
              <div
                key={l.id}
                className="flex items-center justify-between rounded-2xl border bg-white p-4 text-sm"
              >
                <div>
                  <div className="font-bold text-primary">
                    {l.petName} ({l.species} • {l.breed})
                  </div>
                  <div className="text-xs text-charcoal/60">
                    ${l.askingPrice.toFixed(2)} • Status: {l.status}
                  </div>
                </div>
                {l.status === 'DRAFT' && (
                  <button
                    type="button"
                    onClick={() => submitListingMutation.mutate(l.id)}
                    className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Submit for Review
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-2xl border bg-white p-5 space-y-3 h-fit">
            <h2 className="font-bold text-primary">Add Live Pet Listing</h2>
            <input
              placeholder="Pet Name"
              value={petName}
              onChange={(e) => setPetName(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={species}
                onChange={(e) => setSpecies(e.target.value)}
                className="rounded-xl border px-3 py-2 text-sm"
              >
                <option value="DOG">Dog</option>
                <option value="CAT">Cat</option>
                <option value="BIRD">Bird</option>
                <option value="FISH">Fish</option>
              </select>
              <input
                placeholder="Breed"
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
                className="rounded-xl border px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Age (weeks)"
                value={ageWeeks}
                onChange={(e) => setAgeWeeks(e.target.value)}
                className="rounded-xl border px-3 py-2 text-sm"
              />
              <input
                type="number"
                placeholder="Asking Price ($)"
                value={askingPrice}
                onChange={(e) => setAskingPrice(e.target.value)}
                className="rounded-xl border px-3 py-2 text-sm"
              />
            </div>
            <input
              placeholder="Vet Certificate Ref"
              value={vetCert}
              onChange={(e) => setVetCert(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="City"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="rounded-xl border px-3 py-2 text-sm"
              />
              <input
                placeholder="State"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="rounded-xl border px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={3}
              placeholder="Health, temperament, and care notes..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => createListingMutation.mutate()}
              className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white"
            >
              Create Draft Listing
            </button>
          </div>
        </div>
      )}

      {tab === 'requests' && (
        <div className="space-y-3">
          {mySellerPurchaseRequests.map((req) => (
            <div
              key={req.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-white p-4 text-sm"
            >
              <div>
                <div className="font-bold text-primary">
                  {req.listing.petName} ({req.listing.breed}) — {req.status}
                </div>
                <div className="text-xs text-charcoal/70">
                  Handover City: {req.proposedHandoverCity} • Notes: {req.suitabilityNotes}
                </div>
              </div>
              <div className="flex gap-2">
                {req.status === 'REQUESTED' && (
                  <button
                    type="button"
                    onClick={() => confirmRequestMutation.mutate(req.id)}
                    className="rounded-xl border border-primary px-3 py-1.5 text-xs font-semibold text-primary"
                  >
                    Confirm Availability
                  </button>
                )}
                {(req.status === 'CONFIRMED' || req.status === 'HANDOVER_SCHEDULED') && (
                  <button
                    type="button"
                    onClick={() => handoverMutation.mutate(req.id)}
                    className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Confirm Handover &amp; Transfer
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-3">
          {mySellerOrders.map((o) => (
            <div key={o.id} className="rounded-2xl border bg-white p-4 text-sm flex justify-between">
              <span>Order #{o.id.slice(0, 8)} • {o.status}</span>
              <span className="font-bold text-primary">
                Net: ${o.netSellerEarnings.toFixed(2)} (Fee: ${o.commissionAmount.toFixed(2)})
              </span>
            </div>
          ))}
        </div>
      )}

      {tab === 'earnings' && (
        <div className="rounded-2xl border bg-white p-6 space-y-2 text-sm">
          <div>Gross Sales: ${mySellerEarnings.totalGross.toFixed(2)}</div>
          <div>Platform Commission: ${mySellerEarnings.totalCommission.toFixed(2)}</div>
          <div className="font-bold text-primary">
            Eligible for Payout: ${mySellerEarnings.eligibleForPayout.toFixed(2)}
          </div>
          <div className="text-xs text-charcoal/60">
            Pending Fulfillment: ${mySellerEarnings.pendingFulfillment.toFixed(2)}
          </div>
        </div>
      )}
    </div>
  );
}
export default SellerDashboardPage;
