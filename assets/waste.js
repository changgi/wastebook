/*!
 * waste.js — 사업장 폐기물 배출·보관·인계·처리 대장의 셈.
 * 화면(app.js)은 이 파일의 analyze·toCsv·AXES·STAGES·classifyRow·rowVerdict·stageState 만 쓴다. 서버·외부 요청 없음.
 *
 * 근거
 *  · 「폐기물관리법」
 *    - 제13조: 폐기물의 처리 기준과 방법(시행규칙 별표 5에 보관 기한·보관표지·구분 보관을 정한다).
 *    - 제17조①: 사업장폐기물배출자는 모든 폐기물을 제13조의 기준과 방법에 맞게 처리해야 한다.
 *    - 제17조②: 지정폐기물 외 사업장폐기물을 1일 평균 100kg(배출시설) 또는 300kg 이상 배출하는 자,
 *      건설공사로 5톤 이상 배출하는 자는 종류와 발생량을 신고해야 한다(시행규칙 제18조 — 사업 개시·발생일부터 1개월 이내, 건설은 착공일까지).
 *    - 제18조: 폐기물 처리를 위탁하는 경우의 기준·절차. 인계·인수 사항은 전자정보처리프로그램(올바로시스템)에 입력한다.
 *    - 제25조: 폐기물처리업(수집·운반, 중간처분, 최종처분, 종합처분)은 허가를 받아야 한다.
 *    - 제36조: 배출자·처리업자 등은 장부를 갖추어 발생·배출·처리상황을 기록하고 마지막 기록일부터 3년간 보존한다.
 *      전자정보처리프로그램을 이용하는 경우에는 별도 장부를 두지 않아도 된다.
 *  · 「폐기물관리법 시행규칙」
 *    - 별표 5: 지정폐기물 중 폐산·폐알칼리·폐유·폐유기용제·폐촉매·폐흡착제·폐흡수제·폐농약·PCB 함유폐기물·
 *      폐수처리오니 중 유기성오니는 보관개시일부터 45일, 그 밖의 지정폐기물은 60일, 사업장일반폐기물과
 *      건설폐기물은 90일을 초과해 보관할 수 없다(소량·승인 등 예외 있음).
 *      지정폐기물 보관창고에는 종류·총보관량·보관기간·관리책임자·주의사항을 적은 황색 바탕 보관표지(60×40cm 이상)를 붙인다.
 *    - 별표 6: 배출자는 인계 전 확정·예약 입력하고, 운반자·처분·재활용자는 인수한 날부터 2일 이내 입력하며,
 *      처리한 뒤 2일 이내 처리량·처리일자를 입력한다.
 *    - 제58조: 사업장폐기물 관리대장은 별지 제36호서식이다.
 *
 * 이 도구는 대장에 적힌 수량과 날짜만 셉니다. 폐기물의 유해성 판정이나 처리업체의 적법성 심사를 대신하지 않으며,
 * 관할 지자체와 폐기물 처리 담당자의 확인이 우선입니다.
 */

export const VERSION = "1.0.0";
export const RULE_DATE = "2026-12-10";
export const TODAY = Date.UTC(2026, 11, 10);
export const DAY_MS = 86400000;

export const LIMITS = {
  generalDays: 90, // 시행규칙 별표 5 — 사업장일반폐기물
  constructionDays: 90, // 건설폐기물
  designatedAcuteDays: 45, // 폐산·폐알칼리·폐유·폐유기용제·폐촉매·폐흡착제·폐흡수제·폐농약·PCB·유기성오니
  designatedOtherDays: 60, // 그 밖의 지정폐기물
  inputDays: 2, // 별표 6 — 인수·처리 뒤 2일 이내 입력
  treatDays: 30, // 인계 뒤 30일이 지나도 처리 기록이 없으면 확인 대상
  qtyTolerance: 0.02, // 계량 오차 허용 2%
  keepYears: 3, // 법 제36조 — 장부 3년 보존
};

export const AXES = [
  { key: "register", ko: "배출자 등록", en: "Generator", max: 10 },
  { key: "classify", ko: "구분·성상", en: "Classification", max: 14 },
  { key: "storage", ko: "보관 기한", en: "Storage limit", max: 18 },
  { key: "manifest", ko: "전자인계", en: "Manifest", max: 18 },
  { key: "handler", ko: "수탁처리", en: "Handler", max: 12 },
  { key: "completion", ko: "처리·입력", en: "Treatment entry", max: 14 },
  { key: "ledger", ko: "관리대장", en: "Ledger", max: 8 },
  { key: "label", ko: "표지·구분 보관", en: "Labels", max: 6 },
];

export const STAGES = [
  { key: "register", ko: "등록", en: "Register" },
  { key: "classify", ko: "구분", en: "Classify" },
  { key: "storage", ko: "보관", en: "Store" },
  { key: "manifest", ko: "인계", en: "Handover" },
  { key: "handler", ko: "수탁", en: "Handler" },
  { key: "completion", ko: "처리", en: "Treat" },
  { key: "ledger", ko: "대장", en: "Ledger" },
  { key: "label", ko: "표지", en: "Label" },
];

const COLS = {
  site: ["사업장", "사업장명", "배출자", "업체명", "site", "generator", "facility"],
  reportNo: ["신고번호", "배출자신고번호", "신고", "관리번호", "report no", "registration", "generator no"],
  kind: ["구분", "폐기물구분", "종류구분", "분류", "kind", "class", "category"],
  species: ["종류", "폐기물종류", "품목", "species", "waste type", "type"],
  form: ["성상", "상태", "form", "state"],
  outDate: ["배출일", "발생일", "out date", "generated", "generated on"],
  storeDate: ["보관시작일", "보관개시일", "보관일", "store date", "storage start", "stored from"],
  storeDays: ["보관일수", "보관기간", "보관일", "storage days", "days stored"],
  handDate: ["인계일", "인계일자", "handover date", "handed over"],
  manifestNo: ["인계번호", "인계서번호", "전자인계번호", "manifest no", "manifest"],
  qty: ["인계량", "인계수량", "수량", "quantity", "qty"],
  handler: ["처리업체", "수탁업체", "처리자", "handler", "contractor"],
  permitNo: ["허가번호", "처리업허가번호", "허가", "permit no", "licence"],
  method: ["처리방법", "처분방법", "재활용", "method", "treatment"],
  acceptDate: ["인수일", "인수일자", "accept date", "accepted"],
  treatDate: ["처리일", "처리완료일", "treat date", "treated"],
  treatQty: ["처리량", "처리수량", "treated qty", "treated quantity"],
  inputDate: ["처리입력일", "입력일", "올바로입력", "input date", "entered"],
  ledger: ["관리대장", "대장", "장부", "ledger", "logbook"],
  label: ["표지", "보관표지", "표지판", "label", "sign"],
  note: ["비고", "메모", "사유", "note", "remark"],
};

const norm = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
const low = (s) => norm(s).toLowerCase();
const hkey = (s) => low(s).replace(/[\s·・.()\-_/[\]%]/g, "");

const NONE = /^(없음|없|무|미기재|미정|미해당|해당\s*없음|해당없음|비해당|no|none|n|-|—|na|n\/a|not set|not applicable)$/i;
const EMIT = /(\+|-|\+|물량|톤|t\b|kg|㎏|ton)/i;
const DESIGNATED = /(지정|designated|hazardous)/i;
const GENERAL = /(일반|사업장일반|general|municipal)/i;
const CONSTRUCTION = /(건설|construction|demolition)/i;
const ACUTE = /(폐산|폐알칼리|폐유(?!기용제)|폐유기용|폐촉매|폐흡착|폐흡수|폐농약|피시비|pcb|유기성|organic|waste acid|waste alkali|waste oil|waste solvent|catalyst|pesticide)/i;
const EXEMPT = /(예외|승인|소량|자가\s*처리|자가처리|전용\s*시설|exempt|approved|self-?treat)/i;
const SELF = /(자가\s*처리|자가처리|자체\s*처리|self-?treat|on-?site)/i;
const NO_LEDGER = /(미기재|없음|없|no|none|-|—)/i;
const LABEL_OFF = /(미부착|없음|없|누락|no|none|-|—)/i;
const LEDGER_OK = /(전자|올바로|입력|electronic|digital|allbaro)/i;

export function parseDate(raw) {
  const s = norm(raw);
  if (!s || NONE.test(s)) return null;
  let m = s.match(/^(\d{4})[.\-/년]\s*(\d{1,2})[.\-/월]\s*(\d{1,2})일?$/);
  if (m) {
    const y = +m[1],
      mo = +m[2],
      d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const t = Date.UTC(y, mo - 1, d);
    const back = new Date(t);
    if (back.getUTCDate() !== d || back.getUTCMonth() !== mo - 1) return null;
    return t;
  }
  m = s.match(/^(\d{1,2})[.\-/](\d{1,2})$/);
  if (m) {
    const t = Date.UTC(2026, +m[1] - 1, +m[2]);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

export function parseNumber(raw) {
  const s = norm(raw).replace(/,/g, "").replace(/(일|시간|명|건|개|kg|㎏|톤|t|days?)/gi, "").trim();
  if (!s || NONE.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function fmtDate(t) {
  if (t === null || t === undefined) return "";
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export const addDays = (t, n) => (t === null ? null : t + n * DAY_MS);
export const diffDays = (a, b) => (a === null || b === null ? null : Math.round((b - a) / DAY_MS));

export function parseCsvLine(line, delim) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (q) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

function headerMap(cells) {
  const map = {};
  cells.forEach((cell, idx) => {
    const k = hkey(cell);
    if (!k) return;
    for (const [field, aliases] of Object.entries(COLS)) {
      if (map[field] !== undefined) continue;
      if (aliases.some((a) => hkey(a) === k)) {
        map[field] = idx;
        return;
      }
    }
    for (const [field, aliases] of Object.entries(COLS)) {
      if (map[field] !== undefined) continue;
      if (aliases.some((a) => k.includes(hkey(a)) || hkey(a).includes(k))) {
        map[field] = idx;
        return;
      }
    }
  });
  return map;
}

export function parseTable(text) {
  const raw = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!raw) return { error: "empty" };
  const lines = raw.split("\n").filter((l) => l.trim());
  if (lines.length < 2) return { error: "rows" };
  const first = lines[0];
  const delim = first.includes("\t") ? "\t" : first.includes(",") ? "," : first.includes("|") ? "|" : "\t";
  const head = parseCsvLine(first, delim);
  const map = headerMap(head);
  if (map.site === undefined && map.reportNo === undefined) return { error: "header" };
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i], delim);
    const get = (f) => (map[f] === undefined ? "" : norm(cells[map[f]]));
    const site = get("site");
    const no = get("reportNo");
    if (!site && !no) continue;
    rows.push({
      i: rows.length + 1,
      siteRaw: site,
      reportNoRaw: no,
      kindRaw: get("kind"),
      speciesRaw: get("species"),
      formRaw: get("form"),
      outDateRaw: get("outDate"),
      storeDateRaw: get("storeDate"),
      storeDaysRaw: get("storeDays"),
      handDateRaw: get("handDate"),
      manifestNoRaw: get("manifestNo"),
      qtyRaw: get("qty"),
      handlerRaw: get("handler"),
      permitNoRaw: get("permitNo"),
      methodRaw: get("method"),
      acceptDateRaw: get("acceptDate"),
      treatDateRaw: get("treatDate"),
      treatQtyRaw: get("treatQty"),
      inputDateRaw: get("inputDate"),
      ledgerRaw: get("ledger"),
      labelRaw: get("label"),
      noteRaw: get("note"),
    });
  }
  if (!rows.length) return { error: "rows" };
  return { ok: true, rows };
}

export function kindOf(raw) {
  const s = norm(raw);
  if (!s) return null;
  if (CONSTRUCTION.test(s)) return "construction";
  if (DESIGNATED.test(s)) return "designated";
  if (GENERAL.test(s)) return "general";
  return null;
}

export function storageLimit(kind, species) {
  if (kind === "construction") return LIMITS.constructionDays;
  if (kind === "designated") return ACUTE.test(norm(species)) ? LIMITS.designatedAcuteDays : LIMITS.designatedOtherDays;
  return LIMITS.generalDays;
}

export function classifyRow(row) {
  const kind = kindOf(row.kindRaw);
  const self = SELF.test(norm(row.noteRaw));
  const exempt = EXEMPT.test(norm(row.noteRaw));
  const outDate = parseDate(row.outDateRaw);
  const storeDate = parseDate(row.storeDateRaw);
  const handDate = parseDate(row.handDateRaw);
  const acceptDate = parseDate(row.acceptDateRaw);
  const treatDate = parseDate(row.treatDateRaw);
  const inputDate = parseDate(row.inputDateRaw);
  const qty = parseNumber(row.qtyRaw);
  const treatQty = parseNumber(row.treatQtyRaw);
  let storeDays = parseNumber(row.storeDaysRaw);
  if (storeDays === null) storeDays = diffDays(storeDate ?? outDate, handDate);
  const limit = storageLimit(kind, row.speciesRaw);
  const overdue = (deadline) => deadline !== null && deadline < TODAY;
  const qtyOff = qty !== null && treatQty !== null && qty > 0 ? Math.abs(treatQty - qty) / qty > LIMITS.qtyTolerance : false;
  const treatInputLate = treatDate !== null && inputDate !== null && diffDays(treatDate, inputDate) > LIMITS.inputDays;

  const f = {
    kind,
    limit,
    storeDays,
    qty,
    treatQty,
    handDate,
    acceptDate,
    treatDate,
    inputDate,
    self,
    // register
    siteMissing: !norm(row.siteRaw),
    reportNoMissing: !norm(row.reportNoRaw) || NONE.test(norm(row.reportNoRaw)),
    // classify
    kindMissing: kind === null,
    speciesMissing: !norm(row.speciesRaw) || NONE.test(norm(row.speciesRaw)),
    formMissing: !norm(row.formRaw) || NONE.test(norm(row.formRaw)),
    // storage
    storageMissing: storeDays === null,
    storageOver: !exempt && storeDays !== null && storeDays > limit,
    // manifest
    manifestMissing: handDate === null,
    manifestNoMissing: !norm(row.manifestNoRaw) || NONE.test(norm(row.manifestNoRaw)),
    qtyMissing: qty === null || qty <= 0,
    confirmLate: handDate !== null && acceptDate !== null && diffDays(handDate, acceptDate) > LIMITS.inputDays,
    acceptMissing: handDate !== null && acceptDate === null,
    // handler
    handlerMissing: !self && (!norm(row.handlerRaw) || NONE.test(norm(row.handlerRaw))),
    permitMissing: !self && (!norm(row.permitNoRaw) || NONE.test(norm(row.permitNoRaw))),
    methodMissing: !norm(row.methodRaw) || NONE.test(norm(row.methodRaw)),
    // completion
    treatMissing: !self && treatDate === null && overdue(addDays(handDate, LIMITS.treatDays)),
    treatOrder: treatDate !== null && handDate !== null && treatDate < handDate,
    treatQtyOff: !self && qtyOff,
    inputMissing: !self && handDate !== null && inputDate === null && overdue(addDays(acceptDate ?? handDate, LIMITS.inputDays)),
    inputLate: !self && !treatInputLate && handDate !== null && inputDate !== null && diffDays(acceptDate ?? handDate, inputDate) > LIMITS.inputDays,
    treatInputLate: !self && treatInputLate,
    // ledger
    ledgerMissing: (() => {
      const v = norm(row.ledgerRaw);
      if (LEDGER_OK.test(v)) return false;
      return !v || NO_LEDGER.test(v);
    })(),
    // label
    labelMissing: kind === "designated" && (!norm(row.labelRaw) || LABEL_OFF.test(norm(row.labelRaw))),
  };
  return f;
}

const AXIS_FLAGS = {
  register: ["siteMissing", "reportNoMissing"],
  classify: ["kindMissing", "speciesMissing", "formMissing"],
  storage: ["storageMissing", "storageOver"],
  manifest: ["manifestMissing", "manifestNoMissing", "qtyMissing", "confirmLate", "acceptMissing"],
  handler: ["handlerMissing", "permitMissing", "methodMissing"],
  completion: ["treatMissing", "treatOrder", "treatQtyOff", "inputMissing", "inputLate", "treatInputLate"],
  ledger: ["ledgerMissing"],
  label: ["labelMissing"],
};

export function flagsByAxis(flags) {
  const out = {};
  for (const [axis, keys] of Object.entries(AXIS_FLAGS)) {
    const hit = keys.filter((k) => flags[k]);
    if (hit.length) out[axis] = hit;
  }
  return out;
}

export function stageState(flags) {
  const byAxis = flagsByAxis(flags);
  const evidence = {
    register: !flags.siteMissing && !flags.reportNoMissing,
    classify: !flags.kindMissing && !flags.speciesMissing,
    storage: !flags.storageMissing,
    manifest: !flags.manifestMissing,
    handler: flags.self || (!flags.handlerMissing && !flags.permitMissing),
    completion: flags.self || flags.treatDate !== null,
    ledger: !flags.ledgerMissing,
    label: flags.kind !== "designated" || !flags.labelMissing,
  };
  const out = {};
  for (const s of STAGES) out[s.key] = { on: !!evidence[s.key], late: s.key in byAxis };
  return out;
}

export function rowVerdict(flags) {
  const byAxis = flagsByAxis(flags);
  for (const a of AXES) if (a.key in byAxis) return a.key;
  return "clear";
}

export function rowScore(flags) {
  const byAxis = flagsByAxis(flags);
  return Math.round((100 - AXES.filter((a) => a.key in byAxis).reduce((s, a) => s + a.max, 0)) * 10) / 10;
}

const SEVERITY = {
  site_missing: "med",
  report_no_missing: "high",
  kind_missing: "high",
  species_missing: "med",
  form_missing: "low",
  storage_missing: "med",
  storage_over: "high",
  manifest_missing: "med",
  manifest_no: "low",
  qty_missing: "med",
  confirm_late: "med",
  accept_missing: "med",
  handler_missing: "high",
  permit_missing: "high",
  method_missing: "med",
  treat_missing: "high",
  treat_order: "high",
  treat_qty: "med",
  input_missing: "med",
  input_late: "med",
  treat_input_late: "med",
  ledger_missing: "med",
  label_missing: "med",
};

const CODE_MAP = {
  manifest_no_missing: "manifest_no",
  treat_qty_off: "treat_qty",
};

function codeOf(flag) {
  const snake = flag.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase()).replace(/^_/, "");
  return CODE_MAP[snake] || snake;
}

export function findingsOf(rows) {
  const map = new Map();
  for (const r of rows) {
    const f = classifyRow(r);
    const byAxis = flagsByAxis(f);
    for (const [axis, keys] of Object.entries(byAxis)) {
      for (const k of keys) {
        const code = codeOf(k);
        const entry = map.get(code) || {
          code,
          axis,
          severity: SEVERITY[code] || "low",
          rows: [],
          sample: r.siteRaw || `#${r.i}`,
          values: [],
        };
        entry.rows.push(r.i);
        if (entry.values.length < 6) entry.values.push({ i: r.i, name: r.siteRaw, f });
        map.set(code, entry);
      }
    }
  }
  const order = { high: 0, med: 1, low: 2 };
  return [...map.values()].sort(
    (a, b) => order[a.severity] - order[b.severity] || AXES.findIndex((x) => x.key === a.axis) - AXES.findIndex((x) => x.key === b.axis) || a.rows[0] - b.rows[0],
  );
}

export function gradeOf(score) {
  if (score >= 95) return "A+";
  if (score >= 85) return "A";
  if (score >= 75) return "B";
  if (score >= 65) return "C";
  return "D";
}

export function bandOf(score, hasHigh) {
  if (hasHigh || score < 75) return "blocked";
  if (score >= 95) return "ready";
  return "partial";
}

export function analyze(text) {
  const parsed = parseTable(text);
  if (parsed.error) return { error: parsed.error };
  const rows = parsed.rows;
  const findings = findingsOf(rows);
  const highCount = findings.filter((f) => f.severity === "high").length;
  const medCount = findings.filter((f) => f.severity === "med").length;
  const lowCount = findings.filter((f) => f.severity === "low").length;

  const axes = AXES.map((a) => {
    const affected = rows.filter((r) => a.key in flagsByAxis(classifyRow(r)));
    const lost = rows.length ? (a.max * affected.length) / rows.length : 0;
    return { key: a.key, max: a.max, score: Math.round((a.max - lost) * 10) / 10, affected: affected.length, applicable: rows.length };
  });

  const score = Math.round(axes.reduce((s, a) => s + a.score, 0) * 10) / 10;
  const stats = {
    rows: rows.length,
    general: rows.filter((r) => kindOf(r.kindRaw) === "general").length,
    designated: rows.filter((r) => kindOf(r.kindRaw) === "designated").length,
    construction: rows.filter((r) => kindOf(r.kindRaw) === "construction").length,
    clear: rows.filter((r) => rowVerdict(classifyRow(r)) === "clear").length,
    highCount,
    medCount,
    lowCount,
    storageOver: rows.filter((r) => classifyRow(r).storageOver).length,
    inputLate: rows.filter((r) => {
      const f = classifyRow(r);
      return f.inputLate || f.treatInputLate || f.confirmLate;
    }).length,
    permitMissing: rows.filter((r) => classifyRow(r).permitMissing).length,
    qtyOff: rows.filter((r) => classifyRow(r).treatQtyOff).length,
    sumQty: Math.round(rows.reduce((s, r) => s + (parseNumber(r.qtyRaw) || 0), 0) * 1000) / 1000,
    worst: rows.map((r) => ({ i: r.i, name: r.siteRaw, score: rowScore(classifyRow(r)) })).sort((a, b) => a.score - b.score)[0] || null,
  };
  return {
    ok: true,
    ruleDate: RULE_DATE,
    rows: rows.map((r) => ({ ...r, flags: classifyRow(r) })),
    axes,
    findings,
    stats,
    score,
    grade: gradeOf(score),
    band: bandOf(score, highCount > 0),
  };
}

const KIND_LABEL = {
  general: { ko: "일반", en: "General" },
  designated: { ko: "지정", en: "Designated" },
  construction: { ko: "건설", en: "Construction" },
};

export function toCsv(result, lang = "ko") {
  const en = lang === "en";
  const head = en
    ? ["No", "Site", "Report no", "Kind", "Species", "Form", "Generated", "Stored from", "Days stored", "Handed over", "Manifest no", "Qty", "Handler", "Permit no", "Method", "Accepted", "Treated", "Treated qty", "Entered", "Ledger", "Label", "Verdict", "Score", "Flags"]
    : ["연번", "사업장", "신고번호", "구분", "종류", "성상", "배출일", "보관시작일", "보관일수", "인계일", "인계번호", "인계량", "처리업체", "허가번호", "처리방법", "인수일", "처리일", "처리량", "처리입력일", "관리대장", "표지", "판정", "점수", "지적"];
  const lines = [head.join(",")];
  for (const r of result.rows) {
    const f = r.flags;
    const verdict = rowVerdict(f);
    const cells = [
      r.i,
      r.siteRaw,
      r.reportNoRaw,
      f.kind ? KIND_LABEL[f.kind][en ? "en" : "ko"] : "",
      r.speciesRaw,
      r.formRaw,
      fmtDate(parseDate(r.outDateRaw)),
      fmtDate(parseDate(r.storeDateRaw)),
      f.storeDays === null ? "" : f.storeDays,
      fmtDate(parseDate(r.handDateRaw)),
      r.manifestNoRaw,
      f.qty === null ? "" : f.qty,
      r.handlerRaw,
      r.permitNoRaw,
      r.methodRaw,
      fmtDate(f.acceptDate),
      fmtDate(f.treatDate),
      f.treatQty === null ? "" : f.treatQty,
      fmtDate(f.inputDate),
      r.ledgerRaw,
      r.labelRaw,
      verdict,
      rowScore(f),
      Object.keys(flagsByAxis(f)).join(" "),
    ];
    lines.push(cells.map((c) => (String(c).includes(",") ? `"${String(c).replace(/"/g, '""')}"` : c)).join(","));
  }
  return lines.join("\n");
}
