import {
  AssessmentComponent,
  AttendanceEntry,
  GradingScaleType,
  Semester,
  Subject,
} from '../types/academic';

export interface GradeResult {
  percentage: number | null;
  scoredWeight: number;
  gradedWeightTotal: number;
  totalWeightConfigured: number;
  letter: string;
  gradePoint: number | null;
}

export interface GradeBand {
  minPercent: number;
  letter: string;
  point10: number;
  point4: number;
}

export const GRADE_BANDS: GradeBand[] = [
  { minPercent: 90, letter: 'O / A+', point10: 10, point4: 4.0 },
  { minPercent: 80, letter: 'A+', point10: 9, point4: 3.7 },
  { minPercent: 70, letter: 'A', point10: 8, point4: 3.3 },
  { minPercent: 60, letter: 'B+', point10: 7, point4: 3.0 },
  { minPercent: 50, letter: 'B', point10: 6, point4: 2.7 },
  { minPercent: 45, letter: 'C', point10: 5, point4: 2.3 },
  { minPercent: 40, letter: 'P', point10: 4, point4: 2.0 },
  { minPercent: 0, letter: 'F', point10: 0, point4: 0.0 },
];

export function mapPercentToGrade(
  percent: number,
  scale: GradingScaleType
): { letter: string; point: number } {
  const band = GRADE_BANDS.find((b) => percent >= b.minPercent) ?? GRADE_BANDS[GRADE_BANDS.length - 1];
  if (scale === '4-point') {
    const letter4 =
      percent >= 93
        ? 'A'
        : percent >= 90
        ? 'A-'
        : percent >= 87
        ? 'B+'
        : percent >= 83
        ? 'B'
        : percent >= 80
        ? 'B-'
        : percent >= 75
        ? 'C+'
        : percent >= 70
        ? 'C'
        : percent >= 60
        ? 'D'
        : 'F';
    const pt4 =
      percent >= 93
        ? 4.0
        : percent >= 90
        ? 3.7
        : percent >= 87
        ? 3.3
        : percent >= 83
        ? 3.0
        : percent >= 80
        ? 2.7
        : percent >= 75
        ? 2.3
        : percent >= 70
        ? 2.0
        : percent >= 60
        ? 1.0
        : 0.0;
    return { letter: letter4, point: pt4 };
  }
  return {
    letter: band.minPercent === 90 ? 'O' : band.letter,
    point: band.point10,
  };
}

export function computeSubjectGrade(
  subject: Subject,
  scale: GradingScaleType
): GradeResult {
  const totalWeightConfigured = subject.assessments.reduce(
    (sum, c) => sum + (c.weightage > 0 ? c.weightage : 0),
    0
  );

  let scoredWeight = 0;
  let gradedWeightTotal = 0;

  for (const comp of subject.assessments) {
    if (comp.obtainedMarks !== null && comp.maxMarks > 0 && comp.weightage > 0) {
      const ratio = Math.min(1.2, Math.max(0, comp.obtainedMarks / comp.maxMarks));
      scoredWeight += ratio * comp.weightage;
      gradedWeightTotal += comp.weightage;
    }
  }

  if (
    subject.manualGradePoint !== undefined &&
    subject.manualGradePoint !== null &&
    gradedWeightTotal === 0
  ) {
    return {
      percentage: null,
      scoredWeight: 0,
      gradedWeightTotal: 0,
      totalWeightConfigured,
      letter: 'Manual',
      gradePoint: subject.manualGradePoint,
    };
  }

  if (gradedWeightTotal === 0) {
    return {
      percentage: null,
      scoredWeight: 0,
      gradedWeightTotal: 0,
      totalWeightConfigured,
      letter: '—',
      gradePoint: null,
    };
  }

  // Projected overall percentage normalized to graded weight when semester is in progress,
  // or full total weight when all components are graded.
  const effectivePercent =
    gradedWeightTotal === totalWeightConfigured
      ? (scoredWeight / totalWeightConfigured) * 100
      : (scoredWeight / gradedWeightTotal) * 100;

  const mapped = mapPercentToGrade(effectivePercent, scale);
  return {
    percentage: Number(effectivePercent.toFixed(1)),
    scoredWeight: Number(scoredWeight.toFixed(2)),
    gradedWeightTotal,
    totalWeightConfigured,
    letter: mapped.letter,
    gradePoint:
      subject.manualGradePoint !== undefined && subject.manualGradePoint !== null
        ? subject.manualGradePoint
        : mapped.point,
  };
}

export function computeSemesterSGPA(
  subjects: Subject[],
  scale: GradingScaleType
): { sgpa: number | null; gradedCredits: number; totalCredits: number } {
  let weightedPoints = 0;
  let gradedCredits = 0;
  let totalCredits = 0;

  for (const subj of subjects) {
    totalCredits += subj.credits;
    const res = computeSubjectGrade(subj, scale);
    if (res.gradePoint !== null) {
      weightedPoints += subj.credits * res.gradePoint;
      gradedCredits += subj.credits;
    }
  }

  if (gradedCredits === 0) {
    return { sgpa: null, gradedCredits: 0, totalCredits };
  }

  return {
    sgpa: Number((weightedPoints / gradedCredits).toFixed(2)),
    gradedCredits,
    totalCredits,
  };
}

export function computeCGPA(
  semesters: Semester[],
  subjects: Subject[],
  scale: GradingScaleType,
  includeActive = true
): { cgpa: number | null; totalCredits: number } {
  const eligibleSemIds = new Set(
    semesters
      .filter((s) => (includeActive ? s.status !== 'upcoming' : s.status === 'completed'))
      .map((s) => s.id)
  );

  let weightedPoints = 0;
  let gradedCredits = 0;

  for (const subj of subjects) {
    if (!eligibleSemIds.has(subj.semesterId)) continue;
    const res = computeSubjectGrade(subj, scale);
    if (res.gradePoint !== null) {
      weightedPoints += subj.credits * res.gradePoint;
      gradedCredits += subj.credits;
    }
  }

  if (gradedCredits === 0) {
    return { cgpa: null, totalCredits: 0 };
  }

  return {
    cgpa: Number((weightedPoints / gradedCredits).toFixed(2)),
    totalCredits: gradedCredits,
  };
}

export function computeRequiredRemainingPercent(
  components: AssessmentComponent[],
  targetOverallPercent: number
): { neededPercent: number | null; remainingWeight: number; currentWeightedScore: number } {
  const totalWeight = components.reduce((s, c) => s + c.weightage, 0);
  if (totalWeight <= 0) {
    return { neededPercent: null, remainingWeight: 0, currentWeightedScore: 0 };
  }

  let currentScore = 0;
  let remainingWeight = 0;
  for (const c of components) {
    if (c.obtainedMarks !== null && c.maxMarks > 0) {
      currentScore += (c.obtainedMarks / c.maxMarks) * c.weightage;
    } else {
      remainingWeight += c.weightage;
    }
  }

  if (remainingWeight <= 0) {
    return {
      neededPercent: null,
      remainingWeight: 0,
      currentWeightedScore: Number(currentScore.toFixed(2)),
    };
  }

  const targetPoints = (targetOverallPercent / 100) * totalWeight;
  const neededFromRemaining = targetPoints - currentScore;
  const neededPercent = (neededFromRemaining / remainingWeight) * 100;

  return {
    neededPercent: Number(neededPercent.toFixed(1)),
    remainingWeight,
    currentWeightedScore: Number(currentScore.toFixed(2)),
  };
}

export interface AttendanceStats {
  attended: number;
  absent: number;
  cancelled: number;
  conducted: number;
  percentage: number | null;
  target: number;
  canSkip: number;
  needToAttend: number;
  status: 'safe' | 'warning' | 'shortage' | 'unlogged';
}

export function computeAttendanceStats(
  entries: AttendanceEntry[],
  targetPercent: number
): AttendanceStats {
  let attended = 0;
  let absent = 0;
  let cancelled = 0;

  for (const e of entries) {
    if (e.status === 'Present') attended += 1;
    else if (e.status === 'Absent') absent += 1;
    else if (e.status === 'Cancelled') cancelled += 1;
  }

  const conducted = attended + absent;
  if (conducted === 0) {
    return {
      attended: 0,
      absent: 0,
      cancelled,
      conducted: 0,
      percentage: null,
      target: targetPercent,
      canSkip: 0,
      needToAttend: 0,
      status: 'unlogged',
    };
  }

  const pct = (attended / conducted) * 100;
  const t = targetPercent / 100;

  let canSkip = 0;
  let needToAttend = 0;

  if (pct >= targetPercent) {
    // attended / (conducted + x) >= t  =>  x <= attended/t - conducted
    canSkip = Math.max(0, Math.floor(attended / t - conducted));
  } else {
    // (attended + y) / (conducted + y) >= t => y >= (t*conducted - attended)/(1 - t)
    needToAttend = t < 1 ? Math.max(1, Math.ceil((t * conducted - attended) / (1 - t))) : 0;
  }

  const status: AttendanceStats['status'] =
    pct >= targetPercent + 5
      ? 'safe'
      : pct >= targetPercent
      ? 'warning'
      : 'shortage';

  return {
    attended,
    absent,
    cancelled,
    conducted,
    percentage: Number(pct.toFixed(1)),
    target: targetPercent,
    canSkip,
    needToAttend,
    status,
  };
}

export function computeSyllabusProgress(subject: Subject): {
  completed: number;
  total: number;
  percent: number;
} {
  let total = 0;
  let completed = 0;
  for (const unit of subject.syllabusUnits) {
    for (const topic of unit.topics) {
      total += 1;
      if (topic.completed) completed += 1;
    }
  }
  return {
    completed,
    total,
    percent: total === 0 ? 0 : Math.round((completed / total) * 100),
  };
}
