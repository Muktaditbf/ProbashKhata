CREATE TABLE destination_sources (
    edition TEXT NOT NULL,
    source_id TEXT NOT NULL,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    PRIMARY KEY (edition, source_id)
);
CREATE TABLE destination_profiles (
    edition TEXT NOT NULL,
    country TEXT NOT NULL,
    profile TEXT NOT NULL,
    PRIMARY KEY (edition, country)
);
CREATE TABLE destination_observations (
    edition TEXT NOT NULL,
    country TEXT NOT NULL,
    metric TEXT NOT NULL,
    period TEXT NOT NULL,
    value NUMERIC(16,2) NOT NULL CHECK (value >= 0),
    unit TEXT NOT NULL,
    source_id TEXT NOT NULL,
    PRIMARY KEY (edition, country, metric, period),
    FOREIGN KEY (edition, country) REFERENCES destination_profiles (edition, country),
    FOREIGN KEY (edition, source_id) REFERENCES destination_sources (edition, source_id)
);
