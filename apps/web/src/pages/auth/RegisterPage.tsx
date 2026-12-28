import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { RegisterInput, registerSchema } from '@petshop/shared';
import { clearGuestCartId, graphqlRequest } from '../../services/graphqlClient';
import { REGISTER_MUTATION } from '../../graphql/auth';
import { MERGE_GUEST_CART, MERGE_GUEST_WISHLIST } from '../../graphql/shopping';
import { AuthUserState, useAuthStore } from '../../stores/authStore';
import { ServerCart, useCartStore } from '../../stores/cartStore';
import { useWishlistStore } from '../../stores/wishlistStore';

export function RegisterPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);
  const setCart = useCartStore((s) => s.setCart);
  const guestWishlistIds = useWishlistStore((s) => s.guestIds);
  const clearGuestWishlist = useWishlistStore((s) => s.clearGuestIds);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterInput) => {
    setServerError(null);
    try {
      const data = await graphqlRequest<{
        register: { accessToken: string; user: AuthUserState };
      }>(REGISTER_MUTATION, { input: values });
      setSession(data.register.accessToken, data.register.user);

      try {
        const merged = await graphqlRequest<{ mergeGuestCart: ServerCart }>(MERGE_GUEST_CART, {
          items: [],
        });
        setCart(merged.mergeGuestCart);
        clearGuestCartId();
        if (guestWishlistIds.length > 0) {
          await graphqlRequest(MERGE_GUEST_WISHLIST, { productIds: guestWishlistIds });
          clearGuestWishlist();
        }
      } catch {
        // Non-fatal
      }

      navigate('/');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-secondary-dark bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-primary">Create Account</h1>
        <p className="mt-1 text-sm text-charcoal/70">
          Join PetShop 2.0 for faster checkout &amp; tracking.
        </p>

        {serverError && (
          <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{serverError}</div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="firstName" className="block text-sm font-medium text-charcoal">
                First Name
              </label>
              <input
                id="firstName"
                {...register('firstName')}
                className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
              {errors.firstName && (
                <p className="mt-1 text-xs text-red-600">{errors.firstName.message}</p>
              )}
            </div>
            <div>
              <label htmlFor="lastName" className="block text-sm font-medium text-charcoal">
                Last Name
              </label>
              <input
                id="lastName"
                {...register('lastName')}
                className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
              {errors.lastName && (
                <p className="mt-1 text-xs text-red-600">{errors.lastName.message}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-charcoal">
              Email
            </label>
            <input
              id="email"
              type="email"
              {...register('email')}
              className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-charcoal">
              Password
            </label>
            <input
              id="password"
              type="password"
              {...register('password')}
              className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white hover:bg-primary-light disabled:opacity-60"
          >
            {isSubmitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-charcoal/70">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-accent hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
export default RegisterPage;
