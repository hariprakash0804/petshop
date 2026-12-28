import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { LoginInput, loginSchema } from '@petshop/shared';
import { clearGuestCartId, graphqlRequest } from '../../services/graphqlClient';
import { LOGIN_MUTATION } from '../../graphql/auth';
import { MERGE_GUEST_CART, MERGE_GUEST_WISHLIST } from '../../graphql/shopping';
import { AuthUserState, useAuthStore } from '../../stores/authStore';
import { ServerCart, useCartStore } from '../../stores/cartStore';
import { useWishlistStore } from '../../stores/wishlistStore';

export function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setSession = useAuthStore((s) => s.setSession);
  const setCart = useCartStore((s) => s.setCart);
  const guestWishlistIds = useWishlistStore((s) => s.guestIds);
  const clearGuestWishlist = useWishlistStore((s) => s.clearGuestIds);
  const setServerWishlistIds = useWishlistStore((s) => s.setServerIds);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      const data = await graphqlRequest<{
        login: { accessToken: string; user: AuthUserState };
      }>(LOGIN_MUTATION, { input: values });
      setSession(data.login.accessToken, data.login.user);

      // Merge guest cart and guest wishlist after login
      try {
        const mergedCart = await graphqlRequest<{ mergeGuestCart: ServerCart }>(
          MERGE_GUEST_CART,
          { items: [] },
        );
        setCart(mergedCart.mergeGuestCart);
        clearGuestCartId();
        void queryClient.invalidateQueries({ queryKey: ['cart'] });

        if (guestWishlistIds.length > 0) {
          const mergedWish = await graphqlRequest<{
            mergeGuestWishlist: Array<{ productId: string }>;
          }>(MERGE_GUEST_WISHLIST, { productIds: guestWishlistIds });
          setServerWishlistIds(mergedWish.mergeGuestWishlist.map((i) => i.productId));
          clearGuestWishlist();
        }
      } catch {
        // Non-fatal merge error
      }

      navigate('/');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-secondary-dark bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-primary">Sign In to PetShop 2.0</h1>
        <p className="mt-1 text-sm text-charcoal/70">Welcome back! Enter your credentials below.</p>

        {serverError && (
          <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{serverError}</div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-charcoal">
              Email
            </label>
            <input
              id="email"
              type="email"
              {...register('email')}
              className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3.5 py-2.5 text-sm"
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
              className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3.5 py-2.5 text-sm"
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
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-charcoal/70">
          New to PetShop 2.0?{' '}
          <Link to="/register" className="font-semibold text-accent hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
export default LoginPage;
