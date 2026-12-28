import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ShieldCheck, Stethoscope, AlertTriangle, MessageSquare } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  CREATE_PET_PURCHASE_REQUEST,
  GET_PET_LISTING,
  REPORT_PET_LISTING,
  SUBMIT_PET_ENQUIRY,
} from '../../graphql/marketplace';

interface PetDetailDTO {
  id: string;
  petName: string;
  species: string;
  breed: string;
  gender: string;
  ageWeeks: number;
  description: string;
  imageUrls: string[];
  healthStatus: string;
  veterinaryCertificateRef: string;
  microchipId?: string | null;
  locationCity: string;
  locationState: string;
  askingPrice: number;
  status: string;
  seller: {
    businessName: string;
    certificateNumber: string;
    certificateAuthority: string;
    city: string;
    state: string;
  };
}

export function PetDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [enquiryMsg, setEnquiryMsg] = useState('');
  const [suitabilityNotes, setSuitabilityNotes] = useState('');
  const [handoverCity, setHandoverCity] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['pet-detail', slug],
    queryFn: () => graphqlRequest<{ petListing: PetDetailDTO }>(GET_PET_LISTING, { slug }),
    enabled: Boolean(slug),
  });

  const enquiryMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(SUBMIT_PET_ENQUIRY, {
        input: { listingId: data?.petListing.id, message: enquiryMsg },
      }),
    onSuccess: () => {
      setEnquiryMsg('');
      setFeedback('Enquiry sent to seller.');
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const purchaseMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(CREATE_PET_PURCHASE_REQUEST, {
        input: {
          listingId: data?.petListing.id,
          suitabilityNotes,
          proposedHandoverCity: handoverCity,
        },
      }),
    onSuccess: () => {
      setSuitabilityNotes('');
      setHandoverCity('');
      setFeedback('Purchase & handover request submitted! Seller will review suitability.');
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const reportMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(REPORT_PET_LISTING, {
        input: {
          listingId: data?.petListing.id,
          reason: reportReason,
          details: reportDetails,
        },
      }),
    onSuccess: () => {
      setReportReason('');
      setReportDetails('');
      setFeedback('Welfare report submitted for admin review.');
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="h-80 animate-pulse rounded-2xl bg-secondary" />
      </div>
    );
  }

  const pet = data?.petListing;
  if (!pet) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-primary">Pet Listing Not Available</h1>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-8">
      {feedback && (
        <div className="rounded-xl bg-secondary px-4 py-3 text-sm font-medium text-primary">
          {feedback}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="aspect-video overflow-hidden rounded-2xl border border-secondary-dark bg-secondary flex items-center justify-center">
          {pet.imageUrls[0] ? (
            <img src={pet.imageUrls[0]} alt={pet.petName} className="h-full w-full object-cover" />
          ) : (
            <span className="font-semibold text-primary/60">{pet.species}</span>
          )}
        </div>

        <div className="space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="h-4 w-4 text-accent" />
            Verified Seller: {pet.seller.businessName} ({pet.seller.certificateAuthority})
          </span>
          <h1 className="text-3xl font-bold text-primary">
            {pet.petName} — {pet.breed}
          </h1>
          <p className="text-2xl font-extrabold text-charcoal">${pet.askingPrice.toFixed(2)}</p>
          <p className="text-sm text-charcoal/80">{pet.description}</p>

          <div className="rounded-xl border border-secondary-dark bg-white p-4 space-y-2 text-sm">
            <div className="flex items-center gap-2 font-bold text-primary">
              <Stethoscope className="h-4 w-4" />
              Health &amp; Welfare Record
            </div>
            <div>Health Status: {pet.healthStatus}</div>
            <div>Vet Certificate Ref: {pet.veterinaryCertificateRef}</div>
            {pet.microchipId && <div>Microchip ID: {pet.microchipId}</div>}
            <div>
              Age: {pet.ageWeeks} weeks • Gender: {pet.gender} • Location: {pet.locationCity},{' '}
              {pet.locationState}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl border border-secondary-dark bg-white p-5 space-y-3">
          <h2 className="flex items-center gap-2 font-bold text-primary">
            <MessageSquare className="h-4 w-4" />
            Ask Seller
          </h2>
          <textarea
            rows={3}
            placeholder="Ask about diet, temperament, or vaccination dates..."
            value={enquiryMsg}
            onChange={(e) => setEnquiryMsg(e.target.value)}
            className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => enquiryMutation.mutate()}
            className="w-full rounded-xl border border-primary py-2 text-sm font-semibold text-primary"
          >
            Send Enquiry
          </button>
        </div>

        <div className="rounded-2xl border border-primary bg-white p-5 space-y-3">
          <h2 className="font-bold text-primary">Request Welfare-Compliant Purchase</h2>
          <textarea
            rows={2}
            placeholder="Describe your home & pet care readiness..."
            value={suitabilityNotes}
            onChange={(e) => setSuitabilityNotes(e.target.value)}
            className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <input
            placeholder="Proposed In-Person Handover City"
            value={handoverCity}
            onChange={(e) => setHandoverCity(e.target.value)}
            className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => purchaseMutation.mutate()}
            className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white"
          >
            Submit Purchase Request
          </button>
        </div>

        <div className="rounded-2xl border border-red-200 bg-white p-5 space-y-3">
          <h2 className="flex items-center gap-2 font-bold text-red-700">
            <AlertTriangle className="h-4 w-4" />
            Report Welfare Concern
          </h2>
          <input
            placeholder="Reason"
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Details..."
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => reportMutation.mutate()}
            className="w-full rounded-xl bg-red-600 py-2 text-sm font-semibold text-white"
          >
            Report Listing
          </button>
        </div>
      </div>
    </div>
  );
}
export default PetDetailPage;
