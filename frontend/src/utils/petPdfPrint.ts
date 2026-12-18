import type { Language } from '@/types';
import type { MedicalRecord, Prescription } from '@/types/expert.type';
import {
  type CareRecord,
  type PetProfileEntity,
  type computeWeightTrend,
  formatDisplayDate,
  formatWeightNumber,
  getCareRecordStatusBadge,
  translateGender,
  translateSpecies,
} from '@/data/petProfilesData';

const PRINT_STYLES = [
  'body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1f2937; margin: 28px; line-height: 1.5; }',
  'header { border-bottom: 2px solid #7a1f2b; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: baseline; }',
  'h1 { font-size: 20px; color: #7a1f2b; margin: 0; }',
  'h2 { font-size: 14px; text-transform: uppercase; letter-spacing: .06em; color: #7a1f2b; margin: 22px 0 8px; }',
  '.meta { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 16px; background: #faf7f5; border: 1px solid #e5ddd6; border-radius: 10px; padding: 14px; font-size: 13px; }',
  'table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 6px; }',
  'th, td { border: 1px solid #e5e7eb; padding: 7px 10px; text-align: left; }',
  'th { background: #f9fafb; font-weight: 700; }',
  '.muted { color: #6b7280; font-style: italic; }',
  'footer { margin-top: 24px; font-size: 11px; color: #6b7280; border-top: 1px solid #e5e7eb; padding-top: 8px; }',
  '@media print { body { margin: 12mm; } }',
].join('\n');

function createEl<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  text?: string,
  className?: string
): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function appendTableSection(
  doc: Document,
  parent: HTMLElement,
  title: string,
  headers: string[],
  rows: string[][],
  emptyText: string
): void {
  parent.appendChild(createEl(doc, 'h2', title));
  const table = doc.createElement('table');
  const thead = doc.createElement('thead');
  const headerTr = doc.createElement('tr');
  for (const h of headers) {
    headerTr.appendChild(createEl(doc, 'th', h));
  }
  thead.appendChild(headerTr);
  table.appendChild(thead);

  const tbody = doc.createElement('tbody');
  if (rows.length === 0) {
    const emptyTr = doc.createElement('tr');
    const td = createEl(doc, 'td', emptyText, 'muted');
    td.colSpan = headers.length;
    emptyTr.appendChild(td);
    tbody.appendChild(emptyTr);
  } else {
    for (const cells of rows) {
      const tr = doc.createElement('tr');
      cells.forEach((cell, idx) => {
        const td = doc.createElement('td');
        if (idx === 1) {
          td.appendChild(createEl(doc, 'strong', cell));
        } else {
          td.textContent = cell;
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    }
  }
  table.appendChild(tbody);
  parent.appendChild(table);
}

/**
 * Mở bản in HTML chuẩn A4 bằng DOM API thuần (`createElement` + `textContent`, không dùng `document.write`/`innerHTML`)
 * để người dùng lưu thành PDF thật, an toàn tuyệt đối XSS.
 * Ẩn thông tin liên hệ chủ nuôi và không chứa trường microchip (v1.5).
 */
export function exportPetHealthRecordPrintPdf(params: {
  pet: PetProfileEntity;
  lang: Language;
  weightTrend: ReturnType<typeof computeWeightTrend>;
  petRecords: CareRecord[];
  medicalRecords: MedicalRecord[];
  prescriptions: Prescription[];
}): boolean {
  if (typeof window === 'undefined') return false;
  const { pet, lang, weightTrend, petRecords, medicalRecords, prescriptions } = params;
  const isVi = lang === 'vi';

  const printWin = window.open('', '_blank', 'width=840,height=920');
  if (!printWin) return false;

  const doc = printWin.document;
  doc.title = `Sổ sức khỏe - ${pet.name} | Animora`;

  const styleEl = doc.createElement('style');
  styleEl.textContent = PRINT_STYLES;
  doc.head.replaceChildren(styleEl);

  const body = doc.body;
  body.replaceChildren();

  const header = doc.createElement('header');
  header.appendChild(
    createEl(doc, 'h1', `ANIMORA — ${isVi ? 'SỔ SỨC KHỎE THÚ CƯNG' : 'PET HEALTH PASSPORT'}`)
  );
  const dateSpan = createEl(
    doc,
    'span',
    formatDisplayDate(new Date().toISOString().slice(0, 10), lang)
  );
  dateSpan.style.fontSize = '12px';
  dateSpan.style.color = '#6b7280';
  header.appendChild(dateSpan);
  body.appendChild(header);

  const meta = createEl(doc, 'section', undefined, 'meta');
  const metaRows: Array<[string, string]> = [
    [isVi ? 'Tên thú cưng' : 'Pet Name', pet.name],
    [
      isVi ? 'Loài & Giới tính' : 'Species & Gender',
      `${translateSpecies(pet.species, lang)} · ${translateGender(pet.gender, lang)}`,
    ],
    [isVi ? 'Giống' : 'Breed', pet.breed],
    [
      isVi ? 'Tuổi / Ngày sinh' : 'Age / DOB',
      `${pet.age} (${formatDisplayDate(pet.birthDate, lang)})`,
    ],
    [isVi ? 'Cân nặng hiện tại' : 'Current Weight', weightTrend.formattedLatest || pet.weight],
    [
      isVi ? 'Triệt sản' : 'Neutered',
      pet.neutered
        ? isVi
          ? 'Đã triệt sản'
          : 'Neutered'
        : isVi
        ? 'Chưa triệt sản'
        : 'Not neutered',
    ],
    [isVi ? 'Dị ứng' : 'Allergies', pet.allergies || (isVi ? 'Không có' : 'None')],
    [
      isVi ? 'Hành vi & lưu ý' : 'Behavior & Safety',
      pet.specialBehavior || (isVi ? 'Chưa ghi nhận' : 'None recorded'),
    ],
  ];
  for (const [label, value] of metaRows) {
    const row = doc.createElement('div');
    row.appendChild(createEl(doc, 'strong', `${label}: `));
    row.appendChild(doc.createTextNode(value));
    meta.appendChild(row);
  }
  body.appendChild(meta);

  appendTableSection(
    doc,
    body,
    isVi ? 'Lịch sử cân nặng (6 lần gần nhất)' : 'Weight History (Last 6)',
    [isVi ? 'Ngày cân' : 'Date', isVi ? 'Cân nặng' : 'Weight'],
    weightTrend.lastSix.map((w) => [
      formatDisplayDate(w.date, lang),
      `${formatWeightNumber(w.kg, lang)} kg`,
    ]),
    '—'
  );

  appendTableSection(
    doc,
    body,
    isVi ? 'Lịch sử tiêm chủng & chăm sóc' : 'Vaccination & Care History',
    [
      isVi ? 'Ngày' : 'Date',
      isVi ? 'Hạng mục' : 'Item',
      isVi ? 'Trạng thái' : 'Status',
      isVi ? 'Hẹn kế tiếp' : 'Next Due',
    ],
    petRecords.map((r) => {
      const badge = getCareRecordStatusBadge(r, lang, new Date());
      return [
        formatDisplayDate(r.date, lang),
        r.name,
        badge.label,
        r.nextDueDate ? formatDisplayDate(r.nextDueDate, lang) : '—',
      ];
    }),
    isVi ? 'Chưa có lịch sử chăm sóc.' : 'No care records yet.'
  );

  if (medicalRecords.length > 0) {
    appendTableSection(
      doc,
      body,
      isVi ? 'Bệnh án chuyên môn (Bác sĩ cập nhật)' : 'Veterinary Medical Records',
      [
        isVi ? 'Ngày khám' : 'Date',
        isVi ? 'Chẩn đoán & Sinh hiệu' : 'Diagnosis & Vitals',
        isVi ? 'Triệu chứng' : 'Symptoms',
        isVi ? 'Phác đồ / Lời dặn' : 'Plan / Advice',
      ],
      medicalRecords.map((m) => [
        formatDisplayDate(m.date, lang),
        `${m.diagnosis}${m.weightKg ? ` (${m.weightKg}kg` : ''}${m.temperatureC ? `, ${m.temperatureC}°C)` : m.weightKg ? ')' : ''}`,
        m.symptoms || '—',
        [
          m.doctorAdvice || m.planTreatment || m.note || '',
          m.revisitDate ? `${isVi ? 'Tái khám' : 'Follow-up'}: ${formatDisplayDate(m.revisitDate, lang)}` : '',
        ]
          .filter(Boolean)
          .join(' • ') || '—',
      ]),
      '—'
    );
  }

  if (prescriptions.length > 0) {
    appendTableSection(
      doc,
      body,
      isVi ? 'Đơn thuốc của Bác sĩ' : 'Doctor Prescriptions',
      [
        isVi ? 'Mã đơn & Ngày kê' : 'Code & Date',
        isVi ? 'Chẩn đoán' : 'Diagnosis',
        isVi ? 'Thuốc chỉ định (Tên × SL • Liều dùng)' : 'Prescribed Medicines',
        isVi ? 'Trạng thái' : 'Status',
      ],
      prescriptions.map((rx) => [
        `${rx.code} (${formatDisplayDate(rx.issuedAt.slice(0, 10), lang)})`,
        rx.diagnosis,
        (rx.lines || [])
          .map(
            (l) =>
              `${l.medicineName || l.medicineId} × ${Math.max(1, Number(l.quantity ?? 1))} ${l.unit || 'đơn vị'} (${l.dosage}, ${l.days} ngày — ${l.instruction})`
          )
          .join('; ') || '—',
        String(rx.counterPaymentStatus || '').toUpperCase() === 'PAID_AT_COUNTER'
          ? isVi
            ? 'Đã thu tại quầy'
            : 'Paid at counter'
          : isVi
            ? 'Chờ thanh toán tại quầy'
            : 'Pending',
      ]),
      '—'
    );
  }

  body.appendChild(
    createEl(
      doc,
      'footer',
      isVi
        ? 'Xuất từ Sổ Sức Khỏe Điện Tử Animora (Thông tin liên hệ chủ nuôi đã được ẩn theo chính sách bảo mật).'
        : 'Exported from Animora Digital Health Passport (Owner contact information hidden for privacy).'
    )
  );

  printWin.focus();
  setTimeout(() => {
    printWin.print();
  }, 250);
  return true;
}
