CREATE TABLE idea_boards (
  id TEXT PRIMARY KEY NOT NULL,
  owner_key TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  locked INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0, 1))
);
--> statement-breakpoint
CREATE INDEX idea_boards_by_owner ON idea_boards (owner_key);
--> statement-breakpoint
CREATE TABLE idea_posts (
  board_id TEXT NOT NULL REFERENCES idea_boards (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  author_key TEXT NOT NULL,
  title TEXT NOT NULL,
  note TEXT NOT NULL,
  author TEXT NOT NULL,
  link TEXT NOT NULL,
  color TEXT NOT NULL,
  image TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (board_id, id)
);
--> statement-breakpoint
CREATE INDEX idea_posts_by_date ON idea_posts (board_id, created_at DESC, id DESC);
