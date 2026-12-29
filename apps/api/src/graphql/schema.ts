import { authTypeDefs, authResolvers } from '../modules/auth/auth.graphql';
import { categoryTypeDefs, categoryResolvers } from '../modules/categories/category.graphql';
import { brandTypeDefs, brandResolvers } from '../modules/brands/brand.graphql';
import { productTypeDefs, productResolvers } from '../modules/products/product.graphql';
import { cartTypeDefs, cartResolvers } from '../modules/cart/cart.graphql';
import { wishlistTypeDefs, wishlistResolvers } from '../modules/wishlist/wishlist.graphql';
import { accountTypeDefs, accountResolvers } from '../modules/users/account.graphql';
import { couponTypeDefs, couponResolvers } from '../modules/coupons/coupon.graphql';
import { orderTypeDefs, orderResolvers } from '../modules/orders/order.graphql';
import { sellerTypeDefs, sellerResolvers } from '../modules/sellers/seller.graphql';
import { petTypeDefs, petResolvers } from '../modules/pets/pet.graphql';
import { adminTypeDefs, adminResolvers } from '../modules/admin/admin.graphql';
import { engagementTypeDefs, engagementResolvers } from '../modules/engagement/engagement.graphql';
import { indiaBusinessTypeDefs, indiaBusinessResolvers } from '../modules/india/india-business.graphql';
import { monitoringTypeDefs, monitoringResolvers } from '../modules/monitoring/monitoring.graphql';

const baseTypeDefs = /* GraphQL */ `
  type HealthStatus {
    status: String!
    service: String!
    timestamp: String!
  }

  type Query {
    health: HealthStatus!
  }

  type Mutation {
    _empty: String
  }
`;

const baseResolvers = {
  Query: {
    health: () => ({
      status: 'ok',
      service: 'petshop-api',
      timestamp: new Date().toISOString(),
    }),
  },
};

export const typeDefs = [
  baseTypeDefs,
  authTypeDefs,
  categoryTypeDefs,
  brandTypeDefs,
  productTypeDefs,
  cartTypeDefs,
  wishlistTypeDefs,
  accountTypeDefs,
  couponTypeDefs,
  orderTypeDefs,
  sellerTypeDefs,
  petTypeDefs,
  adminTypeDefs,
  engagementTypeDefs,
  indiaBusinessTypeDefs,
  monitoringTypeDefs,
];

export const resolvers = {
  Category: categoryResolvers.Category,
  Brand: brandResolvers.Brand,
  Product: productResolvers.Product,
  ProductVariant: productResolvers.ProductVariant,
  WishlistItem: wishlistResolvers.WishlistItem,
  Address: accountResolvers.Address,
  Coupon: couponResolvers.Coupon,
  Order: orderResolvers.Order,
  OrderItem: orderResolvers.OrderItem,
  OrderStatusHistory: orderResolvers.OrderStatusHistory,
  Payment: orderResolvers.Payment,
  PaymentTransaction: orderResolvers.PaymentTransaction,
  ReturnRequest: orderResolvers.ReturnRequest,
  SellerProfile: sellerResolvers.SellerProfile,
  SellerDocument: sellerResolvers.SellerDocument,
  SellerOrder: sellerResolvers.SellerOrder,
  SellerOrderItem: sellerResolvers.SellerOrderItem,
  SellerPayout: sellerResolvers.SellerPayout,
  LivePetListing: petResolvers.LivePetListing,
  PetHealthRecord: petResolvers.PetHealthRecord,
  PetVaccinationRecord: petResolvers.PetVaccinationRecord,
  PetEnquiry: petResolvers.PetEnquiry,
  PetHandover: petResolvers.PetHandover,
  PetPurchaseRequest: petResolvers.PetPurchaseRequest,
  PetWelfareReport: petResolvers.PetWelfareReport,
  LowStockAlert: adminResolvers.LowStockAlert,
  SupportTicket: engagementResolvers.SupportTicket,
  SupportTicketMessage: engagementResolvers.SupportTicketMessage,
  PromotionalBanner: engagementResolvers.PromotionalBanner,
  Query: {
    ...baseResolvers.Query,
    ...authResolvers.Query,
    ...categoryResolvers.Query,
    ...brandResolvers.Query,
    ...productResolvers.Query,
    ...cartResolvers.Query,
    ...wishlistResolvers.Query,
    ...accountResolvers.Query,
    ...couponResolvers.Query,
    ...orderResolvers.Query,
    ...sellerResolvers.Query,
    ...petResolvers.Query,
    ...adminResolvers.Query,
    ...engagementResolvers.Query,
    ...indiaBusinessResolvers.Query,
    ...monitoringResolvers.Query,
  },
  Mutation: {
    ...authResolvers.Mutation,
    ...categoryResolvers.Mutation,
    ...brandResolvers.Mutation,
    ...productResolvers.Mutation,
    ...cartResolvers.Mutation,
    ...wishlistResolvers.Mutation,
    ...accountResolvers.Mutation,
    ...couponResolvers.Mutation,
    ...orderResolvers.Mutation,
    ...sellerResolvers.Mutation,
    ...petResolvers.Mutation,
    ...adminResolvers.Mutation,
    ...engagementResolvers.Mutation,
    ...indiaBusinessResolvers.Mutation,
    ...monitoringResolvers.Mutation,
  },
};
