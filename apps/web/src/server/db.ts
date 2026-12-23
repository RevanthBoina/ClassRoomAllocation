import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { nanoid } from "nanoid";
import * as schema from "./schema";

const dbFile = path.join(process.cwd(), "data", "classroom.db");
fs.mkdirSync(path.dirname(dbFile), { recursive: true });

const sqlite = new Database(dbFile);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });
export { schema, nanoid };

export function now() {
  return new Date();
}

export function id() {
  return nanoid();
}

sqlite.exec(`
CREATE TABLE IF NOT EXISTS User (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS University (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  shortName TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  termLabel TEXT NOT NULL DEFAULT 'Semester',
  departmentLabel TEXT NOT NULL DEFAULT 'Department',
  sectionLabel TEXT NOT NULL DEFAULT 'Section',
  activeTermId TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS Membership (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL,
  universityId TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'administrator',
  UNIQUE(userId, universityId)
);
CREATE TABLE IF NOT EXISTS Campus (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  UNIQUE(universityId, code)
);
CREATE TABLE IF NOT EXISTS Department (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  campusId TEXT,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  UNIQUE(universityId, code)
);
CREATE TABLE IF NOT EXISTS AcademicYear (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  name TEXT NOT NULL,
  startsOn TEXT,
  endsOn TEXT,
  UNIQUE(universityId, name)
);
CREATE TABLE IF NOT EXISTS Term (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  academicYearId TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  workingDays TEXT NOT NULL,
  periodMinutes INTEGER NOT NULL DEFAULT 60,
  dayStart TEXT NOT NULL DEFAULT '09:00',
  dayEnd TEXT NOT NULL DEFAULT '17:00',
  lunchStart TEXT,
  lunchEnd TEXT,
  isActive INTEGER NOT NULL DEFAULT 0,
  UNIQUE(universityId, code)
);
CREATE TABLE IF NOT EXISTS Period (
  id TEXT PRIMARY KEY,
  termId TEXT NOT NULL,
  idx INTEGER NOT NULL,
  name TEXT NOT NULL,
  startTime TEXT NOT NULL,
  endTime TEXT NOT NULL,
  isBreak INTEGER NOT NULL DEFAULT 0,
  UNIQUE(termId, idx)
);
CREATE TABLE IF NOT EXISTS Programme (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  departmentId TEXT,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  UNIQUE(universityId, code)
);
CREATE TABLE IF NOT EXISTS Specialization (
  id TEXT PRIMARY KEY,
  programmeId TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS Cohort (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  termId TEXT NOT NULL,
  programmeId TEXT NOT NULL,
  specializationId TEXT,
  admissionYear INTEGER NOT NULL,
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS Section (
  id TEXT PRIMARY KEY,
  cohortId TEXT NOT NULL,
  name TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS StudentGroup (
  id TEXT PRIMARY KEY,
  sectionId TEXT NOT NULL,
  name TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'section'
);
CREATE TABLE IF NOT EXISTS Course (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  credits REAL,
  ltpRaw TEXT,
  UNIQUE(universityId, code)
);
CREATE TABLE IF NOT EXISTS CourseOffering (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  termId TEXT NOT NULL,
  courseId TEXT NOT NULL,
  departmentId TEXT,
  ltpRaw TEXT,
  theoryHours INTEGER,
  practicalHours INTEGER,
  tutorialHours INTEGER,
  maxPracticalBlock INTEGER NOT NULL DEFAULT 2,
  sessionRuleConfirmed INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS MeetingRequirement (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  offeringId TEXT NOT NULL,
  groupId TEXT,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  durationHours INTEGER NOT NULL,
  delivery TEXT NOT NULL,
  requiredFeatures TEXT NOT NULL DEFAULT '[]',
  splitOf TEXT
);
CREATE TABLE IF NOT EXISTS Enrollment (
  id TEXT PRIMARY KEY,
  offeringId TEXT NOT NULL,
  groupId TEXT NOT NULL,
  size INTEGER NOT NULL,
  UNIQUE(offeringId, groupId)
);
CREATE TABLE IF NOT EXISTS Faculty (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  staffCode TEXT NOT NULL,
  name TEXT NOT NULL,
  departmentId TEXT,
  email TEXT,
  UNIQUE(universityId, staffCode)
);
CREATE TABLE IF NOT EXISTS FacultyAssignment (
  id TEXT PRIMARY KEY,
  offeringId TEXT NOT NULL,
  facultyId TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'sole',
  sourceRaw TEXT,
  confirmed INTEGER NOT NULL DEFAULT 0,
  groupId TEXT
);
CREATE TABLE IF NOT EXISTS FacultyUnavailability (
  id TEXT PRIMARY KEY,
  facultyId TEXT NOT NULL,
  termId TEXT,
  day TEXT,
  startTime TEXT,
  endTime TEXT,
  reason TEXT
);
CREATE TABLE IF NOT EXISTS Building (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  campusId TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  aliasStatus TEXT NOT NULL DEFAULT 'confirmed',
  UNIQUE(universityId, code)
);
CREATE TABLE IF NOT EXISTS Floor (
  id TEXT PRIMARY KEY,
  buildingId TEXT NOT NULL,
  name TEXT NOT NULL,
  level INTEGER,
  inferred INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS Room (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  floorId TEXT NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  sourceCode TEXT,
  roomType TEXT,
  capacity INTEGER,
  capacityVerified INTEGER NOT NULL DEFAULT 0,
  features TEXT NOT NULL DEFAULT '[]',
  UNIQUE(universityId, code)
);
CREATE TABLE IF NOT EXISTS RoomAlias (
  id TEXT PRIMARY KEY,
  roomId TEXT NOT NULL,
  alias TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'candidate'
);
CREATE TABLE IF NOT EXISTS TravelTime (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  fromBuildingId TEXT NOT NULL,
  toBuildingId TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  confidence TEXT NOT NULL DEFAULT 'confirmed',
  source TEXT
);
CREATE TABLE IF NOT EXISTS Reservation (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  termId TEXT,
  roomId TEXT,
  facultyId TEXT,
  day TEXT NOT NULL,
  startTime TEXT NOT NULL,
  endTime TEXT NOT NULL,
  title TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual',
  isActive INTEGER NOT NULL DEFAULT 1,
  notes TEXT
);
CREATE TABLE IF NOT EXISTS RuleCategory (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  name TEXT NOT NULL,
  sortOrder INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS Rule (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  categoryId TEXT,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  operator TEXT NOT NULL,
  operatorVersion TEXT NOT NULL DEFAULT '1',
  classification TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 3,
  scope TEXT NOT NULL DEFAULT 'university',
  scopeId TEXT,
  parameters TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft',
  parentRuleId TEXT,
  assumptions TEXT,
  createdBy TEXT
);
CREATE TABLE IF NOT EXISTS ImportBatch (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  filename TEXT NOT NULL,
  kind TEXT NOT NULL,
  rawText TEXT NOT NULL,
  sourceHash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'preview',
  warnings TEXT NOT NULL DEFAULT '[]',
  createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ImportRecord (
  id TEXT PRIMARY KEY,
  batchId TEXT NOT NULL,
  rowIndex INTEGER NOT NULL,
  payload TEXT NOT NULL,
  status TEXT NOT NULL,
  message TEXT
);
CREATE TABLE IF NOT EXISTS InputSnapshot (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  termId TEXT NOT NULL,
  payload TEXT NOT NULL,
  payloadHash TEXT NOT NULL,
  createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS SolveJob (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  termId TEXT NOT NULL,
  snapshotId TEXT NOT NULL,
  idempotencyKey TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  solverStatus TEXT,
  solverVersion TEXT,
  modelVersion TEXT NOT NULL DEFAULT '1',
  diagnostics TEXT NOT NULL DEFAULT '{}',
  objective TEXT NOT NULL DEFAULT '{}',
  elapsedMs INTEGER,
  error TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  startedAt INTEGER,
  finishedAt INTEGER,
  UNIQUE(universityId, idempotencyKey)
);
CREATE TABLE IF NOT EXISTS ScheduleVersion (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  termId TEXT NOT NULL,
  jobId TEXT,
  snapshotId TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  parentId TEXT,
  reason TEXT,
  createdAt INTEGER NOT NULL,
  approvedAt INTEGER,
  approvedById TEXT,
  publishedAt INTEGER,
  publishedById TEXT
);
CREATE TABLE IF NOT EXISTS ScheduledMeeting (
  id TEXT PRIMARY KEY,
  versionId TEXT NOT NULL,
  requirementId TEXT NOT NULL,
  offeringId TEXT NOT NULL,
  groupId TEXT,
  facultyId TEXT,
  roomId TEXT,
  day TEXT NOT NULL,
  startTime TEXT NOT NULL,
  endTime TEXT NOT NULL,
  periodIndex INTEGER NOT NULL,
  durationHours INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS AuditEvent (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  userId TEXT,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entityId TEXT,
  detail TEXT NOT NULL DEFAULT '{}',
  createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS AiReview (
  id TEXT PRIMARY KEY,
  universityId TEXT NOT NULL,
  versionId TEXT NOT NULL,
  status TEXT NOT NULL,
  findings TEXT NOT NULL DEFAULT '[]',
  createdAt INTEGER NOT NULL
);
`);
