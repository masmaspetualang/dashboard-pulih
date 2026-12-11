type JsonObject = Record<string, unknown>;

export type EducationDraft = {
  definition: string;
  causes: string[];
  riskFactors: string[];
  primarySymptoms: string[];
  additionalSymptoms: string[];
  complications: string[];
  additionalContent: string[];
};

export type PreventionDraft = {
  lifestyleRecommendations: string[];
  dietRecommended: string[];
  dietLimitOrAvoid: string[];
  physicalActivity: string[];
  routineMonitoring: string[];
};

function asObject(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}

function asList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export function linesToList(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function listToLines(value: unknown): string {
  return asList(value).join("\n");
}

export function readEducationSection(value: unknown): EducationDraft {
  const section = asObject(value);
  const content = asList(section.content);
  const symptoms = asObject(section.symptoms);

  return {
    definition:
      typeof section.definition === "string"
        ? section.definition
        : (content[0] ?? ""),
    causes: asList(section.causes),
    riskFactors: asList(section.risk_factors),
    primarySymptoms: asList(symptoms.primary),
    additionalSymptoms: asList(symptoms.additional),
    complications: asList(section.complications),
    additionalContent: Array.isArray(section.additional_content)
      ? asList(section.additional_content)
      : content.slice(1),
  };
}

export function readPreventionSection(value: unknown): PreventionDraft {
  const section = asObject(value);
  const content = asList(section.content);
  const diet = asObject(section.diet);
  const legacyLifestyle = asList(section.lifestyle_recommendations);

  return {
    lifestyleRecommendations: legacyLifestyle.length
      ? legacyLifestyle
      : content,
    dietRecommended: asList(diet.recommended),
    dietLimitOrAvoid: asList(diet.limit_or_avoid),
    physicalActivity: asList(section.physical_activity),
    routineMonitoring: asList(section.routine_monitoring),
  };
}

export function writeEducationSection(draft: EducationDraft) {
  const content = [
    ...(draft.definition ? [`Pengertian: ${draft.definition}`] : []),
    ...draft.causes.map((item) => `Penyebab: ${item}`),
    ...draft.riskFactors.map((item) => `Faktor risiko: ${item}`),
    ...draft.primarySymptoms.map((item) => `Gejala utama: ${item}`),
    ...draft.additionalSymptoms.map((item) => `Gejala lanjutan: ${item}`),
    ...draft.complications.map((item) => `Komplikasi: ${item}`),
    ...draft.additionalContent.map((item) => `Informasi tambahan: ${item}`),
  ];

  return {
    title: "Bagian 1: Edukasi Penyakit",
    definition: draft.definition,
    causes: draft.causes,
    risk_factors: draft.riskFactors,
    symptoms: {
      primary: draft.primarySymptoms,
      additional: draft.additionalSymptoms,
    },
    complications: draft.complications,
    additional_content: draft.additionalContent,
    content,
  };
}

export function writePreventionSection(draft: PreventionDraft) {
  const content = [
    ...draft.lifestyleRecommendations.map(
      (item) => `Anjuran pola hidup: ${item}`,
    ),
    ...draft.dietRecommended.map((item) => `Makanan yang dianjurkan: ${item}`),
    ...draft.dietLimitOrAvoid.map(
      (item) => `Makanan yang dibatasi/dihindari: ${item}`,
    ),
    ...draft.physicalActivity.map((item) => `Aktivitas fisik: ${item}`),
    ...draft.routineMonitoring.map(
      (item) => `Pemeriksaan dan pemantauan rutin: ${item}`,
    ),
  ];

  return {
    title: "Bagian 2: Pencegahan & Pola Hidup",
    lifestyle_recommendations: draft.lifestyleRecommendations,
    diet: {
      recommended: draft.dietRecommended,
      limit_or_avoid: draft.dietLimitOrAvoid,
    },
    physical_activity: draft.physicalActivity,
    routine_monitoring: draft.routineMonitoring,
    content,
  };
}
