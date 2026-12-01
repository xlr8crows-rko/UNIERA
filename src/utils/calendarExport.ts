import { DeadlineItem, ScheduleSlot, Subject } from '../types/academic';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toICSDateTime(dateISO: string, timeHHMM: string): string {
  const [y, m, d] = dateISO.split('-');
  const [hh, mm] = (timeHHMM || '09:00').split(':');
  return `${y}${m}${d}T${pad2(Number(hh))}${pad2(Number(mm))}00`;
}

const ICS_DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function exportTimetableToICS(
  semesterName: string,
  schedule: ScheduleSlot[],
  subjects: Subject[]
): void {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const today = new Date();
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TermDesk//University Timetable//EN',
    `X-WR-CALNAME:TermDesk ${semesterName}`,
  ];

  for (const slot of schedule) {
    const subj = subjectMap.get(slot.subjectId);
    if (!subj) continue;
    // Find next occurrence of slot.dayOfWeek from today
    const diff = (slot.dayOfWeek - today.getDay() + 7) % 7;
    const firstDate = new Date(today);
    firstDate.setDate(today.getDate() + diff);
    const iso = `${firstDate.getFullYear()}-${pad2(firstDate.getMonth() + 1)}-${pad2(
      firstDate.getDate()
    )}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${slot.id}@termdesk.app`,
      `SUMMARY:${subj.code} ${subj.name} (${slot.classType})`,
      `LOCATION:${slot.room}`,
      `DESCRIPTION:Instructor: ${subj.instructor}`,
      `DTSTART:${toICSDateTime(iso, slot.startTime)}`,
      `DTEND:${toICSDateTime(iso, slot.endTime)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${ICS_DAY_CODES[slot.dayOfWeek]};COUNT=16`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `timetable-${semesterName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportDeadlinesToICS(
  semesterName: string,
  items: DeadlineItem[],
  subjects: Subject[]
): void {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TermDesk//Deadlines & Exams//EN',
    `X-WR-CALNAME:TermDesk Deadlines ${semesterName}`,
  ];

  for (const item of items) {
    if (item.status === 'Completed') continue;
    const subj = subjectMap.get(item.subjectId);
    const [hh, mm] = (item.dueTime || '09:30').split(':').map(Number);
    const endHour = Math.min(23, hh + (item.category === 'Major' || item.category === 'Mid-Sem' ? 2 : 1));
    const endTime = `${pad2(endHour)}:${pad2(mm)}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${item.id}@termdesk.app`,
      `SUMMARY:[${subj?.code ?? 'Course'}] ${item.title} (${item.category})`,
      `LOCATION:${item.location ?? 'Campus / LMS'}`,
      `DESCRIPTION:${item.notes ?? ''}`,
      `DTSTART:${toICSDateTime(item.dueDate, item.dueTime)}`,
      `DTEND:${toICSDateTime(item.dueDate, endTime)}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `deadlines-exams-${semesterName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
