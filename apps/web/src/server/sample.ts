import { eq, and } from "drizzle-orm";
import { db } from "./db";
import { studentGroups, sections, rules, auditEvents } from "./schema";
import { getOperator } from "./session";
import { createUniversity } from "./universities";
import { addCampus, addDepartment, addAcademicYear, addTerm, addProgramme, addCohort } from "./academic";
import { addBuilding, addRoom, addFaculty, addCourse, addOffering, addTravelTime } from "./data";
import { addCategory, addRule } from "./rules";
import { id, now } from "./db";

export async function loadSampleCampus() {
  const user = await getOperator();
  const uni = await createUniversity({
    name: "Northfield University",
    shortName: "NFU",
    timezone: "Asia/Kolkata",
    termLabel: "Semester",
    departmentLabel: "Department",
    sectionLabel: "Section",
  });

  const campus = await addCampus(uni.id, { name: "Main campus", code: "MAIN" });
  const dept = await addDepartment(uni.id, { name: "Computing", code: "CSE", campusId: campus.id });
  const year = await addAcademicYear(uni.id, { name: "2025-26", startsOn: "2025-07-01", endsOn: "2026-06-30" });
  const term = await addTerm(uni.id, {
    academicYearId: year.id,
    name: "Odd semester",
    code: "ODD25",
    timezone: "Asia/Kolkata",
    workingDays: ["mon", "tue", "wed", "thu", "fri"],
    periodMinutes: 60,
    dayStart: "09:00",
    dayEnd: "17:00",
    lunchStart: "12:00",
    lunchEnd: "13:00",
  });
  const programme = await addProgramme(uni.id, {
    name: "B.Tech Computer Science",
    code: "BT-CSE",
    departmentId: dept.id,
  });
  const cohort = await addCohort(uni.id, {
    termId: term.id,
    programmeId: programme.id,
    admissionYear: 2024,
    name: "CSE 2024",
    sectionName: "A",
    sectionSize: 40,
  });
  const section = db.select().from(sections).where(eq(sections.cohortId, cohort.id)).get();
  if (!section) throw new Error("Sample section missing.");
  const group = db.select().from(studentGroups).where(eq(studentGroups.sectionId, section.id)).get();
  if (!group) throw new Error("Sample group missing.");

  const east = await addBuilding(uni.id, { campusId: campus.id, name: "East block", code: "E" });
  const west = await addBuilding(uni.id, { campusId: campus.id, name: "West block", code: "W" });

  await addRoom(uni.id, {
    buildingId: east.id,
    code: "E101",
    name: "Lecture E101",
    roomType: "classroom",
    capacity: 60,
    capacityVerified: true,
  });
  await addRoom(uni.id, {
    buildingId: east.id,
    code: "E102",
    name: "Lecture E102",
    roomType: "classroom",
    capacity: 48,
    capacityVerified: true,
  });
  await addRoom(uni.id, {
    buildingId: west.id,
    code: "W201",
    name: "Computing lab W201",
    roomType: "lab",
    capacity: 40,
    capacityVerified: true,
    features: ["lab"],
  });
  await addRoom(uni.id, {
    buildingId: west.id,
    code: "W101",
    name: "Seminar W101",
    roomType: "seminar",
    capacity: 30,
    capacityVerified: true,
  });

  await addTravelTime(uni.id, { fromBuildingId: east.id, toBuildingId: west.id, minutes: 8 });

  const anita = await addFaculty(uni.id, { staffCode: "F101", name: "Anita Rao", departmentId: dept.id });
  const vikram = await addFaculty(uni.id, { staffCode: "F102", name: "Vikram Sen", departmentId: dept.id });
  const meera = await addFaculty(uni.id, { staffCode: "F103", name: "Meera Iyer", departmentId: dept.id });

  const os = await addCourse(uni.id, { code: "CS301", title: "Operating Systems", credits: 4, ltpRaw: "3-0-1-4" });
  const dbc = await addCourse(uni.id, { code: "CS302", title: "Database Systems", credits: 4, ltpRaw: "3-0-1-4" });
  const algo = await addCourse(uni.id, { code: "CS303", title: "Design of Algorithms", credits: 3, ltpRaw: "3-0-0-3" });
  const net = await addCourse(uni.id, { code: "CS304", title: "Computer Networks", credits: 4, ltpRaw: "3-0-1-4" });

  await addOffering(uni.id, {
    termId: term.id,
    courseId: os.id,
    departmentId: dept.id,
    groupId: group.id,
    theoryHours: 3,
    practicalHours: 2,
    sessionRuleConfirmed: true,
    ltpRaw: "3-0-1-4",
    facultyId: anita.id,
    requiredLab: true,
    maxPracticalBlock: 2,
  });
  await addOffering(uni.id, {
    termId: term.id,
    courseId: dbc.id,
    departmentId: dept.id,
    groupId: group.id,
    theoryHours: 3,
    practicalHours: 2,
    sessionRuleConfirmed: true,
    ltpRaw: "3-0-1-4",
    facultyId: vikram.id,
    requiredLab: true,
    maxPracticalBlock: 2,
  });
  await addOffering(uni.id, {
    termId: term.id,
    courseId: algo.id,
    departmentId: dept.id,
    groupId: group.id,
    theoryHours: 3,
    practicalHours: 0,
    sessionRuleConfirmed: true,
    ltpRaw: "3-0-0-3",
    facultyId: meera.id,
  });
  await addOffering(uni.id, {
    termId: term.id,
    courseId: net.id,
    departmentId: dept.id,
    groupId: group.id,
    theoryHours: 3,
    practicalHours: 2,
    sessionRuleConfirmed: true,
    ltpRaw: "3-0-1-4",
    facultyId: anita.id,
    requiredLab: true,
    maxPracticalBlock: 2,
  });

  const prefs = await addCategory(uni.id, "Movement");
  await addRule(uni.id, {
    name: "Prefer the same room when classes are back to back",
    description:
      "The solver tries to satisfy this. It may be missed when hard constraints or higher-priority preferences take precedence.",
    operator: "same_room_preference",
    classification: "soft",
    categoryId: prefs.id,
    priority: 2,
  });
  await addRule(uni.id, {
    name: "Prefer fewer building changes",
    description: "The solver tries to satisfy this. Walking time is used only where it has been recorded.",
    operator: "minimize_travel",
    classification: "soft",
    categoryId: prefs.id,
    priority: 2,
  });
  db.update(rules)
    .set({ status: "active" })
    .where(and(eq(rules.universityId, uni.id), eq(rules.classification, "soft"), eq(rules.status, "ready")))
    .run();

  db.insert(auditEvents)
    .values({
      id: id(),
      universityId: uni.id,
      userId: user.id,
      action: "university.sample",
      entity: "university",
      entityId: uni.id,
      detail: JSON.stringify({ note: "Fictional sample. Not taken from a live campus." }),
      createdAt: now(),
    })
    .run();

  return uni;
}
