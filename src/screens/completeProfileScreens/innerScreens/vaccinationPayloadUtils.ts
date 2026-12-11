export const VACCINE_DOSES_LIST = [
  'DOSE_1',
  'DOSE_2',
  'DOSE_3',
  'BOOSTER',
  'YEARLY',
  'NOT_SURE',
] as const;

export type VaccineDoseEnum = (typeof VACCINE_DOSES_LIST)[number];

export const MILESTONE_TYPES_LIST = [
  'PHYSICAL',
  'LEARNING',
  'SOCIAL',
  'FIRST',
  'OTHER',
] as const;

export type MilestoneTypeEnum = (typeof MILESTONE_TYPES_LIST)[number];

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const isValidUuid = (id?: string | null): boolean => {
  if (!id) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    id
  );
};

export const toIsoDateString = (
  dateVal?: string | Date | null,
): string | undefined => {
  if (!dateVal) return undefined;
  if (typeof dateVal === 'string') {
    const trimmed = dateVal.trim();
    if (!trimmed || trimmed === '—' || trimmed.toLowerCase() === 'ongoing') {
      return undefined;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }
    const parts = trimmed.split(/[\s-/.]+/);
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        // YYYY-MM-DD
        return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
      } else {
        // DD MMM YYYY or DD MM YYYY
        const day = parts[0].padStart(2, '0');
        let month = '01';
        if (isNaN(Number(parts[1]))) {
          const idx = MONTH_NAMES.findIndex(
            (m) => m.toLowerCase() === parts[1].toLowerCase().slice(0, 3),
          );
          if (idx >= 0) {
            month = String(idx + 1).padStart(2, '0');
          }
        } else {
          month = parts[1].padStart(2, '0');
        }
        const year = parts[2];
        if (year.length === 4) {
          return `${year}-${month}-${day}`;
        }
      }
    } else if (parts.length === 2) {
      // "Oct 2027" or "10 2027"
      let month = '01';
      if (isNaN(Number(parts[0]))) {
        const idx = MONTH_NAMES.findIndex(
          (m) => m.toLowerCase() === parts[0].toLowerCase().slice(0, 3),
        );
        if (idx >= 0) {
          month = String(idx + 1).padStart(2, '0');
        }
      } else {
        month = parts[0].padStart(2, '0');
      }
      const year = parts[1];
      if (year.length === 4) {
        return `${year}-${month}-01`;
      }
    }
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
    return undefined;
  }
  if (dateVal instanceof Date && !isNaN(dateVal.getTime())) {
    // The day on the phone, not in UTC: before 5:30 am in India UTC is still yesterday.
    return toLocalIsoDate(dateVal);
  }
  return undefined;
};

export const formatDisplayDate = (isoDate?: string | Date | null): string => {
  if (!isoDate) return '';
  const isoStr = typeof isoDate === 'string' ? isoDate : isoDate.toISOString();
  const match = isoStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = match[1];
    const monthIdx = parseInt(match[2], 10) - 1;
    const day = parseInt(match[3], 10);
    if (monthIdx >= 0 && monthIdx < 12) {
      return `${day} ${MONTH_NAMES[monthIdx]} ${year}`;
    }
  }
  return typeof isoDate === 'string' ? isoDate : '';
};

export const mapDoseToEnum = (doseLabel?: string): VaccineDoseEnum => {
  if (!doseLabel) return 'YEARLY';
  const clean = doseLabel.trim().toUpperCase();
  if (clean.includes('DOSE 1') || clean.includes('DOSE_1')) return 'DOSE_1';
  if (clean.includes('DOSE 2') || clean.includes('DOSE_2')) return 'DOSE_2';
  if (clean.includes('DOSE 3') || clean.includes('DOSE_3')) return 'DOSE_3';
  if (clean.includes('BOOSTER')) return 'BOOSTER';
  if (clean.includes('NOT SURE') || clean.includes('NOT_SURE')) return 'NOT_SURE';
  return 'YEARLY';
};

export const mapEnumToDoseLabel = (doseEnum?: string): string => {
  if (!doseEnum) return 'Yearly dose';
  switch (doseEnum) {
    case 'DOSE_1':
      return 'Dose 1';
    case 'DOSE_2':
      return 'Dose 2';
    case 'DOSE_3':
      return 'Dose 3';
    case 'BOOSTER':
      return 'Booster';
    case 'NOT_SURE':
      return 'Not sure';
    case 'YEARLY':
    default:
      return 'Yearly dose';
  }
};

export const mapRemindTimingToDays = (timing?: string): number[] => {
  if (!timing) return [14];
  const clean = timing.toLowerCase();
  if (clean.includes('1 day')) return [1];
  if (clean.includes('1 week') || clean.includes('7 day')) return [7];
  if (clean.includes('1 month') || clean.includes('30 day')) return [30];
  return [14]; // default 2 weeks
};

export const mapMilestoneTypeToEnum = (typeLabel?: string): MilestoneTypeEnum => {
  if (!typeLabel) return 'PHYSICAL';
  const clean = typeLabel.trim().toUpperCase();
  if (clean.includes('LEARN')) return 'LEARNING';
  if (clean.includes('SOCIAL')) return 'SOCIAL';
  if (clean.includes('FIRST')) return 'FIRST';
  if (clean.includes('OTHER')) return 'OTHER';
  return 'PHYSICAL';
};

export const mapEnumToMilestoneType = (
  typeEnum?: string,
): 'Physical' | 'Learning' | 'Social' | 'A first' | 'Other' => {
  if (!typeEnum) return 'Physical';
  switch (typeEnum) {
    case 'LEARNING':
      return 'Learning';
    case 'SOCIAL':
      return 'Social';
    case 'FIRST':
      return 'A first';
    case 'OTHER':
      return 'Other';
    case 'PHYSICAL':
    default:
      return 'Physical';
  }
};

/** A Date as YYYY-MM-DD in the phone's own timezone (toISOString would shift it to UTC). */
export const toLocalIsoDate = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export interface BuildVaccineOptions {
  id?: string;
  certificateScanId?: string;
  remindMemberIds?: string[];
  /** The exact day picked for "Next due"; the field itself only shows the month. */
  nextDueOn?: string;
  /** Editing: the dose the form shows, so the backend edits it instead of adding another. */
  doseId?: string;
  /** Editing: send an empty reminder list when "Remind me" is off, so the saved one is cleared. */
  clearRemindersWhenOff?: boolean;
}

export const buildVaccineItemPayload = (
  data: {
    vaccineName: string;
    dose: string;
    dateGiven: string;
    givenAt?: string;
    batchNumber?: string;
    nextDue?: string;
    remindMe?: boolean;
    remindTiming?: string;
  },
  options?: BuildVaccineOptions,
) => {
  const doseEnum = mapDoseToEnum(data.dose);
  const givenOn = toIsoDateString(data.dateGiven) || toLocalIsoDate(new Date());
  const nextDueOn = options?.nextDueOn || toIsoDateString(data.nextDue);

  const doseItem: Record<string, any> = {
    dose: doseEnum,
    givenOn,
  };
  if (options?.doseId && isValidUuid(options.doseId)) doseItem.id = options.doseId;
  if (data.givenAt?.trim()) doseItem.givenAt = data.givenAt.trim();
  if (data.batchNumber?.trim()) doseItem.batchNumber = data.batchNumber.trim();
  if (options?.certificateScanId && isValidUuid(options.certificateScanId)) {
    doseItem.certificateScanId = options.certificateScanId;
  }

  const vaccinePayload: Record<string, any> = {
    name: data.vaccineName.trim(),
    dose: doseEnum,
    doses: [doseItem],
  };

  if (options?.id) {
    vaccinePayload.id = options.id;
  }
  if (nextDueOn) {
    vaccinePayload.nextDueOn = nextDueOn;
  }
  if (data.remindMe !== false) {
    vaccinePayload.reminderLeadDays = mapRemindTimingToDays(data.remindTiming);
    if (options?.remindMemberIds && options.remindMemberIds.length > 0) {
      vaccinePayload.remindMemberIds = options.remindMemberIds;
    }
  } else if (options?.clearRemindersWhenOff) {
    vaccinePayload.reminderLeadDays = [];
  }

  return vaccinePayload;
};

export const buildGrowthItemPayload = (data: {
  id?: string;
  heightCm?: number;
  weightKg?: number;
  measuredOn?: string | Date;
  remindMe?: boolean;
}) => {
  const measuredOnIso =
    toIsoDateString(data.measuredOn) || new Date().toISOString().slice(0, 10);

  const growthItem: Record<string, any> = {
    measuredOn: measuredOnIso,
  };

  if (data.id) growthItem.id = data.id;
  if (typeof data.heightCm === 'number' && !isNaN(data.heightCm)) {
    growthItem.heightCm = data.heightCm;
  }
  if (typeof data.weightKg === 'number' && !isNaN(data.weightKg)) {
    growthItem.weightKg = data.weightKg;
  }
  if (data.remindMe) {
    // 3 months later
    const d = new Date(measuredOnIso);
    d.setMonth(d.getMonth() + 3);
    growthItem.nextMeasureOn = d.toISOString().slice(0, 10);
  }

  return growthItem;
};

export const buildMilestoneItemPayload = (data: {
  id?: string;
  title: string;
  achievedOn?: string | Date;
  type?: string;
  sharedToPulse?: boolean;
}) => {
  const achievedOnIso =
    toIsoDateString(data.achievedOn) || new Date().toISOString().slice(0, 10);

  const milestoneItem: Record<string, any> = {
    title: data.title.trim(),
    achievedOn: achievedOnIso,
    type: mapMilestoneTypeToEnum(data.type),
    sharedToPulse: data.sharedToPulse ?? true,
  };

  if (data.id) milestoneItem.id = data.id;

  return milestoneItem;
};

export const deriveVaccineStatus = (
  nextDueOn?: string | null,
): 'due' | 'upcoming' | 'done' => {
  if (!nextDueOn) return 'done';
  const dueDate = new Date(nextDueOn);
  if (isNaN(dueDate.getTime())) return 'done';
  const diffDays = (dueDate.getTime() - Date.now()) / 86400000;
  if (diffDays <= 30) return 'due';
  return diffDays <= 365 ? 'upcoming' : 'done';
};

export const normalizeVaccineStatus = (
  status?: string | null,
  nextDueOn?: string | null,
): 'due' | 'upcoming' | 'done' => {
  if (status) {
    const s = status.toLowerCase();
    if (s === 'due') return 'due';
    if (s === 'upcoming') return 'upcoming';
    if (s === 'complete' || s === 'done') return 'done';
  }
  return deriveVaccineStatus(nextDueOn);
};


/** The reminder choice the form offers for a saved lead time in days. */
export const mapDaysToRemindTiming = (days?: number): string => {
  if (days === 1) return '1 day before';
  if (days === 7) return '1 week before';
  if (days === 30) return '1 month before';
  return '2 weeks before';
};

/** True for a vaccine as the backend returns it (name, doses[]), not one already in form shape. */
export const isApiVaccineRecord = (v: any): boolean =>
  Boolean(v) && v.vaccineName === undefined && (v.name !== undefined || Array.isArray(v.doses));

/**
 * A saved vaccine, as the backend returns it, turned into what the Add/Edit form shows.
 * The form edits one dose: the newest, as the dose history lists it first.
 */
export const mapApiVaccineToForm = (v: any) => {
  const doses: any[] = Array.isArray(v?.doses) ? [...v.doses] : [];
  doses.sort((a, b) => String(b?.givenOn ?? '').localeCompare(String(a?.givenOn ?? '')));
  const latest = doses[0];
  const nextDueOn = typeof v?.nextDueOn === 'string' ? v.nextDueOn.slice(0, 10) : undefined;
  const leadDays: number[] = Array.isArray(v?.reminderLeadDays) ? v.reminderLeadDays : [];
  let nextDue = '';
  if (nextDueOn) {
    const [y, m] = nextDueOn.split('-');
    const idx = Number(m) - 1;
    if (idx >= 0 && idx < 12) nextDue = `${MONTH_NAMES[idx]} ${y}`;
  }
  return {
    form: {
      id: v?.id,
      vaccineName: v?.name ?? '',
      dose: mapEnumToDoseLabel(latest?.dose ?? v?.dose),
      dateGiven: formatDisplayDate(latest?.givenOn) || '',
      givenAt: latest?.givenAt ?? '',
      batchNumber: latest?.batchNumber ?? '',
      certificateName: latest?.certificateFileName ?? null,
      certificateUri: latest?.certificateUrl ?? null,
      nextDue,
      remindMe: leadDays.length > 0,
      remindTiming: mapDaysToRemindTiming(leadDays[0]),
      remindMemberIds: Array.isArray(v?.remindMemberIds) ? v.remindMemberIds : [],
    },
    doseId: latest?.id as string | undefined,
    nextDueOn,
  };
};

/**
 * "Last time: …" for the Add measurement screen, from the member's saved growth entries
 * (newest by measuredOn). Empty when nothing has been measured yet.
 */
export const describeLastMeasurement = (
  growth: any[] | null | undefined,
  unit: 'metric' | 'imperial' = 'metric',
): string => {
  if (!Array.isArray(growth) || growth.length === 0) return '';
  const latest = [...growth]
    .filter((g) => g && (g.heightCm != null || g.weightKg != null))
    .sort((a, b) => String(b.measuredOn ?? '').localeCompare(String(a.measuredOn ?? '')))[0];
  if (!latest) return '';
  const parts: string[] = [];
  if (latest.heightCm != null) {
    parts.push(
      unit === 'imperial'
        ? `${Math.round((Number(latest.heightCm) / 2.54) * 10) / 10} in`
        : `${Number(latest.heightCm)} cm`,
    );
  }
  if (latest.weightKg != null) {
    parts.push(
      unit === 'imperial'
        ? `${Math.round((Number(latest.weightKg) / 0.453592) * 10) / 10} lb`
        : `${Number(latest.weightKg)} kg`,
    );
  }
  const on = formatDisplayDate(latest.measuredOn);
  return `Last time: ${parts.join(' and ')}${on ? ` on ${on}` : ''}.`;
};

/**
 * A saved milestone with the same title (ignoring case and spacing) on the same day, other than
 * the one being edited. The backend adds every new entry it is sent, so the check is made here.
 */
export const findDuplicateMilestone = (
  saved: any[] | null | undefined,
  candidate: { id?: string; title: string; achievedOn: string },
) => {
  if (!Array.isArray(saved)) return undefined;
  const norm = (t: unknown) => String(t ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const title = norm(candidate.title);
  const day = candidate.achievedOn.slice(0, 10);
  return saved.find(
    (m) =>
      m &&
      m.id !== candidate.id &&
      norm(m.title) === title &&
      String(m.achievedOn ?? '').slice(0, 10) === day,
  );
};
