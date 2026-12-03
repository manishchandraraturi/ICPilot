import { jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  dispatchMode: text('dispatch_mode').notNull().default('dry_run'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
});

export const orgMembers = pgTable(
  'org_members',
  {
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull(),
    role: text('role').notNull().default('member'),
  },
  (table) => [primaryKey({ columns: [table.orgId, table.userId] })],
);

export const founderProfile = pgTable('founder_profile', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id')
    .notNull()
    .references(() => organizations.id),
  userId: uuid('user_id').notNull(),
  fullName: text('full_name'),
  linkedinUrl: text('linkedin_url'),
  employers: jsonb('employers').notNull().default([]),
  schools: jsonb('schools').notNull().default([]),
  senderName: text('sender_name'),
  senderEmail: text('sender_email'),
  physicalAddress: text('physical_address'),
});
