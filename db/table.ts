/** @format */
import { pgTableCreator } from "drizzle-orm/pg-core";

// optional: if you want a prefix for tables, change the template
export const pgTable = pgTableCreator((name) => name);
