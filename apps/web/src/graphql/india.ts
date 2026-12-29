export const GET_TAX_CATEGORIES = /* GraphQL */ `
  query GetTaxCategories {
    taxCategories {
      id
      code
      name
      hsnCode
      description
      isActive
      createdAt
      updatedAt
      rules {
        id
        version
        cgstPercent
        sgstPercent
        igstPercent
        isInclusive
        effectiveFrom
        effectiveTo
        isActive
        createdAt
      }
    }
  }
`;

export const CREATE_TAX_CATEGORY = /* GraphQL */ `
  mutation CreateTaxCategory($input: CreateTaxCategoryInput!) {
    createTaxCategory(input: $input) {
      id
      code
      name
      hsnCode
      description
      isActive
      createdAt
      updatedAt
    }
  }
`;

export const UPDATE_TAX_CATEGORY = /* GraphQL */ `
  mutation UpdateTaxCategory($id: ID!, $input: UpdateTaxCategoryInput!) {
    updateTaxCategory(id: $id, input: $input) {
      id
      code
      name
      hsnCode
      description
      isActive
      updatedAt
    }
  }
`;

export const CREATE_TAX_RULE_VERSION = /* GraphQL */ `
  mutation CreateTaxRuleVersion($input: CreateTaxRuleInput!) {
    createTaxRuleVersion(input: $input) {
      id
      version
      cgstPercent
      sgstPercent
      igstPercent
      isInclusive
      effectiveFrom
      effectiveTo
      isActive
      createdAt
    }
  }
`;

export const GET_SHIPPING_ZONES = /* GraphQL */ `
  query GetShippingZones {
    shippingZones {
      id
      name
      state
      pinPrefixes
      isServiceable
      codAllowed
      baseFee
      freeShippingThreshold
      handlingFee
      perKgFee
      estimatedDays
      isActive
    }
  }
`;

export const UPSERT_SHIPPING_ZONE = /* GraphQL */ `
  mutation UpsertShippingZone($input: UpsertShippingZoneInput!) {
    upsertShippingZone(input: $input) {
      id
      name
      state
      pinPrefixes
      isServiceable
      codAllowed
      baseFee
      freeShippingThreshold
      handlingFee
      perKgFee
      estimatedDays
      isActive
    }
  }
`;

export const PREVIEW_PIN_SHIPPING = /* GraphQL */ `
  query PreviewPinShipping($postalCode: String!, $method: ShippingMethod = STANDARD, $netSubtotal: Float = 300, $totalWeightGrams: Int = 500) {
    previewPinShipping(postalCode: $postalCode, method: $method, netSubtotal: $netSubtotal, totalWeightGrams: $totalWeightGrams) {
      method
      label
      fee
      handlingFee
      codAllowed
      zoneName
      estimatedDays
    }
  }
`;
