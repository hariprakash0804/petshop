export const GET_PRODUCT_REVIEWS = /* GraphQL */ `
  query ProductReviews($productId: ID!, $rating: Int, $sort: String = "NEWEST") {
    productReviews(productId: $productId, rating: $rating, sort: $sort) {
      summary {
        averageRating
        totalCount
        verifiedCount
        fiveStar
        fourStar
        threeStar
        twoStar
        oneStar
      }
      items {
        id
        rating
        title
        comment
        imageUrls
        isVerifiedPurchase
        authorName
        createdAt
      }
    }
  }
`;

export const CREATE_REVIEW = /* GraphQL */ `
  mutation CreateReview($input: CreateReviewInput!) {
    createReview(input: $input) {
      id
      rating
      isVerifiedPurchase
      status
    }
  }
`;

export const REPORT_REVIEW = /* GraphQL */ `
  mutation ReportReview($reviewId: ID!, $reason: String!) {
    reportReview(reviewId: $reviewId, reason: $reason)
  }
`;

export const GET_MY_NOTIFICATIONS = /* GraphQL */ `
  query MyNotifications($type: String, $page: Int = 1) {
    myNotifications(type: $type, page: $page, pageSize: 20) {
      total
      unreadCount
      items {
        id
        type
        title
        message
        linkUrl
        readAt
        createdAt
      }
    }
  }
`;

export const MARK_NOTIFICATION_READ = /* GraphQL */ `
  mutation MarkNotificationRead($id: ID!) {
    markNotificationRead(id: $id) {
      id
      readAt
    }
  }
`;

export const MARK_ALL_READ = /* GraphQL */ `
  mutation MarkAllNotificationsRead {
    markAllNotificationsRead
  }
`;

export const GET_NOTIFICATION_PREFS = /* GraphQL */ `
  query MyNotificationPreferences {
    myNotificationPreferences {
      orderUpdates
      promotional
      emailEnabled
      inAppEnabled
      securityAlerts
    }
  }
`;

export const UPDATE_NOTIFICATION_PREFS = /* GraphQL */ `
  mutation UpdateNotificationPreferences($input: NotificationPreferencesInput!) {
    updateNotificationPreferences(input: $input) {
      orderUpdates
      promotional
      emailEnabled
      inAppEnabled
      securityAlerts
    }
  }
`;

export const GET_CONVERSATIONS = /* GraphQL */ `
  query MyConversations {
    myConversations {
      id
      contextType
      contextId
      status
      lastMessage
      updatedAt
    }
  }
`;

export const GET_CONVERSATION = /* GraphQL */ `
  query Conversation($id: ID!) {
    conversation(id: $id) {
      id
      contextType
      status
      messages {
        id
        senderId
        senderName
        body
        createdAt
      }
    }
  }
`;

export const SEND_MESSAGE = /* GraphQL */ `
  mutation SendMessage($input: SendMessageInput!) {
    sendMessage(input: $input) {
      id
      body
      createdAt
    }
  }
`;

export const GET_MY_TICKETS = /* GraphQL */ `
  query MySupportTickets {
    mySupportTickets {
      id
      ticketNumber
      category
      priority
      status
      subject
      createdAt
    }
  }
`;

export const GET_TICKET = /* GraphQL */ `
  query SupportTicket($id: ID!) {
    supportTicket(id: $id) {
      id
      ticketNumber
      category
      priority
      status
      subject
      description
      messages {
        id
        senderId
        body
        isInternalNote
        createdAt
      }
    }
  }
`;

export const CREATE_SUPPORT_TICKET = /* GraphQL */ `
  mutation CreateSupportTicket($input: CreateSupportTicketInput!) {
    createSupportTicket(input: $input) {
      id
      ticketNumber
      status
    }
  }
`;

export const REPLY_SUPPORT_TICKET = /* GraphQL */ `
  mutation ReplyToSupportTicket($ticketId: ID!, $body: String!, $isInternalNote: Boolean = false) {
    replyToSupportTicket(ticketId: $ticketId, body: $body, isInternalNote: $isInternalNote) {
      id
      body
    }
  }
`;

export const ADMIN_SUPPORT_TICKETS = /* GraphQL */ `
  query AdminSupportTickets {
    adminSupportTickets {
      id
      ticketNumber
      category
      priority
      status
      subject
      createdAt
    }
  }
`;

export const ADMIN_BANNERS = /* GraphQL */ `
  query AdminPromotionalBanners {
    adminPromotionalBanners {
      id
      title
      subtitle
      imageUrl
      linkUrl
      placement
      isActive
    }
  }
`;

export const CREATE_BANNER = /* GraphQL */ `
  mutation CreatePromotionalBanner($input: CreateBannerInput!) {
    createPromotionalBanner(input: $input) {
      id
      title
    }
  }
`;
