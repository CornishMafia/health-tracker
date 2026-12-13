import { pgTable, pgEnum, serial, integer, date, text, timestamp, unique} from "drizzle-orm/pg-core";

export const appUser = pgTable("app_user", {
  id: serial("id").primaryKey(),
  displayName: text("display_name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  created_at: timestamp("created_at", {withTimezone: true}).defaultNow().notNull()
});

export const flowEnum = pgEnum("flow", ["spotting", "light", "medium", "heavy"]);

export const periodDay = pgTable("period_day", {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
        .notNull()
        .references(() => appUser.id, { onDelete: "cascade" }),
    enteredBy: integer("entered_by")
        .references(() => appUser.id, { onDelete: "set null" }),
    date: date("date").notNull(),
    flow: flowEnum("flow").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", {withTimezone: true}).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", {withTimezone: true}).defaultNow().notNull(),
}, 
    (t) => [unique().on(t.userId, t.date)]
);

export const session = pgTable("session", {
    id: text("id").primaryKey(),
    userId: integer("user_id")
        .notNull()
        .references(() => appUser.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", {withTimezone: true}).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", {withTimezone: true}).notNull(),
    lastSeenAt: timestamp("last_seen_at", {withTimezone: true}).defaultNow().notNull(),
});

