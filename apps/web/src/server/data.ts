import { eq, and } from "drizzle-orm";
import { db, id } from "./db";
import {
  buildings,
  floors,
  rooms,
  campuses,
  faculty,
  departments,
  courses,
  courseOfferings,
  enrollments,
  meetingRequirements,
  facultyAssignments,
  studentGroups,
  sections,
  cohorts,
  terms,
  reservations,
  travelTimes,
} from "./schema";
import { requireMembership } from "./session";
import { audit } from "./audit";

export async function addBuilding(
  universityId: string,
  input: { campusId: string; name: string; code: string },
) {
  const { user } = await requireMembership(universityId);
  const campus = db
    .select()
    .from(campuses)
    .where(and(eq(campuses.id, input.campusId), eq(campuses.universityId, universityId)))
    .get();
  if (!campus) throw new Error("Campus not found.");
  const buildingId = id();
  db.insert(buildings)
    .values({
      id: buildingId,
      universityId,
      campusId: campus.id,
      name: input.name.trim(),
      code: input.code.trim().toUpperCase(),
      aliasStatus: "confirmed",
    })
    .run();
  db.insert(floors)
    .values({ id: id(), buildingId, name: "Ground", level: 0, inferred: false })
    .run();
  await audit({ universityId, userId: user.id, action: "building.create", entity: "building", entityId: buildingId });
  return db.select().from(buildings).where(eq(buildings.id, buildingId)).get()!;
}

export async function addRoom(
  universityId: string,
  input: {
    buildingId: string;
    code: string;
    name: string;
    roomType?: string;
    capacity?: number | null;
    features?: string[];
    capacityVerified?: boolean;
  },
) {
  const { user } = await requireMembership(universityId);
  const building = db
    .select()
    .from(buildings)
    .where(and(eq(buildings.id, input.buildingId), eq(buildings.universityId, universityId)))
    .get();
  if (!building) throw new Error("Building not found.");
  let floor = db.select().from(floors).where(eq(floors.buildingId, building.id)).get();
  if (!floor) {
    const floorId = id();
    db.insert(floors)
      .values({ id: floorId, buildingId: building.id, name: "Ground", level: 0, inferred: false })
      .run();
    floor = db.select().from(floors).where(eq(floors.id, floorId)).get()!;
  }
  const capacity = input.capacity ?? null;
  const row = {
    id: id(),
    universityId,
    floorId: floor.id,
    code: input.code.trim().toUpperCase(),
    name: input.name.trim() || input.code.trim(),
    roomType: input.roomType || null,
    capacity,
    capacityVerified: Boolean(input.capacityVerified && capacity != null),
    features: JSON.stringify(input.features ?? []),
  };
  db.insert(rooms).values(row).run();
  await audit({ universityId, userId: user.id, action: "room.create", entity: "room", entityId: row.id });
  return row;
}

export async function addFaculty(
  universityId: string,
  input: { staffCode: string; name: string; departmentId?: string; email?: string },
) {
  const { user } = await requireMembership(universityId);
  const row = {
    id: id(),
    universityId,
    staffCode: input.staffCode.trim(),
    name: input.name.trim(),
    departmentId: input.departmentId || null,
    email: input.email || null,
  };
  db.insert(faculty).values(row).run();
  await audit({ universityId, userId: user.id, action: "faculty.create", entity: "faculty", entityId: row.id });
  return row;
}

export async function addCourse(
  universityId: string,
  input: { code: string; title: string; credits?: number; ltpRaw?: string },
) {
  const { user } = await requireMembership(universityId);
  const row = {
    id: id(),
    universityId,
    code: input.code.trim().toUpperCase(),
    title: input.title.trim(),
    credits: input.credits ?? null,
    ltpRaw: input.ltpRaw?.trim() || null,
  };
  db.insert(courses).values(row).run();
  await audit({ universityId, userId: user.id, action: "course.create", entity: "course", entityId: row.id });
  return row;
}

export async function addOffering(
  universityId: string,
  input: {
    termId: string;
    courseId: string;
    departmentId?: string;
    groupId: string;
    theoryHours?: number | null;
    practicalHours?: number | null;
    tutorialHours?: number | null;
    maxPracticalBlock?: number;
    sessionRuleConfirmed: boolean;
    ltpRaw?: string;
    facultyId?: string;
    requiredLab?: boolean;
  },
) {
  const { user } = await requireMembership(universityId);
  const term = db.select().from(terms).where(and(eq(terms.id, input.termId), eq(terms.universityId, universityId))).get();
  const course = db.select().from(courses).where(and(eq(courses.id, input.courseId), eq(courses.universityId, universityId))).get();
  const group = db.select().from(studentGroups).where(eq(studentGroups.id, input.groupId)).get();
  if (group) {
    const section = db.select().from(sections).where(eq(sections.id, group.sectionId)).get();
    const cohort = section ? db.select().from(cohorts).where(eq(cohorts.id, section.cohortId)).get() : null;
    if (!cohort || cohort.universityId !== universityId) throw new Error("Term, course or group not found.");
  }
  if (!term || !course || !group) throw new Error("Term, course or group not found.");
  if (!input.sessionRuleConfirmed) {
    throw new Error("Confirm the teaching pattern before saving. LTP text is not interpreted automatically.");
  }

  const offId = id();
  db.insert(courseOfferings)
    .values({
      id: offId,
      universityId,
      termId: term.id,
      courseId: course.id,
      departmentId: input.departmentId || null,
      ltpRaw: input.ltpRaw || course.ltpRaw,
      theoryHours: input.theoryHours ?? null,
      practicalHours: input.practicalHours ?? null,
      tutorialHours: input.tutorialHours ?? null,
      maxPracticalBlock: input.maxPracticalBlock ?? 2,
      sessionRuleConfirmed: true,
    })
    .run();
  db.insert(enrollments)
    .values({ id: id(), offeringId: offId, groupId: group.id, size: group.size })
    .run();

  const reqs: { duration: number; delivery: string; label: string; features: string[] }[] = [];
  const theory = input.theoryHours ?? 0;
  for (let i = 0; i < theory; i++) reqs.push({ duration: 1, delivery: "theory", label: `T${i + 1}`, features: [] });
  const tutorial = input.tutorialHours ?? 0;
  for (let i = 0; i < tutorial; i++) reqs.push({ duration: 1, delivery: "tutorial", label: `Tu${i + 1}`, features: [] });
  let practical = input.practicalHours ?? 0;
  const maxBlock = input.maxPracticalBlock ?? 2;
  let p = 1;
  while (practical > 0) {
    const dur = Math.min(maxBlock, practical);
    reqs.push({
      duration: dur,
      delivery: "lab",
      label: `P${p}`,
      features: input.requiredLab ? ["lab"] : [],
    });
    practical -= dur;
    p += 1;
  }
  for (const r of reqs) {
    db.insert(meetingRequirements)
      .values({
        id: id(),
        universityId,
        offeringId: offId,
        groupId: group.id,
        code: `${course.code}-${r.label}`,
        title: `${course.title} (${r.label})`,
        durationHours: r.duration,
        delivery: r.delivery,
        requiredFeatures: JSON.stringify(r.features),
      })
      .run();
  }
  if (input.facultyId) {
    const fac = db.select().from(faculty).where(and(eq(faculty.id, input.facultyId), eq(faculty.universityId, universityId))).get();
    if (!fac) throw new Error("Teacher not found.");
    db.insert(facultyAssignments)
      .values({ id: id(), offeringId: offId, facultyId: fac.id, kind: "sole", confirmed: true })
      .run();
  }
  await audit({ universityId, userId: user.id, action: "offering.create", entity: "offering", entityId: offId });
  return db.select().from(courseOfferings).where(eq(courseOfferings.id, offId)).get()!;
}

export async function addReservation(
  universityId: string,
  input: {
    termId: string;
    title: string;
    day: string;
    startTime: string;
    endTime: string;
    roomId?: string;
    facultyId?: string;
    notes?: string;
  },
) {
  const { user } = await requireMembership(universityId);
  if (!input.roomId && !input.facultyId) throw new Error("A booking must name a room or a teacher.");
  const row = {
    id: id(),
    universityId,
    termId: input.termId,
    title: input.title.trim(),
    day: input.day,
    startTime: input.startTime,
    endTime: input.endTime,
    roomId: input.roomId || null,
    facultyId: input.facultyId || null,
    source: "manual",
    isActive: true,
    notes: input.notes || null,
  };
  db.insert(reservations).values(row).run();
  await audit({ universityId, userId: user.id, action: "reservation.create", entity: "reservation", entityId: row.id });
  return row;
}

export async function addTravelTime(
  universityId: string,
  input: { fromBuildingId: string; toBuildingId: string; minutes: number },
) {
  await requireMembership(universityId);
  if (input.minutes < 0) throw new Error("Walking time cannot be negative.");
  const row = {
    id: id(),
    universityId,
    fromBuildingId: input.fromBuildingId,
    toBuildingId: input.toBuildingId,
    minutes: input.minutes,
    confidence: "confirmed",
    source: "admin",
  };
  db.insert(travelTimes).values(row).run();
  return row;
}

export async function listData(universityId: string) {
  await requireMembership(universityId);
  const buildingRows = db.select().from(buildings).where(eq(buildings.universityId, universityId)).all();
  const campusRows = db.select().from(campuses).where(eq(campuses.universityId, universityId)).all();
  const buildingsHydrated = buildingRows.map((b) => ({
    ...b,
    campus: campusRows.find((c) => c.id === b.campusId)!,
    floors: db.select().from(floors).where(eq(floors.buildingId, b.id)).all(),
  }));
  const roomRows = db.select().from(rooms).where(eq(rooms.universityId, universityId)).all();
  const roomsHydrated = roomRows.map((r) => {
    const floor = db.select().from(floors).where(eq(floors.id, r.floorId)).get()!;
    const building = buildingRows.find((b) => b.id === floor.buildingId)!;
    return { ...r, floor: { ...floor, building } };
  });
  const facultyRows = db.select().from(faculty).where(eq(faculty.universityId, universityId)).all();
  const deptRows = db.select().from(departments).where(eq(departments.universityId, universityId)).all();
  const offeringRows = db.select().from(courseOfferings).where(eq(courseOfferings.universityId, universityId)).all();
  const courseRows = db.select().from(courses).where(eq(courses.universityId, universityId)).all();
  const termRows = db.select().from(terms).where(eq(terms.universityId, universityId)).all();
  const offeringsHydrated = offeringRows.map((o) => {
    const assigns = db.select().from(facultyAssignments).where(eq(facultyAssignments.offeringId, o.id)).all();
    const enrols = db.select().from(enrollments).where(eq(enrollments.offeringId, o.id)).all();
    return {
      ...o,
      course: courseRows.find((c) => c.id === o.courseId)!,
      term: termRows.find((t) => t.id === o.termId)!,
      assignments: assigns.map((a) => ({ ...a, faculty: facultyRows.find((f) => f.id === a.facultyId)! })),
      enrollments: enrols.map((e) => ({
        ...e,
        group: db.select().from(studentGroups).where(eq(studentGroups.id, e.groupId)).get()!,
      })),
      requirements: db.select().from(meetingRequirements).where(eq(meetingRequirements.offeringId, o.id)).all(),
    };
  });
  const reservationRows = db.select().from(reservations).where(eq(reservations.universityId, universityId)).all();
  return {
    buildings: buildingsHydrated.sort((a, b) => a.code.localeCompare(b.code)),
    rooms: roomsHydrated.sort((a, b) => a.code.localeCompare(b.code)),
    faculty: facultyRows
      .map((f) => ({ ...f, department: deptRows.find((d) => d.id === f.departmentId) ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    courses: courseRows.sort((a, b) => a.code.localeCompare(b.code)),
    offerings: offeringsHydrated,
    reservations: reservationRows.map((r) => ({
      ...r,
      room: r.roomId ? roomRows.find((x) => x.id === r.roomId) ?? null : null,
      faculty: r.facultyId ? facultyRows.find((x) => x.id === r.facultyId) ?? null : null,
      term: r.termId ? termRows.find((t) => t.id === r.termId) ?? null : null,
    })),
    travel: db.select().from(travelTimes).where(eq(travelTimes.universityId, universityId)).all(),
  };
}
