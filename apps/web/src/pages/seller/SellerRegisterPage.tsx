import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { RegisterSellerInput, registerSellerSchema } from '@petshop/shared';
import { graphqlRequest } from '../../services/graphqlClient';
import { REGISTER_SELLER } from '../../graphql/marketplace';

export function SellerRegisterPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterSellerInput>({
    resolver: zodResolver(registerSellerSchema),
    defaultValues: { sellerType: 'PET_SHOP_OWNER', state: 'Tamil Nadu' },
  });

  const onSubmit = async (values: RegisterSellerInput) => {
    setError(null);
    try {
      await graphqlRequest(REGISTER_SELLER, { input: values });
      navigate('/seller');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Seller registration failed');
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="rounded-2xl border border-secondary-dark bg-white p-8 space-y-5">
        <h1 className="text-2xl font-bold text-primary">Seller &amp; Breeder Onboarding</h1>
        <p className="text-sm text-charcoal/70">
          Submit your business and registration credentials for administrator verification.
        </p>

        {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              placeholder="Seller Full Name"
              {...register('sellerName')}
              className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            <input
              placeholder="Business / Kennel Name"
              {...register('businessName')}
              className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <select
              {...register('sellerType')}
              className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            >
              <option value="PET_SHOP_OWNER">Pet Shop Owner</option>
              <option value="REGISTERED_BREEDER">Registered Breeder</option>
              <option value="AUTHORIZED_RETAILER">Authorized Retailer</option>
              <option value="OTHER_ELIGIBLE">Other Eligible</option>
            </select>
            <input
              placeholder="Business Email"
              {...register('email')}
              className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            <input
              placeholder="Phone"
              {...register('phone')}
              className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
          </div>

          <input
            placeholder="Business Address"
            {...register('businessAddress')}
            className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />

          <div className="grid gap-3 sm:grid-cols-3">
            <input
              placeholder="City"
              {...register('city')}
              className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            <input
              placeholder="State (e.g. Tamil Nadu)"
              {...register('state')}
              className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            <input
              placeholder="Postal Code"
              {...register('postalCode')}
              className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              placeholder="Registration Certificate Number"
              {...register('certificateNumber')}
              className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            <input
              placeholder="Issuing Authority (e.g. TNAWB)"
              {...register('certificateAuthority')}
              className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-charcoal/70">Issue Date</label>
              <input
                type="date"
                {...register('certificateIssueDate')}
                className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-charcoal/70">Expiry Date</label>
              <input
                type="date"
                {...register('certificateExpiryDate')}
                className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-start gap-2 text-xs text-charcoal">
            <input type="checkbox" {...register('welfareDeclarationAccepted')} className="mt-0.5" />
            <span>
              I declare that all animals are ethically cared for, non-protected species, and
              vaccinated/certified per applicable animal welfare laws.
            </span>
          </label>
          {errors.welfareDeclarationAccepted && (
            <p className="text-xs text-red-600">{errors.welfareDeclarationAccepted.message}</p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-white"
          >
            {isSubmitting ? 'Submitting...' : 'Submit Seller Application'}
          </button>
        </form>
      </div>
    </div>
  );
}
export default SellerRegisterPage;
