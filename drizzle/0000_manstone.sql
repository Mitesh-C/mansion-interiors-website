CREATE TABLE gallery (
  id text PRIMARY KEY,
  category text NOT NULL,
  title_en text NOT NULL,
  title_ar text NOT NULL,
  created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE hidden_seed (id text PRIMARY KEY);
--> statement-breakpoint
CREATE TABLE quotes (
  id text PRIMARY KEY,
  name text NOT NULL,
  address text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL,
  description text NOT NULL,
  created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
  email_status text NOT NULL DEFAULT 'pending'
);
--> statement-breakpoint
CREATE INDEX quotes_created_at ON quotes(created_at DESC);
