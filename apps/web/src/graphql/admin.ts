export const GET_ADMIN_OVERVIEW = /* GraphQL */ `
  query AdminOverview($granularity: AnalyticsGranularity = MONTH, $dateFrom: String, $dateTo: String) {
    adminDashboardOverview(dateFrom: $dateFrom, dateTo: $dateTo) {
      totalRevenue
      totalOrders
      pendingOrders
      totalCustomers
      totalSellers
      approvedSellers
      pendingSellerApplications
      totalProducts
      activePetListings
      totalLivePetSalesCount
      totalLivePetSalesAmount
      lowStockProducts
      pendingWelfareReviews
    }
    adminRevenueAnalytics(granularity: $granularity, dateFrom: $dateFrom, dateTo: $dateTo) {
      period
      revenue
      orders
      commissions
      sellerEarnings
    }
    adminStatusDistributions {
      orderStatuses {
        status
        count
      }
      paymentStatuses {
        status
        count
      }
    }
    adminCatalogPerformance {
      topProducts {
        id
        name
        sku
        soldCount
        estimatedRevenue
      }
      categorySales {
        category
        sales
        units
      }
      topSellers {
        id
        businessName
        totalSales
        orderCount
      }
    }
  }
`;

export const GET_ADMIN_CUSTOMERS = /* GraphQL */ `
  query AdminCustomers($search: String, $status: String, $page: Int = 1) {
    adminCustomers(search: $search, status: $status, page: $page, pageSize: 15) {
      total
      page
      totalPages
      items {
        id
        email
        firstName
        lastName
        phone
        isActive
        isSuspended
        lastLoginAt
        createdAt
        totalOrders
        totalSpending
      }
    }
  }
`;

export const SUSPEND_CUSTOMER = /* GraphQL */ `
  mutation SuspendCustomer($customerId: ID!, $reason: String!) {
    suspendCustomer(customerId: $customerId, reason: $reason)
  }
`;

export const REACTIVATE_CUSTOMER = /* GraphQL */ `
  mutation ReactivateCustomer($customerId: ID!) {
    reactivateCustomer(customerId: $customerId)
  }
`;

export const GET_ADMIN_INVENTORY = /* GraphQL */ `
  query AdminInventory($search: String, $lowStockOnly: Boolean, $outOfStockOnly: Boolean) {
    adminInventory(search: $search, lowStockOnly: $lowStockOnly, outOfStockOnly: $outOfStockOnly) {
      id
      variantId
      sku
      productName
      variantName
      categoryName
      sellerName
      quantity
      lowStockThreshold
      isLowStock
    }
    adminLowStockAlerts {
      id
      variantId
      threshold
      currentQuantity
      status
      createdAt
    }
  }
`;

export const ADJUST_INVENTORY = /* GraphQL */ `
  mutation AdjustInventory($variantId: ID!, $quantityDelta: Int!, $note: String!) {
    adjustInventory(variantId: $variantId, quantityDelta: $quantityDelta, note: $note)
  }
`;

export const ACKNOWLEDGE_ALERT = /* GraphQL */ `
  mutation AcknowledgeLowStockAlert($alertId: ID!) {
    acknowledgeLowStockAlert(alertId: $alertId) {
      id
      status
    }
  }
`;

export const GET_ADMIN_FINANCIAL = /* GraphQL */ `
  query AdminFinancial {
    adminFinancialSummary {
      grossProductSales
      discounts
      shippingRevenue
      taxCollected
      refunds
      platformCommissions
      sellerPayableBalance
      paidSellerPayouts
      pendingPayouts
    }
    adminPayments {
      id
      provider
      status
      amount
      orderNumber
      customerEmail
      createdAt
    }
    adminCommissions {
      id
      sellerId
      sellerName
      commissionRate
      commissionAmount
      netEarnings
      isEligible
      payoutId
      createdAt
    }
    adminPayouts {
      id
      sellerId
      sellerName
      amount
      status
      reference
      createdAt
    }
  }
`;

export const RELEASE_PAYOUT = /* GraphQL */ `
  mutation ReleaseSellerPayout($sellerId: ID!, $reference: String) {
    releaseSellerPayout(sellerId: $sellerId, reference: $reference) {
      id
      amount
      status
      reference
    }
  }
`;

export const EXPORT_CSV = /* GraphQL */ `
  query AdminExportCsv($reportType: CsvReportType!, $dateFrom: String, $dateTo: String) {
    adminExportCsv(reportType: $reportType, dateFrom: $dateFrom, dateTo: $dateTo)
  }
`;

export const GET_AUDIT_LOGS = /* GraphQL */ `
  query AdminAuditLogs($action: String, $page: Int = 1) {
    adminAuditLogs(action: $action, page: $page, pageSize: 25) {
      total
      page
      totalPages
      items {
        id
        action
        entityType
        entityId
        actorEmail
        metadataJson
        createdAt
      }
    }
  }
`;

export const GET_PLATFORM_SETTINGS = /* GraphQL */ `
  query AdminPlatformSettings {
    adminPlatformSettings {
      platformName
      currency
      taxRatePercent
      freeShippingThreshold
      standardShippingFee
      expressShippingFee
      defaultCommissionPercent
      defaultLowStockThreshold
    }
  }
`;

export const UPDATE_PLATFORM_SETTINGS = /* GraphQL */ `
  mutation UpdatePlatformSettings($input: PlatformSettingsInput!) {
    updatePlatformSettings(input: $input) {
      platformName
    }
  }
`;

export const GET_ADMIN_REVIEWS = /* GraphQL */ `
  query AdminReviews($status: String) {
    adminReviews(status: $status) {
      id
      productName
      userEmail
      rating
      title
      comment
      status
      createdAt
    }
  }
`;

export const MODERATE_REVIEW = /* GraphQL */ `
  mutation ModerateReview($reviewId: ID!, $status: String!) {
    moderateReview(reviewId: $reviewId, status: $status)
  }
`;
