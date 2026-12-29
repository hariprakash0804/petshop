import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, MapPin, HeartHandshake } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import { GET_PET_LISTINGS } from '../../graphql/marketplace';

interface PetMarketplacePageProps {
  defaultSpecies?: string;
}

interface PetListingDTO {
  id: string;
  petName: string;
  slug: string;
  species: string;
  breed: string;
  gender: string;
  ageWeeks: number;
  imageUrls: string[];
  locationCity: string;
  locationState: string;
  askingPrice: number;
  seller: {
    businessName: string;
    canSellLivePets: boolean;
  };
}

export function PetMarketplacePage({ defaultSpecies }: PetMarketplacePageProps) {
  const [breed, setBreed] = useState('');
  const [city, setCity] = useState('');
  const [gender, setGender] = useState('');
  const [maxPrice, setMaxPrice] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['pet-listings', defaultSpecies, breed, city, gender, maxPrice],
    queryFn: () =>
      graphqlRequest<{ petListings: { items: PetListingDTO[]; total: number } }>(
        GET_PET_LISTINGS,
        {
          filter: {
            ...(defaultSpecies ? { species: defaultSpecies } : {}),
            ...(breed.trim() ? { breed: breed.trim() } : {}),
            ...(city.trim() ? { city: city.trim() } : {}),
            ...(gender ? { gender } : {}),
            ...(maxPrice ? { maxPrice: Number(maxPrice) } : {}),
          },
          page: 1,
          pageSize: 12,
        },
      ),
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-primary/20 bg-secondary p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white">
              <HeartHandshake className="h-3.5 w-3.5 text-accent" />
              Regulated Live-Pet Marketplace
            </span>
            <h1 className="mt-3 text-3xl font-bold text-primary capitalize">
              {defaultSpecies ? `${defaultSpecies.toLowerCase()} Companions` : 'Verified Live Pets'}
            </h1>
            <p className="mt-1 text-sm text-charcoal/80">
              Every listing is from a verified seller with veterinary health certification and
              welfare-compliant handover. No parcel shipping.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            {[
              { to: '/pets', label: 'All Pets' },
              { to: '/pets/dogs', label: 'Dogs' },
              { to: '/pets/cats', label: 'Cats' },
              { to: '/pets/birds', label: 'Birds' },
              { to: '/pets/fish', label: 'Fish' },
            ].map((nav) => (
              <Link
                key={nav.to}
                to={nav.to}
                className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-primary hover:bg-primary hover:text-white"
              >
                {nav.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="mt-6 grid gap-3 sm:grid-cols-4">
        <input
          aria-label="Filter by breed"
          placeholder="Filter by breed..."
          value={breed}
          onChange={(e) => setBreed(e.target.value)}
          className="rounded-xl border border-secondary-dark bg-white px-3.5 py-2 text-sm"
        />
        <input
          aria-label="Filter by city"
          placeholder="Filter by city..."
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="rounded-xl border border-secondary-dark bg-white px-3.5 py-2 text-sm"
        />
        <select
          aria-label="Filter by gender"
          value={gender}
          onChange={(e) => setGender(e.target.value)}
          className="rounded-xl border border-secondary-dark bg-white px-3.5 py-2 text-sm"
        >
          <option value="">Any Gender</option>
          <option value="MALE">Male</option>
          <option value="FEMALE">Female</option>
        </select>
        <input
          type="number"
          aria-label="Maximum price in dollars"
          placeholder="Max Price ($)"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          className="rounded-xl border border-secondary-dark bg-white px-3.5 py-2 text-sm"
        />
      </div>

      {isLoading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl bg-secondary" />
          ))}
        </div>
      ) : data && data.petListings.items.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-secondary-dark bg-white p-12 text-center">
          <h2 className="text-lg font-bold text-primary">No Verified Pet Listings Found</h2>
          <p className="mt-2 text-sm text-charcoal/70">
            All live-pet listings require seller credential verification and administrator
            moderation before appearing here.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {data?.petListings.items.map((pet) => (
            <Link
              key={pet.id}
              to={`/pets/${pet.slug}`}
              className="group overflow-hidden rounded-2xl border border-secondary-dark bg-white transition hover:shadow-md"
            >
              <div className="aspect-video bg-secondary flex items-center justify-center overflow-hidden">
                {pet.imageUrls[0] ? (
                  <img
                    src={pet.imageUrls[0]}
                    alt={pet.petName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-sm font-semibold text-primary/60">{pet.species}</span>
                )}
              </div>
              <div className="p-5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-primary">
                    <ShieldCheck className="h-3.5 w-3.5 text-accent" />
                    Verified Seller
                  </span>
                  <span className="text-charcoal/60">{pet.ageWeeks} weeks</span>
                </div>
                <h3 className="text-lg font-bold text-charcoal group-hover:text-primary">
                  {pet.petName} — {pet.breed}
                </h3>
                <div className="flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-1 text-charcoal/70">
                    <MapPin className="h-3.5 w-3.5" />
                    {pet.locationCity}, {pet.locationState}
                  </span>
                  <span className="font-bold text-primary">${pet.askingPrice.toFixed(2)}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
export default PetMarketplacePage;
