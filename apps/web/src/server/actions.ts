"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createUniversity, updateUniversity, setActiveTerm } from "./universities";
import {
  addCampus,
  addDepartment,
  addAcademicYear,
  addTerm,
  addProgramme,
  addCohort,
  updateTermCalendar,
} from "./academic";
import {
  addBuilding,
  addRoom,
  addFaculty,
  addCourse,
  addOffering,
  addReservation,
  addTravelTime,
} from "./data";
import { addCategory, addRule, setRuleStatus } from "./rules";
import { loadSampleCampus } from "./sample";
import { previewCsv, commitImport, type ImportKind } from "./import";
import {
  startSolve,
  approveVersion,
  publishVersion,
  revertToVersion,
  startRepair,
  recordAiReviewUnavailable,
} from "./solve";
import { SolverUnavailableError } from "./solver-client";

function str(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function num(formData: FormData, key: string) {
  const n = Number(formData.get(key));
  return Number.isFinite(n) ? n : 0;
}

function revalidateUni(universityId: string) {
  revalidatePath("/");
  revalidatePath(`/u/${universityId}`);
  revalidatePath(`/u/${universityId}`, "layout");
}

export async function createUniversityAction(formData: FormData) {
  const uni = await createUniversity({
    name: str(formData, "name"),
    shortName: str(formData, "shortName"),
    timezone: str(formData, "timezone") || "Asia/Kolkata",
    termLabel: str(formData, "termLabel") || "Semester",
    departmentLabel: str(formData, "departmentLabel") || "Department",
    sectionLabel: str(formData, "sectionLabel") || "Section",
  });
  redirect(`/u/${uni.id}`);
}

export async function loadSampleAction() {
  const uni = await loadSampleCampus();
  redirect(`/u/${uni.id}`);
}

export async function updateUniversityAction(universityId: string, formData: FormData) {
  await updateUniversity(universityId, {
    name: str(formData, "name"),
    shortName: str(formData, "shortName"),
    timezone: str(formData, "timezone"),
    termLabel: str(formData, "termLabel"),
    departmentLabel: str(formData, "departmentLabel"),
    sectionLabel: str(formData, "sectionLabel"),
  });
  revalidateUni(universityId);
}

export async function addCampusAction(universityId: string, formData: FormData) {
  await addCampus(universityId, { name: str(formData, "name"), code: str(formData, "code") });
  revalidateUni(universityId);
}

export async function addDepartmentAction(universityId: string, formData: FormData) {
  await addDepartment(universityId, {
    name: str(formData, "name"),
    code: str(formData, "code"),
    campusId: str(formData, "campusId") || undefined,
  });
  revalidateUni(universityId);
}

export async function addYearAction(universityId: string, formData: FormData) {
  await addAcademicYear(universityId, {
    name: str(formData, "name"),
    startsOn: str(formData, "startsOn") || undefined,
    endsOn: str(formData, "endsOn") || undefined,
  });
  revalidateUni(universityId);
}

export async function addTermAction(universityId: string, formData: FormData) {
  const days = formData.getAll("workingDays").map(String);
  await addTerm(universityId, {
    academicYearId: str(formData, "academicYearId"),
    name: str(formData, "name"),
    code: str(formData, "code"),
    timezone: str(formData, "timezone") || "Asia/Kolkata",
    workingDays: days.length ? days : ["mon", "tue", "wed", "thu", "fri"],
    periodMinutes: num(formData, "periodMinutes") || 60,
    dayStart: str(formData, "dayStart") || "09:00",
    dayEnd: str(formData, "dayEnd") || "17:00",
    lunchStart: str(formData, "lunchStart") || undefined,
    lunchEnd: str(formData, "lunchEnd") || undefined,
  });
  revalidateUni(universityId);
}

export async function updateTermCalendarAction(universityId: string, termId: string, formData: FormData) {
  const days = formData.getAll("workingDays").map(String);
  await updateTermCalendar(universityId, termId, {
    timezone: str(formData, "timezone") || "Asia/Kolkata",
    workingDays: days.length ? days : ["mon", "tue", "wed", "thu", "fri"],
    periodMinutes: num(formData, "periodMinutes") || 60,
    dayStart: str(formData, "dayStart") || "09:00",
    dayEnd: str(formData, "dayEnd") || "17:00",
    lunchStart: str(formData, "lunchStart") || undefined,
    lunchEnd: str(formData, "lunchEnd") || undefined,
  });
  revalidateUni(universityId);
}

export async function setActiveTermAction(universityId: string, formData: FormData) {
  await setActiveTerm(universityId, str(formData, "termId"));
  revalidateUni(universityId);
}

export async function addProgrammeAction(universityId: string, formData: FormData) {
  await addProgramme(universityId, {
    name: str(formData, "name"),
    code: str(formData, "code"),
    departmentId: str(formData, "departmentId") || undefined,
  });
  revalidateUni(universityId);
}

export async function addCohortAction(universityId: string, formData: FormData) {
  await addCohort(universityId, {
    termId: str(formData, "termId"),
    programmeId: str(formData, "programmeId"),
    admissionYear: num(formData, "admissionYear") || new Date().getFullYear(),
    name: str(formData, "name"),
    sectionName: str(formData, "sectionName") || "A",
    sectionSize: num(formData, "sectionSize") || 0,
  });
  revalidateUni(universityId);
}

export async function addBuildingAction(universityId: string, formData: FormData) {
  await addBuilding(universityId, {
    campusId: str(formData, "campusId"),
    name: str(formData, "name"),
    code: str(formData, "code"),
  });
  revalidateUni(universityId);
}

export async function addRoomAction(universityId: string, formData: FormData) {
  const capRaw = str(formData, "capacity");
  const capacity = capRaw === "" ? null : Number(capRaw);
  await addRoom(universityId, {
    buildingId: str(formData, "buildingId"),
    code: str(formData, "code"),
    name: str(formData, "name"),
    roomType: str(formData, "roomType") || undefined,
    capacity: Number.isFinite(capacity as number) ? (capacity as number) : null,
    capacityVerified: str(formData, "capacityVerified") === "on",
    features: str(formData, "roomType") === "lab" ? ["lab"] : [],
  });
  revalidateUni(universityId);
}

export async function addFacultyAction(universityId: string, formData: FormData) {
  await addFaculty(universityId, {
    staffCode: str(formData, "staffCode"),
    name: str(formData, "name"),
    departmentId: str(formData, "departmentId") || undefined,
    email: str(formData, "email") || undefined,
  });
  revalidateUni(universityId);
}

export async function addCourseAction(universityId: string, formData: FormData) {
  const credits = str(formData, "credits");
  await addCourse(universityId, {
    code: str(formData, "code"),
    title: str(formData, "title"),
    credits: credits ? Number(credits) : undefined,
    ltpRaw: str(formData, "ltpRaw") || undefined,
  });
  revalidateUni(universityId);
}

export async function addOfferingAction(universityId: string, formData: FormData) {
  await addOffering(universityId, {
    termId: str(formData, "termId"),
    courseId: str(formData, "courseId"),
    departmentId: str(formData, "departmentId") || undefined,
    groupId: str(formData, "groupId"),
    theoryHours: str(formData, "theoryHours") === "" ? null : num(formData, "theoryHours"),
    practicalHours: str(formData, "practicalHours") === "" ? null : num(formData, "practicalHours"),
    tutorialHours: str(formData, "tutorialHours") === "" ? null : num(formData, "tutorialHours"),
    maxPracticalBlock: num(formData, "maxPracticalBlock") || 2,
    sessionRuleConfirmed: str(formData, "sessionRuleConfirmed") === "on",
    ltpRaw: str(formData, "ltpRaw") || undefined,
    facultyId: str(formData, "facultyId") || undefined,
    requiredLab: str(formData, "requiredLab") === "on",
  });
  revalidateUni(universityId);
}

export async function addReservationAction(universityId: string, formData: FormData) {
  await addReservation(universityId, {
    termId: str(formData, "termId"),
    title: str(formData, "title"),
    day: str(formData, "day"),
    startTime: str(formData, "startTime"),
    endTime: str(formData, "endTime"),
    roomId: str(formData, "roomId") || undefined,
    facultyId: str(formData, "facultyId") || undefined,
    notes: str(formData, "notes") || undefined,
  });
  revalidateUni(universityId);
}

export async function addTravelAction(universityId: string, formData: FormData) {
  await addTravelTime(universityId, {
    fromBuildingId: str(formData, "fromBuildingId"),
    toBuildingId: str(formData, "toBuildingId"),
    minutes: num(formData, "minutes"),
  });
  revalidateUni(universityId);
}

export async function addCategoryAction(universityId: string, formData: FormData) {
  await addCategory(universityId, str(formData, "name"));
  revalidateUni(universityId);
}

export async function addRuleAction(universityId: string, formData: FormData) {
  await addRule(universityId, {
    name: str(formData, "name"),
    description: str(formData, "description"),
    operator: str(formData, "operator"),
    classification: str(formData, "classification") === "soft" ? "soft" : "hard",
    categoryId: str(formData, "categoryId") || undefined,
    priority: num(formData, "priority") || 3,
    assumptions: str(formData, "assumptions") || undefined,
  });
  revalidateUni(universityId);
}

export async function activateRuleAction(universityId: string, ruleId: string) {
  await setRuleStatus(universityId, ruleId, "active");
  revalidateUni(universityId);
}

export async function archiveRuleAction(universityId: string, ruleId: string) {
  await setRuleStatus(universityId, ruleId, "archived");
  revalidateUni(universityId);
}

export async function previewCsvAction(universityId: string, formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) throw new Error("Choose a CSV file.");
  const kind = str(formData, "kind") as ImportKind;
  const text = await file.text();
  const batch = await previewCsv(universityId, kind, file.name, text);
  redirect(`/u/${universityId}/data/import?batch=${batch.id}`);
}

export async function commitImportAction(universityId: string, formData: FormData) {
  await commitImport(universityId, str(formData, "batchId"), str(formData, "buildingId") || undefined);
  revalidateUni(universityId);
  redirect(`/u/${universityId}/data`);
}

export async function startSolveAction(universityId: string, termId: string) {
  try {
    const job = await startSolve(universityId, termId);
    revalidateUni(universityId);
    const version = job.versions[0];
    if (version) redirect(`/u/${universityId}/timetables/${version.id}`);
    redirect(`/u/${universityId}/generate?job=${job.id}`);
  } catch (err) {
    if (err instanceof SolverUnavailableError) {
      redirect(`/u/${universityId}/generate?error=${encodeURIComponent(err.message)}`);
    }
    throw err;
  }
}

export async function approveAction(universityId: string, versionId: string) {
  await approveVersion(universityId, versionId);
  revalidateUni(universityId);
}

export async function publishAction(universityId: string, versionId: string) {
  await publishVersion(universityId, versionId);
  revalidateUni(universityId);
}

export async function revertAction(universityId: string, versionId: string) {
  await revertToVersion(universityId, versionId);
  revalidateUni(universityId);
}

export async function repairAction(universityId: string, termId: string, formData: FormData) {
  const ids = formData.getAll("unlock").map(String);
  const job = await startRepair(universityId, termId, {
    reason: str(formData, "reason") || "Repair",
    unlockRequirementIds: ids,
  });
  revalidateUni(universityId);
  const version = job.versions[0];
  if (version) redirect(`/u/${universityId}/timetables/${version.id}`);
  redirect(`/u/${universityId}/generate?job=${job.id}`);
}

export async function aiReviewAction(universityId: string, versionId: string) {
  await recordAiReviewUnavailable(universityId, versionId);
  revalidateUni(universityId);
}
