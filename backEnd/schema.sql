CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS accounts (
 id uuid PRIMARY KEY, email text UNIQUE NOT NULL, digest text NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 token text PRIMARY KEY, owner uuid REFERENCES accounts ON DELETE CASCADE NOT NULL,
 expires timestamptz NOT NULL DEFAULT now()+interval '7 days'
);
CREATE TABLE IF NOT EXISTS documents (
 id uuid PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
 name text NOT NULL, pages int NOT NULL, created timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS docs_owner ON documents(owner);
CREATE TABLE IF NOT EXISTS chunks (
 doc uuid NOT NULL REFERENCES documents ON DELETE CASCADE, seq int NOT NULL,
 page int NOT NULL, body text NOT NULL, embedding vector(384) NOT NULL, PRIMARY KEY(doc,seq)
);
CREATE TABLE IF NOT EXISTS chats (
 id uuid PRIMARY KEY, owner uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
 title text NOT NULL, updated timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recent ON chats(owner,updated DESC);
CREATE TABLE IF NOT EXISTS turns (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 chat uuid NOT NULL REFERENCES chats ON DELETE CASCADE, question text NOT NULL,
 answer text NOT NULL, provider text NOT NULL, sources jsonb NOT NULL,
 created timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS timeline ON turns(chat,id);
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS guest_until timestamptz;
