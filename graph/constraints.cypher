CREATE CONSTRAINT company_id    IF NOT EXISTS FOR (n:Company)    REQUIRE n.id IS UNIQUE;
CREATE CONSTRAINT person_id     IF NOT EXISTS FOR (n:Person)     REQUIRE n.id IS UNIQUE;
CREATE CONSTRAINT product_id    IF NOT EXISTS FOR (n:Product)    REQUIRE n.id IS UNIQUE;
CREATE CONSTRAINT competitor_id IF NOT EXISTS FOR (n:Competitor) REQUIRE n.id IS UNIQUE;
CREATE CONSTRAINT signal_id     IF NOT EXISTS FOR (n:Signal)     REQUIRE n.id IS UNIQUE;
CREATE CONSTRAINT school_id     IF NOT EXISTS FOR (n:School)     REQUIRE n.id IS UNIQUE;
CREATE INDEX company_org IF NOT EXISTS FOR (n:Company) ON (n.org_id);
CREATE INDEX signal_type IF NOT EXISTS FOR (n:Signal) ON (n.type, n.detected_at);
