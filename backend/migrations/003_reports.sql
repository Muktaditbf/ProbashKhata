CREATE TABLE reports (
    subject TEXT NOT NULL,
    reporter TEXT NOT NULL,
    reason TEXT NOT NULL,
    backed INTEGER NOT NULL,
    made BIGINT NOT NULL,
    PRIMARY KEY (subject, reporter, reason)
);
CREATE INDEX reports_reporter ON reports(reporter, made);
CREATE INDEX reports_made ON reports(made);
CREATE TABLE report_links (
    phone TEXT NOT NULL,
    licence TEXT NOT NULL,
    reporter TEXT NOT NULL,
    made BIGINT NOT NULL,
    PRIMARY KEY (phone, licence, reporter)
);
CREATE INDEX report_links_made ON report_links(made);
