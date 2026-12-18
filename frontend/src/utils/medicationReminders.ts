import type { Prescription } from '@/types/expert.type';

export const PET_SYNC_EVENT = 'animora_pet_sync';

export interface MedicationReminderItem {
  prescriptionId: string;
  prescriptionCode: string;
  diagnosis: string;
  medicineNames: string[];
  dosageSummary: string;
  endDateIso: string;
  daysLeft: number;
}

function getTodayLocalIso(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getActiveMedicationReminders(
  prescriptions: Prescription[],
  referenceNow: Date = new Date()
): MedicationReminderItem[] {
  const todayMidnight = new Date(
    referenceNow.getFullYear(),
    referenceNow.getMonth(),
    referenceNow.getDate()
  ).getTime();

  const reminders: MedicationReminderItem[] = [];
  for (const rx of prescriptions) {
    if (!rx.lines || rx.lines.length === 0 || !rx.issuedAt) continue;
    const maxDays = Math.max(...rx.lines.map((l) => l.days || 0), 0);
    if (maxDays <= 0) continue;

    const [y, m, d] = rx.issuedAt.slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) continue;
    const startMs = new Date(y, m - 1, d).getTime();
    const endMs = startMs + maxDays * 24 * 60 * 60 * 1000;
    const daysLeft = Math.ceil((endMs - todayMidnight) / (1000 * 60 * 60 * 24));

    if (daysLeft >= 0) {
      const medicineNames = rx.lines.map((l) => l.medicineName || l.medicineId);
      const firstLine = rx.lines[0];
      const endDate = new Date(endMs);
      reminders.push({
        prescriptionId: rx.id,
        prescriptionCode: rx.code,
        diagnosis: rx.diagnosis,
        medicineNames,
        dosageSummary: `${firstLine.dosage} — ${firstLine.instruction}`,
        endDateIso: getTodayLocalIso(endDate),
        daysLeft,
      });
    }
  }
  return reminders;
}

