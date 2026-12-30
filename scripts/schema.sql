CREATE TABLE IF NOT EXISTS packets (
 id uuid PRIMARY KEY,
 owner_id text NOT NULL,
 data jsonb NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','held')),
 created_at timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS my_packets ON packets(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS queue_order ON packets(created_at) WHERE status='pending';
CREATE TABLE IF NOT EXISTS votes (
 packet uuid REFERENCES packets NOT NULL,
 reviewer text NOT NULL,
 verdict text CHECK(verdict IN ('approve','hold')) NOT NULL,
 conclusion text NOT NULL,
 created_at timestamptz DEFAULT now(),
 PRIMARY KEY(packet,reviewer)
);
CREATE TABLE IF NOT EXISTS people (
 id uuid PRIMARY KEY,
 name text NOT NULL,
 born int NOT NULL,
 place text NOT NULL,
 origin uuid NOT NULL REFERENCES packets
);
CREATE INDEX IF NOT EXISTS candidates ON people(lower(name),born);
CREATE TABLE IF NOT EXISTS links (
 packet uuid PRIMARY KEY REFERENCES packets,
 parent uuid REFERENCES people NOT NULL,
 child uuid REFERENCES people NOT NULL,
 kind text NOT NULL,
 CHECK(parent<>child)
);
CREATE INDEX IF NOT EXISTS ancestry ON links(child,kind);
CREATE INDEX IF NOT EXISTS descendants ON links(parent);

CREATE TABLE IF NOT EXISTS staff (
 email text PRIMARY KEY CHECK (email = lower(email)),
 role text NOT NULL CHECK (role IN ('admin','reviewer')),
 user_id text UNIQUE,
 assigned_by text NOT NULL,
 assigned_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS staff_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor text NOT NULL,
 email text NOT NULL,
 action text NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now()
);
-- Legacy training packets never qualified for publication.
CREATE OR REPLACE VIEW published_people AS
 SELECT p.id,p.name,p.born,p.place FROM people p JOIN packets a ON p.origin=a.id
 WHERE a.status='approved' AND a.data @> '{"publish":true,"deceased":true}'::jsonb AND NOT (a.data ? 'synthetic');
CREATE OR REPLACE VIEW published_links AS
 SELECT l.parent,l.child,l.kind,a.created_at
 FROM links l JOIN packets a ON l.packet=a.id
 JOIN published_people p ON p.id=l.parent JOIN published_people c ON c.id=l.child
 WHERE a.status='approved' AND a.data @> '{"publish":true,"deceased":true}'::jsonb AND NOT (a.data ? 'synthetic');
CREATE INDEX IF NOT EXISTS published_order ON packets(created_at DESC) WHERE status='approved';

-- Private imports are separate from staff review and shared projections.
CREATE TABLE IF NOT EXISTS imports (
 id uuid PRIMARY KEY,
 owner_id text NOT NULL,
 mode text NOT NULL CHECK(mode IN ('link','agent')),
 source text NOT NULL,
 ai_allowed boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','ready','failed')),
 attempts int NOT NULL DEFAULT 0,
 lease uuid,
 lease_until timestamptz,
 result jsonb,
 issue text,
 created_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS import_inbox ON imports(owner_id,created_at DESC);
CREATE INDEX IF NOT EXISTS import_jobs ON imports(created_at) WHERE status IN ('queued','running');

ALTER TABLE imports ADD COLUMN IF NOT EXISTS auto_submit boolean NOT NULL DEFAULT false;
-- Expand the original status constraint once, including on existing databases.
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='packets'::regclass AND conname='packet_workflow') THEN
  ALTER TABLE packets DROP CONSTRAINT IF EXISTS packets_status_check,
    ADD CONSTRAINT packet_workflow CHECK(status IN ('pending','approved','held','archived','revised','deleted'));
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS archived_packets ON packets(created_at DESC) WHERE status='archived';
CREATE TABLE IF NOT EXISTS moderation_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 packet uuid NOT NULL REFERENCES packets,
 actor text NOT NULL,
 action text NOT NULL CHECK(action IN ('archive','restore','delete','revise')),
 replacement uuid REFERENCES packets,
 created_at timestamptz DEFAULT now() NOT NULL
);

-- Track each private draft connection separately from its current submission.
CREATE TABLE IF NOT EXISTS import_submissions (
 import_id uuid REFERENCES imports NOT NULL,
 position int NOT NULL CHECK(position>=0),
 packet uuid REFERENCES packets NOT NULL,
 PRIMARY KEY(import_id, position)
);
CREATE INDEX IF NOT EXISTS imported_packet ON import_submissions(packet);
CREATE INDEX IF NOT EXISTS public_person_search ON people USING gin
 (to_tsvector('simple',name || ' ' || place));
CREATE INDEX IF NOT EXISTS review_by_status ON packets(status,created_at DESC,id);
