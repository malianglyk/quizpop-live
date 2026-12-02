ALTER TABLE idea_posts ADD COLUMN parent_id TEXT;
--> statement-breakpoint
CREATE INDEX idea_posts_by_parent ON idea_posts (board_id, parent_id);
--> statement-breakpoint
CREATE TRIGGER idea_posts_preserve_replies
AFTER DELETE ON idea_posts
WHEN OLD.parent_id IS NULL
BEGIN
  UPDATE idea_posts SET parent_id = NULL WHERE board_id = OLD.board_id AND parent_id = OLD.id;
END;
