import { sqliteTable, text, integer, real, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("User", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
});

export const universities = sqliteTable("University", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  shortName: text("shortName").notNull(),
  timezone: text("timezone").notNull().default("Asia/Kolkata"),
  termLabel: text("termLabel").notNull().default("Semester"),
  departmentLabel: text("departmentLabel").notNull().default("Department"),
  sectionLabel: text("sectionLabel").notNull().default("Section"),
  activeTermId: text("activeTermId"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).notNull(),
});

export const memberships = sqliteTable(
  "Membership",
  {
    id: text("id").primaryKey(),
    userId: text("userId").notNull(),
    universityId: text("universityId").notNull(),
    role: text("role").notNull().default("administrator"),
  },
  (t) => [uniqueIndex("membership_user_uni").on(t.userId, t.universityId)],
);

export const campuses = sqliteTable(
  "Campus",
  {
    id: text("id").primaryKey(),
    universityId: text("universityId").notNull(),
    name: text("name").notNull(),
    code: text("code").notNull(),
  },
  (t) => [uniqueIndex("campus_uni_code").on(t.universityId, t.code)],
);

export const departments = sqliteTable(
  "Department",
  {
    id: text("id").primaryKey(),
    universityId: text("universityId").notNull(),
    campusId: text("campusId"),
    name: text("name").notNull(),
    code: text("code").notNull(),
  },
  (t) => [uniqueIndex("dept_uni_code").on(t.universityId, t.code)],
);

export const academicYears = sqliteTable(
  "AcademicYear",
  {
    id: text("id").primaryKey(),
    universityId: text("universityId").notNull(),
    name: text("name").notNull(),
    startsOn: text("startsOn"),
    endsOn: text("endsOn"),
  },
  (t) => [uniqueIndex("year_uni_name").on(t.universityId, t.name)],
);

export const terms = sqliteTable(
  "Term",
  {
    id: text("id").primaryKey(),
    universityId: text("universityId").notNull(),
    academicYearId: text("academicYearId").notNull(),
    name: text("name").notNull(),
    code: text("code").notNull(),
    timezone: text("timezone").notNull().default("Asia/Kolkata"),
    workingDays: text("workingDays").notNull().default("[\"mon\",\"tue\",\"wed\",\"thu\",\"fri\"]"),
    periodMinutes: integer("periodMinutes").notNull().default(60),
    dayStart: text("dayStart").notNull().default("09:00"),
    dayEnd: text("dayEnd").notNull().default("17:00"),
    lunchStart: text("lunchStart"),
    lunchEnd: text("lunchEnd"),
    isActive: integer("isActive", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [uniqueIndex("term_uni_code").on(t.universityId, t.code)],
);

export const periods = sqliteTable(
  "Period",
  {
    id: text("id").primaryKey(),
    termId: text("termId").notNull(),
    index: integer("idx").notNull(),
    name: text("name").notNull(),
    startTime: text("startTime").notNull(),
    endTime: text("endTime").notNull(),
    isBreak: integer("isBreak", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [uniqueIndex("period_term_idx").on(t.termId, t.index)],
);

export const programmes = sqliteTable(
  "Programme",
  {
    id: text("id").primaryKey(),
    universityId: text("universityId").notNull(),
    departmentId: text("departmentId"),
    name: text("name").notNull(),
    code: text("code").notNull(),
  },
  (t) => [uniqueIndex("prog_uni_code").on(t.universityId, t.code)],
);

export const specializations = sqliteTable("Specialization", {
  id: text("id").primaryKey(),
  programmeId: text("programmeId").notNull(),
  name: text("name").notNull(),
  code: text("code").notNull(),
});

export const cohorts = sqliteTable("Cohort", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  termId: text("termId").notNull(),
  programmeId: text("programmeId").notNull(),
  specializationId: text("specializationId"),
  admissionYear: integer("admissionYear").notNull(),
  name: text("name").notNull(),
});

export const sections = sqliteTable("Section", {
  id: text("id").primaryKey(),
  cohortId: text("cohortId").notNull(),
  name: text("name").notNull(),
  size: integer("size").notNull().default(0),
});

export const studentGroups = sqliteTable("StudentGroup", {
  id: text("id").primaryKey(),
  sectionId: text("sectionId").notNull(),
  name: text("name").notNull(),
  size: integer("size").notNull().default(0),
  kind: text("kind").notNull().default("section"),
});

export const courses = sqliteTable(
  "Course",
  {
    id: text("id").primaryKey(),
    universityId: text("universityId").notNull(),
    code: text("code").notNull(),
    title: text("title").notNull(),
    credits: real("credits"),
    ltpRaw: text("ltpRaw"),
  },
  (t) => [uniqueIndex("course_uni_code").on(t.universityId, t.code)],
);

export const courseOfferings = sqliteTable("CourseOffering", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  termId: text("termId").notNull(),
  courseId: text("courseId").notNull(),
  departmentId: text("departmentId"),
  ltpRaw: text("ltpRaw"),
  theoryHours: integer("theoryHours"),
  practicalHours: integer("practicalHours"),
  tutorialHours: integer("tutorialHours"),
  maxPracticalBlock: integer("maxPracticalBlock").notNull().default(2),
  sessionRuleConfirmed: integer("sessionRuleConfirmed", { mode: "boolean" }).notNull().default(false),
});

export const meetingRequirements = sqliteTable("MeetingRequirement", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  offeringId: text("offeringId").notNull(),
  groupId: text("groupId"),
  code: text("code").notNull(),
  title: text("title").notNull(),
  durationHours: integer("durationHours").notNull(),
  delivery: text("delivery").notNull(),
  requiredFeatures: text("requiredFeatures").notNull().default("[]"),
  splitOf: text("splitOf"),
});

export const enrollments = sqliteTable(
  "Enrollment",
  {
    id: text("id").primaryKey(),
    offeringId: text("offeringId").notNull(),
    groupId: text("groupId").notNull(),
    size: integer("size").notNull(),
  },
  (t) => [uniqueIndex("enrol_off_group").on(t.offeringId, t.groupId)],
);

export const faculty = sqliteTable(
  "Faculty",
  {
    id: text("id").primaryKey(),
    universityId: text("universityId").notNull(),
    staffCode: text("staffCode").notNull(),
    name: text("name").notNull(),
    departmentId: text("departmentId"),
    email: text("email"),
  },
  (t) => [uniqueIndex("fac_uni_code").on(t.universityId, t.staffCode)],
);

export const facultyAssignments = sqliteTable("FacultyAssignment", {
  id: text("id").primaryKey(),
  offeringId: text("offeringId").notNull(),
  facultyId: text("facultyId").notNull(),
  kind: text("kind").notNull().default("sole"),
  sourceRaw: text("sourceRaw"),
  confirmed: integer("confirmed", { mode: "boolean" }).notNull().default(false),
  groupId: text("groupId"),
});

export const facultyUnavailability = sqliteTable("FacultyUnavailability", {
  id: text("id").primaryKey(),
  facultyId: text("facultyId").notNull(),
  termId: text("termId"),
  day: text("day"),
  startTime: text("startTime"),
  endTime: text("endTime"),
  reason: text("reason"),
});

export const buildings = sqliteTable(
  "Building",
  {
    id: text("id").primaryKey(),
    universityId: text("universityId").notNull(),
    campusId: text("campusId").notNull(),
    name: text("name").notNull(),
    code: text("code").notNull(),
    aliasStatus: text("aliasStatus").notNull().default("confirmed"),
  },
  (t) => [uniqueIndex("bldg_uni_code").on(t.universityId, t.code)],
);

export const floors = sqliteTable("Floor", {
  id: text("id").primaryKey(),
  buildingId: text("buildingId").notNull(),
  name: text("name").notNull(),
  level: integer("level"),
  inferred: integer("inferred", { mode: "boolean" }).notNull().default(false),
});

export const rooms = sqliteTable(
  "Room",
  {
    id: text("id").primaryKey(),
    universityId: text("universityId").notNull(),
    floorId: text("floorId").notNull(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    sourceCode: text("sourceCode"),
    roomType: text("roomType"),
    capacity: integer("capacity"),
    capacityVerified: integer("capacityVerified", { mode: "boolean" }).notNull().default(false),
    features: text("features").notNull().default("[]"),
  },
  (t) => [uniqueIndex("room_uni_code").on(t.universityId, t.code)],
);

export const roomAliases = sqliteTable("RoomAlias", {
  id: text("id").primaryKey(),
  roomId: text("roomId").notNull(),
  alias: text("alias").notNull(),
  status: text("status").notNull().default("candidate"),
});

export const travelTimes = sqliteTable("TravelTime", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  fromBuildingId: text("fromBuildingId").notNull(),
  toBuildingId: text("toBuildingId").notNull(),
  minutes: integer("minutes").notNull(),
  confidence: text("confidence").notNull().default("confirmed"),
  source: text("source"),
});

export const reservations = sqliteTable("Reservation", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  termId: text("termId"),
  roomId: text("roomId"),
  facultyId: text("facultyId"),
  day: text("day").notNull(),
  startTime: text("startTime").notNull(),
  endTime: text("endTime").notNull(),
  title: text("title").notNull(),
  source: text("source").notNull().default("manual"),
  isActive: integer("isActive", { mode: "boolean" }).notNull().default(true),
  notes: text("notes"),
});

export const ruleCategories = sqliteTable("RuleCategory", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  name: text("name").notNull(),
  sortOrder: integer("sortOrder").notNull().default(0),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
});

export const rules = sqliteTable("Rule", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  categoryId: text("categoryId"),
  name: text("name").notNull(),
  description: text("description").notNull(),
  operator: text("operator").notNull(),
  operatorVersion: text("operatorVersion").notNull().default("1"),
  classification: text("classification").notNull(),
  priority: integer("priority").notNull().default(3),
  scope: text("scope").notNull().default("university"),
  scopeId: text("scopeId"),
  parameters: text("parameters").notNull().default("{}"),
  status: text("status").notNull().default("draft"),
  parentRuleId: text("parentRuleId"),
  assumptions: text("assumptions"),
  createdBy: text("createdBy"),
});

export const importBatches = sqliteTable("ImportBatch", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  filename: text("filename").notNull(),
  kind: text("kind").notNull(),
  rawText: text("rawText").notNull(),
  sourceHash: text("sourceHash").notNull(),
  status: text("status").notNull().default("preview"),
  warnings: text("warnings").notNull().default("[]"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
});

export const importRecords = sqliteTable("ImportRecord", {
  id: text("id").primaryKey(),
  batchId: text("batchId").notNull(),
  rowIndex: integer("rowIndex").notNull(),
  payload: text("payload").notNull(),
  status: text("status").notNull(),
  message: text("message"),
});

export const inputSnapshots = sqliteTable("InputSnapshot", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  termId: text("termId").notNull(),
  payload: text("payload").notNull(),
  payloadHash: text("payloadHash").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
});

export const solveJobs = sqliteTable(
  "SolveJob",
  {
    id: text("id").primaryKey(),
    universityId: text("universityId").notNull(),
    termId: text("termId").notNull(),
    snapshotId: text("snapshotId").notNull(),
    idempotencyKey: text("idempotencyKey").notNull(),
    status: text("status").notNull().default("queued"),
    solverStatus: text("solverStatus"),
    solverVersion: text("solverVersion"),
    modelVersion: text("modelVersion").notNull().default("1"),
    diagnostics: text("diagnostics").notNull().default("{}"),
    objective: text("objective").notNull().default("{}"),
    elapsedMs: integer("elapsedMs"),
    error: text("error"),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).notNull(),
    startedAt: integer("startedAt", { mode: "timestamp_ms" }),
    finishedAt: integer("finishedAt", { mode: "timestamp_ms" }),
  },
  (t) => [uniqueIndex("job_uni_idem").on(t.universityId, t.idempotencyKey)],
);

export const scheduleVersions = sqliteTable("ScheduleVersion", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  termId: text("termId").notNull(),
  jobId: text("jobId"),
  snapshotId: text("snapshotId"),
  status: text("status").notNull().default("draft"),
  parentId: text("parentId"),
  reason: text("reason"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
  approvedAt: integer("approvedAt", { mode: "timestamp_ms" }),
  approvedById: text("approvedById"),
  publishedAt: integer("publishedAt", { mode: "timestamp_ms" }),
  publishedById: text("publishedById"),
});

export const scheduledMeetings = sqliteTable("ScheduledMeeting", {
  id: text("id").primaryKey(),
  versionId: text("versionId").notNull(),
  requirementId: text("requirementId").notNull(),
  offeringId: text("offeringId").notNull(),
  groupId: text("groupId"),
  facultyId: text("facultyId"),
  roomId: text("roomId"),
  day: text("day").notNull(),
  startTime: text("startTime").notNull(),
  endTime: text("endTime").notNull(),
  periodIndex: integer("periodIndex").notNull(),
  durationHours: integer("durationHours").notNull(),
});

export const auditEvents = sqliteTable("AuditEvent", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  userId: text("userId"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entityId"),
  detail: text("detail").notNull().default("{}"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
});

export const aiReviews = sqliteTable("AiReview", {
  id: text("id").primaryKey(),
  universityId: text("universityId").notNull(),
  versionId: text("versionId").notNull(),
  status: text("status").notNull(),
  findings: text("findings").notNull().default("[]"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).notNull(),
});
