export const PET_LISTING_FIELDS = /* GraphQL */ `
  fragment PetListingFields on LivePetListing {
    id
    sellerId
    petName
    slug
    species
    breed
    gender
    ageWeeks
    description
    imageUrls
    videoUrl
    healthStatus
    veterinaryCertificateRef
    microchipId
    locationCity
    locationState
    askingPrice
    status
    createdAt
    seller {
      id
      businessName
      sellerType
      city
      state
      status
      canSellLivePets
      certificateNumber
      certificateAuthority
    }
    healthRecords {
      id
      vetName
      clinicName
      checkupDate
      summary
      dewormed
    }
    vaccinationRecords {
      id
      vaccineName
      doseNumber
      administered
      nextDueDate
    }
  }
`;

export const GET_PET_LISTINGS = /* GraphQL */ `
  ${PET_LISTING_FIELDS}
  query GetPetListings($filter: PetListingFilterInput, $page: Int = 1, $pageSize: Int = 12) {
    petListings(filter: $filter, page: $page, pageSize: $pageSize) {
      total
      page
      totalPages
      items {
        ...PetListingFields
      }
    }
  }
`;

export const GET_PET_LISTING = /* GraphQL */ `
  ${PET_LISTING_FIELDS}
  query GetPetListing($slug: String!) {
    petListing(slug: $slug) {
      ...PetListingFields
    }
  }
`;

export const SUBMIT_PET_ENQUIRY = /* GraphQL */ `
  mutation SubmitPetEnquiry($input: SubmitPetEnquiryInput!) {
    submitPetEnquiry(input: $input) {
      id
      createdAt
    }
  }
`;

export const CREATE_PET_PURCHASE_REQUEST = /* GraphQL */ `
  mutation CreatePetPurchaseRequest($input: CreatePetPurchaseRequestInput!) {
    createPetPurchaseRequest(input: $input) {
      id
      status
    }
  }
`;

export const REPORT_PET_LISTING = /* GraphQL */ `
  mutation ReportPetListing($input: ReportPetListingInput!) {
    reportPetListing(input: $input) {
      id
      status
    }
  }
`;

export const REGISTER_SELLER = /* GraphQL */ `
  mutation RegisterSeller($input: RegisterSellerInput!) {
    registerSeller(input: $input) {
      id
      businessName
      status
    }
  }
`;

export const GET_SELLER_DASHBOARD = /* GraphQL */ `
  ${PET_LISTING_FIELDS}
  query GetSellerDashboard {
    sellerProfile {
      id
      sellerName
      businessName
      sellerType
      city
      state
      status
      canSellProducts
      canSellLivePets
      certificateNumber
      certificateAuthority
      certificateExpiryDate
      documents {
        id
        documentType
        documentNumber
        issuingAuthority
        expiryDate
        verifiedAt
      }
    }
    mySellerListings {
      ...PetListingFields
    }
    mySellerOrders {
      id
      orderId
      status
      grossAmount
      commissionAmount
      netSellerEarnings
      createdAt
    }
    mySellerEarnings {
      totalGross
      totalCommission
      totalNetEarnings
      eligibleForPayout
      pendingFulfillment
      payouts {
        id
        amount
        status
        reference
        createdAt
      }
    }
    mySellerPurchaseRequests {
      id
      suitabilityNotes
      proposedHandoverCity
      status
      listing {
        id
        petName
        breed
      }
    }
  }
`;

export const CREATE_PET_LISTING = /* GraphQL */ `
  mutation CreatePetListing($input: CreatePetListingInput!) {
    createPetListing(input: $input) {
      id
      slug
      status
    }
  }
`;

export const SUBMIT_PET_LISTING = /* GraphQL */ `
  mutation SubmitPetListing($id: ID!) {
    submitPetListing(id: $id) {
      id
      status
    }
  }
`;

export const UPDATE_PET_PURCHASE_REQUEST = /* GraphQL */ `
  mutation UpdatePetPurchaseRequest($id: ID!, $input: UpdatePetPurchaseRequestInput!) {
    updatePetPurchaseRequest(id: $id, input: $input) {
      id
      status
    }
  }
`;

export const CONFIRM_PET_HANDOVER = /* GraphQL */ `
  mutation ConfirmPetHandover($purchaseRequestId: ID!, $handoverNotes: String) {
    confirmPetHandover(purchaseRequestId: $purchaseRequestId, handoverNotes: $handoverNotes) {
      id
      status
    }
  }
`;

export const ADMIN_MARKETPLACE_DATA = /* GraphQL */ `
  ${PET_LISTING_FIELDS}
  query AdminMarketplaceData {
    adminSellers {
      id
      sellerName
      businessName
      sellerType
      city
      state
      status
      canSellProducts
      canSellLivePets
      certificateNumber
      certificateAuthority
      certificateExpiryDate
    }
    adminPetListings {
      ...PetListingFields
    }
  }
`;

export const VERIFY_SELLER = /* GraphQL */ `
  mutation VerifySeller($sellerId: ID!, $productsApproved: Boolean, $livePetsApproved: Boolean, $notes: String) {
    verifySeller(sellerId: $sellerId, productsApproved: $productsApproved, livePetsApproved: $livePetsApproved, notes: $notes) {
      id
      status
      canSellProducts
      canSellLivePets
    }
  }
`;

export const SUSPEND_SELLER = /* GraphQL */ `
  mutation SuspendSeller($sellerId: ID!, $reason: String!) {
    suspendSeller(sellerId: $sellerId, reason: $reason) {
      id
      status
    }
  }
`;

export const APPROVE_PET_LISTING = /* GraphQL */ `
  mutation ApprovePetListing($id: ID!, $notes: String) {
    approvePetListing(id: $id, notes: $notes) {
      id
      status
    }
  }
`;

export const REJECT_PET_LISTING = /* GraphQL */ `
  mutation RejectPetListing($id: ID!, $reason: String!) {
    rejectPetListing(id: $id, reason: $reason) {
      id
      status
    }
  }
`;
