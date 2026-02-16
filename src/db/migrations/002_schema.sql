-- Document Types (Schema Registry)
CREATE TABLE document_types (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                  TEXT NOT NULL UNIQUE,
    description           TEXT NOT NULL,
    version               INTEGER NOT NULL DEFAULT 1,
    is_active             BOOLEAN NOT NULL DEFAULT true,
    classification_config JSONB NOT NULL DEFAULT '{}',
    extraction_schema     JSONB NOT NULL,
    created_at            TIMESTAMPTZ DEFAULT NOW(),
    updated_at            TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX ON document_types(is_active) WHERE is_active = true;

-- Few-Shot Classification Examples
CREATE TABLE document_type_examples (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_type_id  UUID NOT NULL REFERENCES document_types(id) ON DELETE CASCADE,
    content           TEXT NOT NULL,
    label             TEXT NOT NULL DEFAULT 'positive'
                      CHECK (label IN ('positive', 'negative')),
    notes             TEXT,
    created_at        TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX ON document_type_examples(document_type_id);

-- Documents
CREATE TABLE documents (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    original_text               TEXT NOT NULL,
    content_hash                TEXT NOT NULL,
    source_filename             TEXT,
    document_type_id            UUID REFERENCES document_types(id),
    classification_confidence   REAL,
    classification_reasoning    TEXT,
    status                      TEXT NOT NULL DEFAULT 'pending'
                                CHECK (status IN ('pending','processing','classified','extracted','failed')),
    error_message               TEXT,
    word_count                  INTEGER NOT NULL,
    section_count               INTEGER,
    has_tables                  BOOLEAN,
    language                    TEXT,
    search_vector               tsvector GENERATED ALWAYS AS (
                                  to_tsvector('english', coalesce(original_text, ''))
                                ) STORED,
    created_at                  TIMESTAMPTZ DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ DEFAULT NOW()
);
CREATE UNIQUE INDEX ON documents(content_hash);
CREATE INDEX ON documents(status);
CREATE INDEX ON documents(document_type_id);
CREATE INDEX ON documents USING GIN (search_vector);

-- Extraction Queue
CREATE TABLE extraction_queue (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id   UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE UNIQUE,
    status        TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','processing','completed','failed')),
    priority      INTEGER NOT NULL DEFAULT 0,
    attempts      INTEGER NOT NULL DEFAULT 0,
    max_attempts  INTEGER NOT NULL DEFAULT 3,
    error_message TEXT,
    created_at    TIMESTAMPTZ DEFAULT NOW(),
    started_at    TIMESTAMPTZ,
    completed_at  TIMESTAMPTZ
);
CREATE INDEX ON extraction_queue(priority DESC, created_at ASC) WHERE status = 'pending';

-- Extractions
CREATE TABLE extractions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id       UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    document_type_id  UUID NOT NULL REFERENCES document_types(id),
    schema_version    INTEGER NOT NULL,
    extracted_data    JSONB NOT NULL,
    confidence        REAL,
    field_confidences JSONB,
    extraction_notes  TEXT,
    field_provenance  JSONB,
    embedding         vector(1536),
    created_at        TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX ON extractions(document_id);
CREATE INDEX ON extractions(document_type_id);
CREATE INDEX ON extractions USING hnsw (embedding vector_cosine_ops);

-- Extracted Fields (denormalized for fast structured queries)
CREATE TABLE extracted_fields (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    extraction_id  UUID NOT NULL REFERENCES extractions(id) ON DELETE CASCADE,
    document_id    UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    field_name     TEXT NOT NULL,
    field_value    TEXT,
    field_type     TEXT NOT NULL,
    confidence     REAL,
    source_snippet TEXT,
    created_at     TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX ON extracted_fields(field_name, field_value);
CREATE INDEX ON extracted_fields(document_id);
