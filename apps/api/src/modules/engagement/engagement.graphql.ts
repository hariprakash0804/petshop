import { requireAuth } from '../../common/rbac';
import { messagingService } from '../messaging/messaging.service';
import { notificationService } from '../notifications/notification.service';
import { bannerService } from '../promotions/banner.service';
import { reviewService } from '../reviews/review.service';
import { supportService } from '../support/support.service';
import type { GraphQLContext } from '../../app';

export const engagementTypeDefs = /* GraphQL */ `
  type ProductReviewItem {
    id: ID!
    productId: ID!
    rating: Int!
    title: String
    comment: String!
    imageUrls: [String!]!
    isVerifiedPurchase: Boolean!
    authorName: String!
    status: String!
    createdAt: String!
  }

  type RatingSummary {
    averageRating: Float!
    totalCount: Int!
    verifiedCount: Int!
    fiveStar: Int!
    fourStar: Int!
    threeStar: Int!
    twoStar: Int!
    oneStar: Int!
  }

  type ProductReviewsResponse {
    items: [ProductReviewItem!]!
    summary: RatingSummary!
  }

  type MyReviewItem {
    id: ID!
    productId: ID!
    productName: String!
    productSlug: String!
    rating: Int!
    title: String
    comment: String!
    isVerifiedPurchase: Boolean!
    status: String!
    createdAt: String!
  }

  type NotificationItem {
    id: ID!
    type: String!
    title: String!
    message: String!
    linkUrl: String
    readAt: String
    createdAt: String!
  }

  type PaginatedNotifications {
    items: [NotificationItem!]!
    total: Int!
    unreadCount: Int!
    page: Int!
    totalPages: Int!
  }

  type NotificationPreferences {
    orderUpdates: Boolean!
    promotional: Boolean!
    emailEnabled: Boolean!
    inAppEnabled: Boolean!
    securityAlerts: Boolean!
  }

  type ChatMessage {
    id: ID!
    senderId: ID!
    senderName: String!
    body: String!
    createdAt: String!
  }

  type ConversationSummary {
    id: ID!
    contextType: String!
    contextId: String
    status: String!
    lastMessage: String
    updatedAt: String!
  }

  type ConversationDetail {
    id: ID!
    contextType: String!
    contextId: String
    status: String!
    messages: [ChatMessage!]!
  }

  type SupportTicketMessage {
    id: ID!
    senderId: ID!
    body: String!
    isInternalNote: Boolean!
    createdAt: String!
  }

  type SupportTicket {
    id: ID!
    ticketNumber: String!
    category: String!
    priority: String!
    status: String!
    subject: String!
    description: String!
    createdAt: String!
    messages: [SupportTicketMessage!]
  }

  type PromotionalBanner {
    id: ID!
    title: String!
    subtitle: String
    imageUrl: String!
    mobileImageUrl: String
    ctaText: String
    linkUrl: String
    placement: String!
    sortOrder: Int!
    isActive: Boolean!
    startsAt: String
    endsAt: String
  }

  type BannerStats {
    bannerId: ID!
    impressions: Int!
    clicks: Int!
    ctr: Float!
  }

  input CreateReviewInput {
    productId: ID!
    rating: Int!
    title: String
    comment: String!
    imageUrls: [String!]
  }

  input UpdateReviewInput {
    rating: Int
    title: String
    comment: String
  }

  input NotificationPreferencesInput {
    orderUpdates: Boolean
    promotional: Boolean
    emailEnabled: Boolean
    inAppEnabled: Boolean
  }

  input SendMessageInput {
    conversationId: ID
    recipientUserId: ID
    contextType: String = "PRODUCT"
    contextId: String
    body: String!
  }

  input CreateSupportTicketInput {
    category: String!
    subject: String!
    description: String!
    attachmentUrls: [String!]
  }

  input CreateBannerInput {
    title: String!
    subtitle: String
    imageUrl: String!
    mobileImageUrl: String
    ctaText: String
    linkUrl: String
    placement: String = "HOME_HERO"
    sortOrder: Int = 0
    isActive: Boolean = true
    startsAt: String
    endsAt: String
  }

  extend type Query {
    productReviews(productId: ID!, rating: Int, sort: String = "NEWEST"): ProductReviewsResponse!
    myReviews: [MyReviewItem!]!
    myNotifications(type: String, page: Int = 1, pageSize: Int = 20): PaginatedNotifications!
    unreadNotificationCount: Int!
    myNotificationPreferences: NotificationPreferences!
    myConversations: [ConversationSummary!]!
    conversation(id: ID!): ConversationDetail!
    mySupportTickets: [SupportTicket!]!
    supportTicket(id: ID!): SupportTicket!
    adminSupportTickets(status: String): [SupportTicket!]!
    activePromotionalBanners(placement: String): [PromotionalBanner!]!
    adminPromotionalBanners: [PromotionalBanner!]!
    bannerStats(bannerId: ID!): BannerStats!
  }

  extend type Mutation {
    createReview(input: CreateReviewInput!): ProductReviewItem!
    updateReview(id: ID!, input: UpdateReviewInput!): ProductReviewItem!
    deleteReview(id: ID!): Boolean!
    reportReview(reviewId: ID!, reason: String!): Boolean!
    markNotificationRead(id: ID!): NotificationItem!
    markAllNotificationsRead: Boolean!
    deleteNotification(id: ID!): Boolean!
    updateNotificationPreferences(input: NotificationPreferencesInput!): NotificationPreferences!
    sendMessage(input: SendMessageInput!): ChatMessage!
    markConversationRead(conversationId: ID!): Boolean!
    reportConversation(conversationId: ID!, reason: String!): Boolean!
    createSupportTicket(input: CreateSupportTicketInput!): SupportTicket!
    replyToSupportTicket(ticketId: ID!, body: String!, isInternalNote: Boolean = false): SupportTicketMessage!
    closeSupportTicket(ticketId: ID!): SupportTicket!
    assignSupportTicket(ticketId: ID!, assignedToId: ID!): SupportTicket!
    updateSupportTicketStatus(ticketId: ID!, status: String!, priority: String): SupportTicket!
    createPromotionalBanner(input: CreateBannerInput!): PromotionalBanner!
    updatePromotionalBanner(id: ID!, input: CreateBannerInput!): PromotionalBanner!
    archivePromotionalBanner(id: ID!): PromotionalBanner!
    recordBannerImpression(bannerId: ID!, dedupeKey: String): Boolean!
    recordBannerClick(bannerId: ID!, dedupeKey: String): Boolean!
  }
`;

export const engagementResolvers = {
  SupportTicket: {
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  SupportTicketMessage: {
    createdAt: (p: { createdAt: Date | string }) =>
      p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
  },

  PromotionalBanner: {
    startsAt: (p: { startsAt: Date | string | null }) =>
      p.startsAt instanceof Date ? p.startsAt.toISOString() : p.startsAt,
    endsAt: (p: { endsAt: Date | string | null }) =>
      p.endsAt instanceof Date ? p.endsAt.toISOString() : p.endsAt,
  },

  Query: {
    productReviews: async (
      _parent: unknown,
      args: { productId: string; rating?: number; sort?: 'NEWEST' | 'HIGHEST' | 'LOWEST' },
    ) => reviewService.listProductReviews(args.productId, args),

    myReviews: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return reviewService.getMyReviews(user.id);
    },

    myNotifications: async (
      _parent: unknown,
      args: { type?: string; page?: number; pageSize?: number },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return notificationService.listMyNotifications(user.id, args);
    },

    unreadNotificationCount: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return notificationService.getUnreadCount(user.id);
    },

    myNotificationPreferences: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return notificationService.getPreferences(user.id);
    },

    myConversations: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return messagingService.listMyConversations(user.id);
    },

    conversation: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return messagingService.getConversation(user, args.id);
    },

    mySupportTickets: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return supportService.listMyTickets(user.id);
    },

    supportTicket: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return supportService.getTicket(user, args.id);
    },

    adminSupportTickets: async (
      _parent: unknown,
      args: { status?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return supportService.adminListTickets(actor, args.status);
    },

    activePromotionalBanners: async (_parent: unknown, args: { placement?: string }) =>
      bannerService.listActiveBanners(args.placement),

    adminPromotionalBanners: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return bannerService.adminListBanners(actor);
    },

    bannerStats: async (_parent: unknown, args: { bannerId: string }, ctx: GraphQLContext) => {
      const actor = requireAuth(ctx.user);
      return bannerService.getBannerStats(actor, args.bannerId);
    },
  },

  Mutation: {
    createReview: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return reviewService.createReview(user.id, args.input);
    },

    updateReview: async (
      _parent: unknown,
      args: { id: string; input: unknown },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return reviewService.updateReview(user.id, args.id, args.input);
    },

    deleteReview: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return reviewService.deleteReview(user.id, args.id);
    },

    reportReview: async (
      _parent: unknown,
      args: { reviewId: string; reason: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      await reviewService.reportReview(user.id, args.reviewId, args.reason);
      return true;
    },

    markNotificationRead: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return notificationService.markRead(user.id, args.id);
    },

    markAllNotificationsRead: async (_parent: unknown, _args: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return notificationService.markAllRead(user.id);
    },

    deleteNotification: async (_parent: unknown, args: { id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return notificationService.deleteNotification(user.id, args.id);
    },

    updateNotificationPreferences: async (
      _parent: unknown,
      args: { input: Record<string, boolean> },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return notificationService.updatePreferences(user.id, args.input);
    },

    sendMessage: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return messagingService.sendMessage(user.id, args.input);
    },

    markConversationRead: async (
      _parent: unknown,
      args: { conversationId: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return messagingService.markConversationRead(user.id, args.conversationId);
    },

    reportConversation: async (
      _parent: unknown,
      args: { conversationId: string; reason: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return messagingService.reportConversation(user.id, args.conversationId, args.reason);
    },

    createSupportTicket: async (_parent: unknown, args: { input: unknown }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx.user);
      return supportService.createTicket(user.id, args.input);
    },

    replyToSupportTicket: async (
      _parent: unknown,
      args: { ticketId: string; body: string; isInternalNote?: boolean },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return supportService.replyToTicket(
        user,
        args.ticketId,
        args.body,
        args.isInternalNote ?? false,
      );
    },

    closeSupportTicket: async (
      _parent: unknown,
      args: { ticketId: string },
      ctx: GraphQLContext,
    ) => {
      const user = requireAuth(ctx.user);
      return supportService.closeTicket(user, args.ticketId);
    },

    assignSupportTicket: async (
      _parent: unknown,
      args: { ticketId: string; assignedToId: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return supportService.assignTicket(actor, args.ticketId, args.assignedToId);
    },

    updateSupportTicketStatus: async (
      _parent: unknown,
      args: { ticketId: string; status: string; priority?: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return supportService.updateTicketStatus(actor, args.ticketId, args.status, args.priority);
    },

    createPromotionalBanner: async (
      _parent: unknown,
      args: { input: unknown },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return bannerService.createBanner(actor, args.input);
    },

    updatePromotionalBanner: async (
      _parent: unknown,
      args: { id: string; input: unknown },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return bannerService.updateBanner(actor, args.id, args.input);
    },

    archivePromotionalBanner: async (
      _parent: unknown,
      args: { id: string },
      ctx: GraphQLContext,
    ) => {
      const actor = requireAuth(ctx.user);
      return bannerService.archiveBanner(actor, args.id);
    },

    recordBannerImpression: async (
      _parent: unknown,
      args: { bannerId: string; dedupeKey?: string },
    ) => bannerService.recordEvent(args.bannerId, 'IMPRESSION', args.dedupeKey),

    recordBannerClick: async (
      _parent: unknown,
      args: { bannerId: string; dedupeKey?: string },
    ) => bannerService.recordEvent(args.bannerId, 'CLICK', args.dedupeKey),
  },
};
