import { requireAuth } from '../../common/rbac';
import { accountService } from './account.service';
import type { GraphQLContext } from '../../app';

export const accountTypeDefs = /* GraphQL */ `
  type CustomerProfile {
    id: ID!
    email: String!
    firstName: String!
    lastName: String!
    phone: String
    avatarUrl: String
    emailVerified: Boolean!
    createdAt: String!
  }

  type Address {
    id: ID!
    label: String
    addressType: String!
    recipient: String!
    phone: String!
    streetLine1: String!
    streetLine2: String
    city: String!
    state: String!
    postalCode: String!
    country: String!
    isDefault: Boolean!
    createdAt: String!
  }

  type OrderSummary {
    id: ID!
    orderNumber: String!
    status: String!
    grandTotal: Float!
    createdAt: String!
  }

  input UpdateProfileInput {
    firstName: String!
    lastName: String!
    phone: String
    avatarUrl: String
  }

  input AddressInput {
    label: String
    addressType: String = "HOME"
    recipient: String!
    phone: String!
    streetLine1: String!
    streetLine2: String
    city: String!
    state: String!
    postalCode: String!
    country: String = "IN"
    isDefault: Boolean = false
  }

  input UpdateAddressInput {
    label: String
    addressType: String
    recipient: String
    phone: String
    streetLine1: String
    streetLine2: String
    city: String
    state: String
    postalCode: String
    country: String
    isDefault: Boolean
  }

  extend type Query {
    myProfile: CustomerProfile!
    myAddresses: [Address!]!
  }

  extend type Mutation {
    updateProfile(input: UpdateProfileInput!): CustomerProfile!
    createAddress(input: AddressInput!): Address!
    updateAddress(id: ID!, input: UpdateAddressInput!): Address!
    deleteAddress(id: ID!): Boolean!
    setDefaultAddress(id: ID!): Address!
    subscribeNewsletter(email: String!): Boolean!
  }
`;

export const accountResolvers = {
  Address: {
    createdAt: (parent: { createdAt: Date | string }) =>
      parent.createdAt instanceof Date ? parent.createdAt.toISOString() : parent.createdAt,
  },

  OrderSummary: {
    grandTotal: (parent: { grandTotal: unknown }) => Number(parent.grandTotal),
    createdAt: (parent: { createdAt: Date | string }) =>
      parent.createdAt instanceof Date ? parent.createdAt.toISOString() : parent.createdAt,
  },

  Query: {
    myProfile: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return accountService.getMyProfile(user.id);
    },

    myAddresses: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return accountService.listAddresses(user.id);
    },
  },

  Mutation: {
    updateProfile: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return accountService.updateProfile(user.id, args.input);
    },

    createAddress: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return accountService.createAddress(user.id, args.input);
    },

    updateAddress: async (
      _parent: unknown,
      args: { id: string; input: unknown },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return accountService.updateAddress(user.id, args.id, args.input);
    },

    deleteAddress: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return accountService.deleteAddress(user.id, args.id);
    },

    setDefaultAddress: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return accountService.setDefaultAddress(user.id, args.id);
    },

    subscribeNewsletter: async (_parent: unknown, args: { email: string }) => {
      return accountService.subscribeNewsletter(args.email);
    },
  },
};
