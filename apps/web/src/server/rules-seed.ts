export const SYSTEM_HARD_RULES = [
  {
    operator: "no_overlap_room",
    name: "A room cannot hold two classes at once",
    description:
      "Must be satisfied. A timetable that double-books a room is not valid and cannot be published.",
    classification: "hard" as const,
  },
  {
    operator: "no_overlap_faculty",
    name: "A teacher cannot be in two places at once",
    description:
      "Must be satisfied. A timetable that double-books a teacher is not valid and cannot be published.",
    classification: "hard" as const,
  },
  {
    operator: "no_overlap_group",
    name: "A student group cannot attend two classes at once",
    description:
      "Must be satisfied. Clashes for the same section or shared elective group are not valid.",
    classification: "hard" as const,
  },
  {
    operator: "lunch_block",
    name: "No class during the lunch break",
    description:
      "Must be satisfied. The lunch window set on the term is blocked for teaching.",
    classification: "hard" as const,
  },
  {
    operator: "capacity",
    name: "Room capacity must meet group size",
    description:
      "Must be satisfied. A room with unknown capacity cannot be used unless an administrator records an override.",
    classification: "hard" as const,
  },
  {
    operator: "room_features",
    name: "Room type and equipment must match the session",
    description:
      "Must be satisfied. A lab session cannot be placed in a room with unknown or incompatible features.",
    classification: "hard" as const,
  },
  {
    operator: "lab_max_block",
    name: "Practical sessions stay within the configured block",
    description:
      "Must be satisfied. Practicals are not split or merged except by a confirmed course rule.",
    classification: "hard" as const,
  },
  {
    operator: "locked_reservation",
    name: "Honour active room and faculty bookings",
    description:
      "Must be satisfied. Shared bookings marked as current block those slots.",
    classification: "hard" as const,
  },
  {
    operator: "travel_feasibility",
    name: "Do not require impossible building changes",
    description:
      "Must be satisfied only when a walking time between buildings is on record. Missing walking times stay unknown and are not invented.",
    classification: "hard" as const,
  },
];

export const RULE_OPERATORS = [
  ...SYSTEM_HARD_RULES.map((r) => ({
    operator: r.operator,
    label: r.name,
    classification: "hard" as const,
    supported: true,
  })),
  {
    operator: "same_room_preference",
    label: "Keep a group in the same room when classes are back to back",
    classification: "soft" as const,
    supported: true,
  },
  {
    operator: "minimize_travel",
    label: "Prefer fewer building changes for students and teachers",
    classification: "soft" as const,
    supported: true,
  },
  {
    operator: "compactness",
    label: "Keep a group's day compact (fewer long gaps)",
    classification: "soft" as const,
    supported: true,
  },
] as const;
