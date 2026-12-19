export type CourseGuestCompany = {
  name: string;
  logoUrl: string;
};

export type CourseGuest = {
  id: string;
  name: string;
  role: { en: string; ar: string };
  linkedinUrl: string;
  photoUrl: string;
  companies: CourseGuestCompany[];
};

export const defaultCourseGuests: CourseGuest[] = [
  {
    id: "humza-sami-chughtai",
    name: "Humza Sami Chughtai",
    role: {
      en: "Manager, AI and Automation",
      ar: "مدير الذكاء الاصطناعي والأتمتة",
    },
    linkedinUrl: "https://www.linkedin.com/in/humza-sami-chughtai-fca-abb3421a1/",
    photoUrl: "",
    companies: [
      { name: "Deloitte", logoUrl: "" },
      { name: "Mubadala", logoUrl: "" },
      { name: "ADEK", logoUrl: "" },
    ],
  },
  {
    id: "abdelrahman-osama",
    name: "Abdelrahman Osama",
    role: {
      en: "Head of Design",
      ar: "رئيس التصميم",
    },
    linkedinUrl: "https://www.linkedin.com/in/abdelrahman/",
    photoUrl: "",
    companies: [
      { name: "Scale AI", logoUrl: "" },
      { name: "Toptal", logoUrl: "" },
      { name: "Mal", logoUrl: "" },
    ],
  },
];

function cleanCompanies(value: unknown): CourseGuestCompany[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item): CourseGuestCompany | null => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const name = typeof row.name === "string" ? row.name.trim() : "";
      if (!name) return null;
      return {
        name,
        logoUrl: typeof row.logoUrl === "string" ? row.logoUrl.trim() : "",
      };
    })
    .filter((item): item is CourseGuestCompany => Boolean(item))
    .slice(0, 3);
}

export function normalizeCourseGuests(value: unknown): CourseGuest[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item, index): CourseGuest | null => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const name = typeof row.name === "string" ? row.name.trim() : "";
      if (!name) return null;
      const role = row.role && typeof row.role === "object" ? (row.role as Record<string, unknown>) : {};
      const en = typeof role.en === "string" ? role.en.trim() : "";
      const ar = typeof role.ar === "string" ? role.ar.trim() : "";
      const id =
        typeof row.id === "string" && row.id.trim() ? row.id.trim() : `guest-${index}`;
      return {
        id,
        name,
        role: { en: en || ar, ar: ar || en },
        linkedinUrl: typeof row.linkedinUrl === "string" ? row.linkedinUrl.trim() : "",
        photoUrl: typeof row.photoUrl === "string" ? row.photoUrl.trim() : "",
        companies: cleanCompanies(row.companies),
      };
    })
    .filter((item): item is CourseGuest => Boolean(item));
}

export function guestInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}
