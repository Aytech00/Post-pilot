/** @format */

import { relations } from "drizzle-orm";
import { boolean, jsonb, pgEnum, text, timestamp,varchar, uniqueIndex } from "drizzle-orm/pg-core";
import { pgTable } from "./table";
import { index } from "drizzle-orm/gel-core";
/** @format */


export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),

  emailVerified: boolean("email_verified")
    .$defaultFn(() => false)
    .notNull(),


  onboardingComplete: boolean("onboarding_complete")
    .$defaultFn(() => false)
    .notNull(),

  image: text("image"),

  createdAt: timestamp("created_at")
    .$defaultFn(() => new Date())
    .notNull(),

  updatedAt: timestamp("updated_at")
    .$defaultFn(() => new Date())
    .notNull(),
});


export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  activeOrganizationId: text("active_organization_id"),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").$defaultFn(
    () => /* @__PURE__ */ new Date()
  ),
  updatedAt: timestamp("updated_at").$defaultFn(
    () => /* @__PURE__ */ new Date()
  ),
});

export const organization = pgTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").unique(),
  logo: text("logo"),
  createdAt: timestamp("created_at").notNull(),
  metadata: text("metadata"),
});

export const organizationRelations = relations(organization, ({ many }) => ({
  members: many(member),
})); 

export type Organization = typeof organization.$inferSelect;

export const role = pgEnum("role", ["member", "admin", "owner"]);

export type Role = (typeof role.enumValues)[number];

export const member = pgTable("member", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  role: role("role").default("member").notNull(),
  createdAt: timestamp("created_at").notNull(),
});

export const memberRelations = relations(member, ({ one }) => ({
  organization: one(organization, {
    fields: [member.organizationId],
    references: [organization.id],
  }),
  user: one(user, {
    fields: [member.userId],
    references: [user.id],
  }),
}));

export type Member = typeof member.$inferSelect & {
  user: typeof user.$inferSelect;
};

export type User = typeof user.$inferSelect;

export const invitation = pgTable("invitation", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role"),
  status: text("status").default("pending").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  inviterId: text("inviter_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});


export const styleGuide = pgTable("style_guide", {
  id: text("id").primaryKey(), // if you use cuid/uuid, generate in app or use default in SQL
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" })
    .unique(), // 1 style guide per user

  tone: text("tone").notNull(),

  topics: jsonb("topics").$type<string[]>().notNull(),
  examples: jsonb("examples").$type<string[]>().notNull(),
  platforms: jsonb("platforms").$type<string[]>().notNull(),

  frequency: text("frequency").notNull(),
  customInstructions: text("custom_instructions"),

  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});


export const styleGuideRelations = relations(styleGuide, ({ one }) => ({
  user: one(user, {
    fields: [styleGuide.userId],
    references: [user.id],
  }),
}));



export const aiConfig = pgTable(
  "ai_config",
  {
    id: text("id").primaryKey(), 
    userId: text("user_id").notNull(),

    provider: varchar("provider", { length: 32 }).notNull(), 
    model: varchar("model", { length: 64                                                                                                                                                                                                                                                                                         }).notNull(), 

    baseUrl: text("base_url"), // optional
    encryptedApiKey: text("encrypted_api_key").notNull(),

    isActive: boolean("is_active").notNull().default(true),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (t) => ({
    userIdUnique: uniqueIndex("ai_config_user_id_unique").on(t.userId),
  })
);

export const queuePost = pgTable(
  "queue_post",
  {
    id: text("id").primaryKey(), 
    userId: text("user_id").notNull(),

    platform: varchar("platform", { length: 32 }).notNull(), 
    status: varchar("status", { length: 16 }).notNull().default("draft"), 
    content: text("content").notNull(),

    scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),

    error: text("error"),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (t) => ({
    // Helps queries like: get my drafts, get my scheduled due now, etc.
    userStatusIdx: index("queue_post_user_status_idx").on(t.userId, t.status),
    scheduledIdx: index("queue_post_user_scheduled_idx").on(
      t.userId,
      t.scheduledFor
    ),
  })
);

export const integrationConnection = pgTable(
  "integration_connection",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),

    platform: varchar("platform", { length: 32 }).notNull(),
    status: varchar("status", { length: 32 }).notNull().default("disconnected"),

    accountName: text("account_name"),
    accountId: text("account_id"),

    encryptedAccessToken: text("encrypted_access_token"),
    encryptedRefreshToken: text("encrypted_refresh_token"),

    expiresAt: timestamp("expires_at", { withTimezone: true }),
    permissions: jsonb("permissions").$type<string[]>(),

    connectedAt: timestamp("connected_at", { withTimezone: true }),
    lastChecked: timestamp("last_checked", { withTimezone: true }),

    error: text("error"),

    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    userPlatformUnique: uniqueIndex("integration_user_platform_unique").on(
      t.userId,
      t.platform
    ),
    userIdIdx: index("integration_user_id_idx").on(t.userId),
  })
);

export const postingSettings = pgTable("posting_settings", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" })
    .unique(),

  timezone: varchar("timezone", { length: 64 }).notNull().default("UTC"),
  windowStart: varchar("window_start", { length: 5 })
    .notNull()
    .default("08:00"),
  windowEnd: varchar("window_end", { length: 5 }).notNull().default("18:00"),

  autopilotEnabled: boolean("autopilot_enabled").notNull().default(true),

  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const schema = {
  user,
  session,
  account,
  verification,
  organization,
  member,
  invitation,

  styleGuide,
  styleGuideRelations,

  organizationRelations,
  memberRelations,
};
