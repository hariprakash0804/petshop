import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AddressInput,
  addressSchema,
  ChangePasswordInput,
  changePasswordSchema,
  UpdateProfileInput,
  updateProfileSchema,
} from '@petshop/shared';
import { MapPin, KeyRound, Package, User, Shield, Trash2, Star } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  CHANGE_PASSWORD,
  CREATE_ADDRESS,
  DELETE_ADDRESS,
  GET_MY_ADDRESSES,
  GET_MY_ORDERS,
  GET_MY_PROFILE,
  GET_MY_SESSIONS,
  SET_DEFAULT_ADDRESS,
  UPDATE_PROFILE,
} from '../../graphql/shopping';

type AccountTab = 'profile' | 'addresses' | 'orders' | 'security';

interface ProfileDTO {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  emailVerified: boolean;
  createdAt: string;
}

interface AddressDTO {
  id: string;
  label?: string | null;
  addressType: string;
  recipient: string;
  phone: string;
  streetLine1: string;
  streetLine2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

interface OrderSummaryDTO {
  id: string;
  orderNumber: string;
  status: string;
  grandTotal: number;
  createdAt: string;
}

interface SessionDTO {
  id: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  expiresAt: string;
}

export function AccountPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<AccountTab>('profile');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: profileData } = useQuery({
    queryKey: ['my-profile'],
    queryFn: () => graphqlRequest<{ myProfile: ProfileDTO }>(GET_MY_PROFILE),
  });

  const { data: addressData } = useQuery({
    queryKey: ['my-addresses'],
    queryFn: () => graphqlRequest<{ myAddresses: AddressDTO[] }>(GET_MY_ADDRESSES),
  });

  const { data: ordersData } = useQuery({
    queryKey: ['my-orders'],
    queryFn: () => graphqlRequest<{ myOrders: OrderSummaryDTO[] }>(GET_MY_ORDERS),
  });

  const { data: sessionsData } = useQuery({
    queryKey: ['my-sessions'],
    queryFn: () => graphqlRequest<{ mySessions: SessionDTO[] }>(GET_MY_SESSIONS),
  });

  const profileForm = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    values: profileData
      ? {
          firstName: profileData.myProfile.firstName,
          lastName: profileData.myProfile.lastName,
          phone: profileData.myProfile.phone ?? '',
        }
      : undefined,
  });

  const passwordForm = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
  });

  const addressForm = useForm<AddressInput>({
    resolver: zodResolver(addressSchema),
    defaultValues: { addressType: 'HOME', country: 'IN', isDefault: false },
  });

  const updateProfileMutation = useMutation({
    mutationFn: (input: UpdateProfileInput) => graphqlRequest(UPDATE_PROFILE, { input }),
    onSuccess: () => {
      setFeedback('Profile updated.');
      void queryClient.invalidateQueries({ queryKey: ['my-profile'] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const changePasswordMutation = useMutation({
    mutationFn: (input: ChangePasswordInput) => graphqlRequest(CHANGE_PASSWORD, { input }),
    onSuccess: () => {
      passwordForm.reset();
      setFeedback('Password changed and other sessions signed out.');
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const createAddressMutation = useMutation({
    mutationFn: (input: AddressInput) => graphqlRequest(CREATE_ADDRESS, { input }),
    onSuccess: () => {
      addressForm.reset({ addressType: 'HOME', country: 'IN', isDefault: false });
      setFeedback('Address added.');
      void queryClient.invalidateQueries({ queryKey: ['my-addresses'] });
    },
    onError: (err: Error) => setFeedback(err.message),
  });

  const deleteAddressMutation = useMutation({
    mutationFn: (id: string) => graphqlRequest(DELETE_ADDRESS, { id }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['my-addresses'] }),
  });

  const setDefaultMutation = useMutation({
    mutationFn: (id: string) => graphqlRequest(SET_DEFAULT_ADDRESS, { id }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['my-addresses'] }),
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold text-primary">My Account</h1>
      <p className="text-sm text-charcoal/70">
        Manage your profile, saved addresses, orders, and active sessions.
      </p>

      <div className="mt-6 flex flex-wrap gap-2 border-b border-secondary-dark pb-4">
        {[
          { id: 'profile', label: 'Profile', icon: User },
          { id: 'addresses', label: 'Address Book', icon: MapPin },
          { id: 'orders', label: 'Order History', icon: Package },
          { id: 'security', label: 'Password & Sessions', icon: Shield },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setFeedback(null);
              setTab(id as AccountTab);
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
              tab === id
                ? 'bg-primary text-white'
                : 'border border-secondary-dark bg-white text-charcoal hover:bg-secondary'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="mt-4 rounded-xl bg-secondary px-4 py-3 text-sm font-medium text-primary">
          {feedback}
        </div>
      )}

      {tab === 'profile' && (
        <form
          onSubmit={profileForm.handleSubmit((vals) => updateProfileMutation.mutate(vals))}
          className="mt-6 max-w-lg rounded-2xl border border-secondary-dark bg-white p-6 space-y-4"
        >
          <h2 className="text-lg font-bold text-primary">Profile Details</h2>
          <p className="text-xs text-charcoal/60">Email: {profileData?.myProfile.email}</p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-charcoal">First Name</label>
              <input
                {...profileForm.register('firstName')}
                className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-charcoal">Last Name</label>
              <input
                {...profileForm.register('lastName')}
                className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-charcoal">Phone</label>
            <input
              {...profileForm.register('phone')}
              placeholder="+91 9876543210"
              className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            {profileForm.formState.errors.phone && (
              <p className="mt-1 text-xs text-red-600">
                {profileForm.formState.errors.phone.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white"
          >
            Save Profile
          </button>
        </form>
      )}

      {tab === 'addresses' && (
        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-primary">Saved Addresses</h2>
            {addressData?.myAddresses.length === 0 ? (
              <p className="text-sm text-charcoal/60">No saved addresses yet.</p>
            ) : (
              addressData?.myAddresses.map((addr) => (
                <div
                  key={addr.id}
                  className="rounded-2xl border border-secondary-dark bg-white p-4 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-accent">
                      {addr.addressType} {addr.isDefault ? '• Default' : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      {!addr.isDefault && (
                        <button
                          type="button"
                          onClick={() => setDefaultMutation.mutate(addr.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          <Star className="h-3.5 w-3.5" />
                          Set Default
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Delete address ${addr.recipient}`}
                        onClick={() => deleteAddressMutation.mutate(addr.id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <p className="font-semibold text-charcoal">{addr.recipient}</p>
                  <p className="text-sm text-charcoal/80">
                    {addr.streetLine1}
                    {addr.streetLine2 ? `, ${addr.streetLine2}` : ''}
                  </p>
                  <p className="text-sm text-charcoal/80">
                    {addr.city}, {addr.state} — {addr.postalCode} ({addr.country})
                  </p>
                  <p className="text-xs text-charcoal/60">Phone: {addr.phone}</p>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={addressForm.handleSubmit((vals) => createAddressMutation.mutate(vals))}
            className="rounded-2xl border border-secondary-dark bg-white p-6 space-y-3 h-fit"
          >
            <h2 className="text-lg font-bold text-primary">Add New Address</h2>
            <div className="grid grid-cols-2 gap-3">
              <input
                placeholder="Full Name"
                {...addressForm.register('recipient')}
                className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
              <input
                placeholder="Phone"
                {...addressForm.register('phone')}
                className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
            </div>
            <input
              placeholder="Address Line 1"
              {...addressForm.register('streetLine1')}
              className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="City"
                {...addressForm.register('city')}
                className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
              <input
                placeholder="State"
                {...addressForm.register('state')}
                className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
              <input
                placeholder="PIN / Postal Code"
                {...addressForm.register('postalCode')}
                className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              />
            </div>
            {addressForm.formState.errors.postalCode && (
              <p className="text-xs text-red-600">
                {addressForm.formState.errors.postalCode.message}
              </p>
            )}
            <div className="flex items-center justify-between pt-2">
              <select
                {...addressForm.register('addressType')}
                className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
              >
                <option value="HOME">Home</option>
                <option value="WORK">Work</option>
                <option value="OTHER">Other</option>
              </select>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" {...addressForm.register('isDefault')} />
                Default
              </label>
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-primary py-2.5 text-sm font-semibold text-white"
            >
              Save Address
            </button>
          </form>
        </div>
      )}

      {tab === 'orders' && (
        <div className="mt-6 rounded-2xl border border-secondary-dark bg-white p-6">
          <h2 className="text-lg font-bold text-primary">Order History</h2>
          {ordersData?.myOrders.length === 0 ? (
            <p className="mt-3 text-sm text-charcoal/70">You haven&apos;t placed any orders yet.</p>
          ) : (
            <div className="mt-4 divide-y divide-secondary-dark">
              {ordersData?.myOrders.map((o) => (
                <Link
                  key={o.id}
                  to={`/orders/${o.id}`}
                  className="flex justify-between py-3 text-sm hover:bg-surface px-2 rounded-lg"
                >
                  <div>
                    <span className="font-semibold text-primary">#{o.orderNumber}</span>
                    <span className="ml-3 text-xs text-charcoal/60">{o.status}</span>
                  </div>
                  <span className="font-bold">${o.grandTotal.toFixed(2)}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'security' && (
        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <form
            onSubmit={passwordForm.handleSubmit((vals) => changePasswordMutation.mutate(vals))}
            className="rounded-2xl border border-secondary-dark bg-white p-6 space-y-4"
          >
            <h2 className="flex items-center gap-2 text-lg font-bold text-primary">
              <KeyRound className="h-5 w-5" />
              Change Password
            </h2>
            <input
              type="password"
              placeholder="Current Password"
              {...passwordForm.register('currentPassword')}
              className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            <input
              type="password"
              placeholder="New Password"
              {...passwordForm.register('newPassword')}
              className="w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
            {passwordForm.formState.errors.newPassword && (
              <p className="text-xs text-red-600">
                {passwordForm.formState.errors.newPassword.message}
              </p>
            )}
            <button
              type="submit"
              className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white"
            >
              Update Password
            </button>
          </form>

          <div className="rounded-2xl border border-secondary-dark bg-white p-6">
            <h2 className="text-lg font-bold text-primary">Active Sessions</h2>
            <div className="mt-4 space-y-3">
              {sessionsData?.mySessions.map((s) => (
                <div key={s.id} className="rounded-xl border border-secondary-dark bg-surface p-3 text-xs">
                  <div className="font-semibold text-charcoal">{s.userAgent ?? 'Browser Session'}</div>
                  <div className="mt-1 text-charcoal/60">
                    IP: {s.ipAddress ?? 'Unknown'} • Expires: {new Date(s.expiresAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default AccountPage;
