import { useAuthStore } from '../stores/authStore';

const GRAPHQL_URL = import.meta.env.VITE_GRAPHQL_URL ?? '/graphql';
const GUEST_CART_KEY = 'petshop_guest_cart_id';

export function getOrCreateGuestCartId(): string {
  if (typeof window === 'undefined') {
    return '00000000-0000-4000-8000-000000000000';
  }
  let id = window.localStorage.getItem(GUEST_CART_KEY);
  if (!id) {
    id = crypto.randomUUID();
    window.localStorage.setItem(GUEST_CART_KEY, id);
  }
  return id;
}

export function clearGuestCartId(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(GUEST_CART_KEY);
  }
}

export class GraphQLRequestError extends Error {
  public readonly code: string;

  constructor(message: string, code = 'GRAPHQL_ERROR') {
    super(message);
    this.code = code;
  }
}

export async function graphqlRequest<TData>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<TData> {
  const token = useAuthStore.getState().accessToken;
  const guestId = getOrCreateGuestCartId();

  const response = await fetch(GRAPHQL_URL, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'x-guest-cart-id': guestId,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });

  const json = (await response.json()) as {
    data?: TData;
    errors?: Array<{ message: string; extensions?: { code?: string } }>;
  };

  if (json.errors && json.errors.length > 0) {
    const first = json.errors[0]!;
    throw new GraphQLRequestError(first.message, first.extensions?.code ?? 'GRAPHQL_ERROR');
  }

  if (!json.data) {
    throw new GraphQLRequestError('No data returned from GraphQL API');
  }

  return json.data;
}
