import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AddressInput, addressSchema, ShippingMethod } from '@petshop/shared';
import { CheckCircle2, MapPin, Truck, CreditCard, Tag } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import { CREATE_ADDRESS, GET_MY_ADDRESSES } from '../../graphql/shopping';
import {
  CREATE_RAZORPAY_ORDER,
  PLACE_ORDER,
  PREVIEW_CHECKOUT,
  VERIFY_RAZORPAY_PAYMENT,
} from '../../graphql/checkout';
import { useCartStore } from '../../stores/cartStore';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (res: unknown) => void) => void;
    };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

interface AddressDTO {
  id: string;
  addressType: string;
  recipient: string;
  phone: string;
  streetLine1: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

interface PricingPreviewDTO {
  subtotal: number;
  itemDiscountTotal: number;
  couponDiscountTotal: number;
  discountTotal: number;
  taxTotal: number;
  shippingTotal: number;
  grandTotal: number;
  appliedCouponCode?: string | null;
  shippingQuote: {
    method: ShippingMethod;
    label: string;
    fee: number;
    estimatedDays: string;
  };
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setCart = useCartStore((s) => s.setCart);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('STANDARD');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'RAZORPAY'>('COD');
  const [pendingRazorpayOrderId, setPendingRazorpayOrderId] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [showNewAddress, setShowNewAddress] = useState(false);

  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  const { data: addrData } = useQuery({
    queryKey: ['my-addresses'],
    queryFn: () => graphqlRequest<{ myAddresses: AddressDTO[] }>(GET_MY_ADDRESSES),
  });

  const activeAddressId =
    selectedAddressId ??
    addrData?.myAddresses.find((a) => a.isDefault)?.id ??
    addrData?.myAddresses[0]?.id ??
    null;

  const { data: previewData, error: previewError } = useQuery({
    queryKey: ['preview-checkout', shippingMethod, appliedCoupon],
    queryFn: () =>
      graphqlRequest<{ previewCheckout: PricingPreviewDTO }>(PREVIEW_CHECKOUT, {
        shippingMethod,
        couponCode: appliedCoupon,
      }),
    retry: false,
  });

  const addressForm = useForm<AddressInput>({
    resolver: zodResolver(addressSchema),
    defaultValues: { addressType: 'HOME', country: 'IN', isDefault: true },
  });

  const createAddressMutation = useMutation({
    mutationFn: (input: AddressInput) =>
      graphqlRequest<{ createAddress: { id: string } }>(CREATE_ADDRESS, { input }),
    onSuccess: (res) => {
      setSelectedAddressId(res.createAddress.id);
      setShowNewAddress(false);
      addressForm.reset({ addressType: 'HOME', country: 'IN', isDefault: false });
      void queryClient.invalidateQueries({ queryKey: ['my-addresses'] });
    },
  });

  const openRazorpayCheckout = async (orderId: string) => {
    setCheckoutError(null);
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      setPendingRazorpayOrderId(orderId);
      setCheckoutError('Unable to load Razorpay Checkout script. Please retry.');
      return;
    }

    const rzpOrder = await graphqlRequest<{
      createRazorpayOrder: {
        keyId: string;
        providerOrderId: string;
        amountPaise: number;
        currency: string;
        orderId: string;
        orderNumber: string;
      };
    }>(CREATE_RAZORPAY_ORDER, { orderId });

    const payload = rzpOrder.createRazorpayOrder;
    const rzp = new window.Razorpay({
      key: payload.keyId,
      amount: payload.amountPaise,
      currency: payload.currency,
      name: 'PetShop 2.0',
      description: `Order #${payload.orderNumber}`,
      order_id: payload.providerOrderId,
      handler: async (response: {
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          await graphqlRequest(VERIFY_RAZORPAY_PAYMENT, {
            input: {
              orderId: payload.orderId,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            },
          });
          void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
          navigate(`/orders/${payload.orderId}/confirmation`);
        } catch (err) {
          setPendingRazorpayOrderId(payload.orderId);
          setCheckoutError(
            err instanceof Error ? err.message : 'Payment verification failed. Please retry.',
          );
        }
      },
      modal: {
        ondismiss: () => {
          setPendingRazorpayOrderId(payload.orderId);
          setCheckoutError('Payment window closed before completion. You can retry payment.');
        },
      },
      theme: { color: '#1B4332' },
    });

    rzp.on('payment.failed', () => {
      setPendingRazorpayOrderId(payload.orderId);
      setCheckoutError('Payment failed. Please retry or choose another method.');
    });

    rzp.open();
  };

  const placeOrderMutation = useMutation({
    mutationFn: () =>
      graphqlRequest<{ placeOrder: { id: string } }>(PLACE_ORDER, {
        input: {
          addressId: activeAddressId,
          shippingMethod,
          paymentMethod,
          couponCode: appliedCoupon,
          idempotencyKey,
          notes: notes.trim() || null,
        },
      }),
    onSuccess: async (res) => {
      setCart({
        id: null,
        items: [],
        itemCount: 0,
        subtotal: 0,
        discountTotal: 0,
        shippingTotal: 0,
        grandTotal: 0,
        warnings: [],
      });
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });

      if (paymentMethod === 'RAZORPAY') {
        try {
          await openRazorpayCheckout(res.placeOrder.id);
        } catch (err) {
          setPendingRazorpayOrderId(res.placeOrder.id);
          setCheckoutError(
            err instanceof Error ? err.message : 'Failed to initialize Razorpay checkout.',
          );
        }
        return;
      }

      navigate(`/orders/${res.placeOrder.id}/confirmation`);
    },
    onError: (err: Error) => setCheckoutError(err.message),
  });

  const handleApplyCoupon = () => {
    setCouponFeedback(null);
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      return;
    }
    setAppliedCoupon(code);
  };

  const pricing = previewData?.previewCheckout;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold text-primary">Secure Checkout</h1>

      {/* Multi-step Progress */}
      <div className="mt-6 flex items-center gap-4 text-sm font-semibold">
        {[
          { num: 1, label: '1. Delivery Address', icon: MapPin },
          { num: 2, label: '2. Shipping & Coupon', icon: Truck },
          { num: 3, label: '3. Payment & Confirm', icon: CreditCard },
        ].map(({ num, label, icon: Icon }) => (
          <button
            key={num}
            type="button"
            onClick={() => setStep(num as 1 | 2 | 3)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 ${
              step === num
                ? 'bg-primary text-white'
                : 'border border-secondary-dark bg-white text-charcoal'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {checkoutError && (
        <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{checkoutError}</div>
      )}
      {previewError instanceof Error && (
        <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {previewError.message}
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {step === 1 && (
            <div className="rounded-2xl border border-secondary-dark bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-primary">Select Delivery Address</h2>
                <button
                  type="button"
                  onClick={() => setShowNewAddress((s) => !s)}
                  className="text-xs font-semibold text-accent hover:underline"
                >
                  {showNewAddress ? 'Cancel' : '+ Add New Address'}
                </button>
              </div>

              {addrData?.myAddresses.map((addr) => (
                <label
                  key={addr.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
                    activeAddressId === addr.id
                      ? 'border-primary bg-secondary/40'
                      : 'border-secondary-dark'
                  }`}
                >
                  <input
                    type="radio"
                    name="deliveryAddress"
                    checked={activeAddressId === addr.id}
                    onChange={() => setSelectedAddressId(addr.id)}
                    className="mt-1"
                  />
                  <div className="text-sm">
                    <div className="font-semibold text-charcoal">
                      {addr.recipient} ({addr.addressType})
                    </div>
                    <div className="text-charcoal/80">
                      {addr.streetLine1}, {addr.city}, {addr.state} — {addr.postalCode}
                    </div>
                    <div className="text-xs text-charcoal/60">Phone: {addr.phone}</div>
                  </div>
                </label>
              ))}

              {showNewAddress && (
                <form
                  onSubmit={addressForm.handleSubmit((vals) => createAddressMutation.mutate(vals))}
                  className="rounded-xl border border-secondary-dark bg-surface p-4 space-y-3"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      placeholder="Full Name"
                      {...addressForm.register('recipient')}
                      className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Phone"
                      {...addressForm.register('phone')}
                      className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <input
                    placeholder="Street Address"
                    {...addressForm.register('streetLine1')}
                    className="w-full rounded-xl border border-secondary-dark bg-white px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      placeholder="City"
                      {...addressForm.register('city')}
                      className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="State"
                      {...addressForm.register('state')}
                      className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="PIN Code"
                      {...addressForm.register('postalCode')}
                      className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white"
                  >
                    Save &amp; Select Address
                  </button>
                </form>
              )}

              <button
                type="button"
                disabled={!activeAddressId}
                onClick={() => setStep(2)}
                className="rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                Continue to Shipping
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="rounded-2xl border border-secondary-dark bg-white p-6 space-y-6">
              <div>
                <h2 className="text-lg font-bold text-primary">Shipping Method</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {[
                    {
                      id: 'STANDARD' as ShippingMethod,
                      title: 'Standard Delivery (3–5 days)',
                      desc: 'Free on orders over $49, else $5.99',
                    },
                    {
                      id: 'EXPRESS' as ShippingMethod,
                      title: 'Express Delivery (1–2 days)',
                      desc: '$14.99 flat rate',
                    },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className={`cursor-pointer rounded-xl border p-4 ${
                        shippingMethod === opt.id
                          ? 'border-primary bg-secondary/40'
                          : 'border-secondary-dark'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-charcoal">
                        <input
                          type="radio"
                          name="shippingMethod"
                          checked={shippingMethod === opt.id}
                          onChange={() => setShippingMethod(opt.id)}
                        />
                        {opt.title}
                      </div>
                      <p className="mt-1 text-xs text-charcoal/70">{opt.desc}</p>
                    </label>
                  ))}
                </div>
              </div>

              <div className="border-t border-secondary-dark pt-4">
                <h3 className="flex items-center gap-2 text-sm font-bold text-primary">
                  <Tag className="h-4 w-4" />
                  Apply Coupon Code
                </h3>
                <div className="mt-2 flex gap-2">
                  <input
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Enter coupon code"
                    className="flex-1 rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm uppercase"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white"
                  >
                    Apply
                  </button>
                  {appliedCoupon && (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponInput('');
                      }}
                      className="rounded-xl border px-3 py-2 text-xs"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {couponFeedback && <p className="mt-1 text-xs text-primary">{couponFeedback}</p>}
              </div>

              <button
                type="button"
                onClick={() => setStep(3)}
                className="rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-white"
              >
                Continue to Payment
              </button>
            </div>
          )}

          {step === 3 && (
            <div className="rounded-2xl border border-secondary-dark bg-white p-6 space-y-5">
              <h2 className="text-lg font-bold text-primary">Payment Method</h2>
              <div className="space-y-3">
                <label
                  className={`block cursor-pointer rounded-xl border p-4 ${
                    paymentMethod === 'COD' ? 'border-primary bg-secondary/40' : 'border-secondary-dark'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-primary">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'COD'}
                      onChange={() => setPaymentMethod('COD')}
                    />
                    <CheckCircle2 className="h-4 w-4" />
                    Cash on Delivery (COD)
                  </div>
                  <p className="mt-1 text-xs text-charcoal/70">
                    Pay safely in cash or UPI upon delivery. No card details stored.
                  </p>
                </label>

                <label
                  className={`block cursor-pointer rounded-xl border p-4 ${
                    paymentMethod === 'RAZORPAY'
                      ? 'border-primary bg-secondary/40'
                      : 'border-secondary-dark'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-primary">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'RAZORPAY'}
                      onChange={() => setPaymentMethod('RAZORPAY')}
                    />
                    <CreditCard className="h-4 w-4" />
                    Razorpay (UPI, Cards &amp; NetBanking — INR)
                  </div>
                  <p className="mt-1 text-xs text-charcoal/70">
                    Processed securely via Razorpay Standard Checkout. Server-verified signature.
                  </p>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-charcoal">
                  Delivery Instructions (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Gate code, leave with security, etc."
                  className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
                />
              </div>

              {pendingRazorpayOrderId ? (
                <button
                  type="button"
                  onClick={() => void openRazorpayCheckout(pendingRazorpayOrderId)}
                  className="w-full rounded-xl bg-accent py-3 text-sm font-semibold text-white hover:opacity-90"
                >
                  Retry Razorpay Payment
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!activeAddressId || !pricing || placeOrderMutation.isPending}
                  onClick={() => placeOrderMutation.mutate()}
                  className="w-full rounded-xl bg-primary py-3 text-sm font-semibold text-white hover:bg-primary-light disabled:opacity-50"
                >
                  {placeOrderMutation.isPending
                    ? 'Processing Order...'
                    : paymentMethod === 'RAZORPAY'
                      ? 'Proceed to Razorpay Payment'
                      : 'Confirm & Place COD Order'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Backend-Authoritative Order Summary */}
        <aside className="rounded-2xl border border-secondary-dark bg-white p-6 h-fit space-y-3">
          <h2 className="text-lg font-bold text-primary">Order Summary</h2>
          {pricing ? (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-charcoal/70">Subtotal</span>
                <span>${pricing.subtotal.toFixed(2)}</span>
              </div>
              {pricing.itemDiscountTotal > 0 && (
                <div className="flex justify-between text-accent">
                  <span>Item Discounts</span>
                  <span>-${pricing.itemDiscountTotal.toFixed(2)}</span>
                </div>
              )}
              {pricing.couponDiscountTotal > 0 && (
                <div className="flex justify-between text-accent">
                  <span>Coupon ({pricing.appliedCouponCode})</span>
                  <span>-${pricing.couponDiscountTotal.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-charcoal/70">Estimated Tax (8%)</span>
                <span>${pricing.taxTotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-charcoal/70">{pricing.shippingQuote.label}</span>
                <span>
                  {pricing.shippingTotal === 0 ? 'FREE' : `$${pricing.shippingTotal.toFixed(2)}`}
                </span>
              </div>
              <div className="flex justify-between border-t border-secondary-dark pt-3 text-base font-bold text-primary">
                <span>Total Payable</span>
                <span>${pricing.grandTotal.toFixed(2)}</span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-charcoal/60">Calculating backend totals...</p>
          )}
        </aside>
      </div>
    </div>
  );
}
export default CheckoutPage;
