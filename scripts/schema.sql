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
