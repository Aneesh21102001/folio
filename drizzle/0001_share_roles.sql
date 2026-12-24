ALTER TABLE shares ADD COLUMN role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('viewer','editor'));
