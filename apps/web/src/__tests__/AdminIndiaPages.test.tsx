import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AdminTaxPage, AdminShippingZonesPage } from '../pages/admin/AdminTaxAndShippingPage';
import * as gqlClient from '../services/graphqlClient';

function wrap(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Phase 9.8.1 Admin Tax & Shipping Zones UI', () => {
  it('renders CA review warning and tax category list on AdminTaxPage', async () => {
    vi.spyOn(gqlClient, 'graphqlRequest').mockResolvedValueOnce({
      taxCategories: [
        {
          id: 'cat-1',
          code: 'PET_FOOD_18',
          name: 'Pet Food 18%',
          hsnCode: '2309',
          description: 'Standard pet nutrition',
          isActive: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          rules: [
            {
              id: 'rule-1',
              version: 1,
              cgstPercent: 9,
              sgstPercent: 9,
              igstPercent: 18,
              isInclusive: false,
              effectiveFrom: '2026-01-01T00:00:00.000Z',
              effectiveTo: null,
              isActive: true,
              createdAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        },
      ],
    });

    wrap(<AdminTaxPage />);
    expect(screen.getByText(/Chartered Accountant Review Required/i)).toBeInTheDocument();
    expect(await screen.findByText('Pet Food 18%')).toBeInTheDocument();
    expect(screen.getByText('HSN: 2309')).toBeInTheDocument();
    expect(screen.getByText('v1')).toBeInTheDocument();
  });

  it('detects conflicting PIN prefixes on AdminShippingZonesPage and displays errors cleanly', async () => {
    vi.spyOn(gqlClient, 'graphqlRequest').mockResolvedValueOnce({
      shippingZones: [
        {
          id: 'z1',
          name: 'Chennai North',
          state: 'Tamil Nadu',
          pinPrefixes: ['600'],
          isServiceable: true,
          codAllowed: true,
          baseFee: 40,
          freeShippingThreshold: 499,
          handlingFee: 0,
          perKgFee: 10,
          estimatedDays: '1-2 days',
          isActive: true,
        },
        {
          id: 'z2',
          name: 'Chennai Express',
          state: 'Tamil Nadu',
          pinPrefixes: ['600'],
          isServiceable: true,
          codAllowed: false,
          baseFee: 80,
          freeShippingThreshold: 999,
          handlingFee: 0,
          perKgFee: 20,
          estimatedDays: 'Same day',
          isActive: true,
        },
      ],
    });

    wrap(<AdminShippingZonesPage />);
    expect(await screen.findByText(/Conflicting PIN-Code Prefixes Detected/i)).toBeInTheDocument();
    expect(screen.getByText(/Chennai North & Chennai Express/i)).toBeInTheDocument();
  });
});
