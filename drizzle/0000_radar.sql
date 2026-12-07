CREATE TABLE projects (
  id TEXT PRIMARY KEY NOT NULL,
  github_id TEXT UNIQUE,
  repo TEXT NOT NULL COLLATE NOCASE UNIQUE,
  updated_at TEXT NOT NULL,
  data TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE project_aliases (
  repo TEXT PRIMARY KEY COLLATE NOCASE NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id)
);
--> statement-breakpoint
CREATE TABLE project_revisions (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id),
  at TEXT NOT NULL,
  data TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX project_revisions_project ON project_revisions(project_id, at);
--> statement-breakpoint
CREATE TABLE growth (
  project_id TEXT NOT NULL REFERENCES projects(id),
  at TEXT NOT NULL,
  stars INTEGER,
  forks INTEGER,
  PRIMARY KEY (project_id, at)
);
--> statement-breakpoint
CREATE TABLE evaluations (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id),
  at TEXT NOT NULL,
  data TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX evaluations_project ON evaluations(project_id, at);
--> statement-breakpoint
CREATE TABLE reports (
  id TEXT PRIMARY KEY NOT NULL,
  published_at TEXT NOT NULL,
  data TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX reports_date ON reports(published_at);
--> statement-breakpoint
CREATE TABLE report_projects (
  report_id TEXT NOT NULL REFERENCES reports(id),
  project_id TEXT NOT NULL REFERENCES projects(id),
  PRIMARY KEY (report_id, project_id)
);
--> statement-breakpoint
CREATE TABLE ideas (
  id TEXT PRIMARY KEY NOT NULL,
  updated_at TEXT NOT NULL,
  data TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE idea_revisions (
  id TEXT PRIMARY KEY NOT NULL,
  idea_id TEXT NOT NULL REFERENCES ideas(id),
  at TEXT NOT NULL,
  data TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE relations (
  project_id TEXT NOT NULL REFERENCES projects(id),
  related_id TEXT NOT NULL REFERENCES projects(id),
  data TEXT NOT NULL,
  PRIMARY KEY (project_id, related_id)
);
--> statement-breakpoint
CREATE TABLE relation_revisions (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id),
  related_id TEXT NOT NULL REFERENCES projects(id),
  at TEXT NOT NULL,
  data TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE runs (
  id TEXT PRIMARY KEY NOT NULL,
  at TEXT NOT NULL,
  data TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX runs_date ON runs(at);
--> statement-breakpoint
CREATE TABLE writes (
  id TEXT PRIMARY KEY NOT NULL,
  hash TEXT NOT NULL,
  at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE radar_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL CHECK (version >= 0)
);
--> statement-breakpoint
INSERT INTO radar_state VALUES (1, 0);
