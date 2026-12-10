/*!
 * charter.js — 자치법규(조례·규칙) 입안·심사·공포 대장의 셈.
 * 화면(app.js)은 이 파일의 analyze·toCsv·AXES·STAGES·classifyRow·rowVerdict·stageOf 만 쓴다. 서버·외부 요청 없음.
 *
 * 근거
 *  · 「지방자치법」
 *    - 제28조: 지방자치단체는 법령의 범위에서 그 사무에 관한 조례를 제정할 수 있다. 주민의 권리 제한·의무 부과·벌칙은 법률의 위임이 있어야 한다.
 *    - 제32조①: 조례안이 의결되면 지방의회 의장은 의결된 날부터 5일 이내에 단체장에게 이송한다.
 *    - 제32조②: 단체장은 이송받은 조례안을 20일 이내에 공포한다.
 *    - 제32조③: 이의가 있으면 같은 기간에 이유를 붙여 환부하고 재의를 요구할 수 있다(일부·수정 재의 요구는 불가).
 *    - 제32조④: 재의 요구를 받으면 재적의원 과반수 출석과 출석의원 3분의 2 이상 찬성으로 전과 같은 의결을 하면 확정된다.
 *    - 제32조⑤·⑥: 기간 안에 공포하지도 재의를 요구하지도 않으면 확정되고, 확정 뒤 5일 이내에 공포하지 않으면 의장이 공포한다.
 *    - 제32조⑧: 조례와 규칙은 특별한 규정이 없으면 공포한 날부터 20일이 지나면 효력을 발생한다.
 *    - 제33조①: 공포는 해당 지방자치단체의 공보에 게재하는 방법으로 한다(의장 공포는 공보·일간신문 게재 또는 게시판 게시).
 *    - 제35조: 조례는 지방의회에서 이송된 날부터 5일 이내에, 규칙은 공포 예정일 15일 전에 전문을 첨부해 보고한다.
 *  · 「지방자치법 시행령」
 *    - 제28조: 조례·규칙심의회를 두고, 단체장이 제출하는 조례안·의회 의결을 거친 조례 공포안·규칙안을 심의·의결한다. 회의는 재적위원 과반수 찬성으로 의결한다.
 *    - 제29조: 공포문에 전문을 붙이고 제정·개정·폐지 뜻과 의회 의결 사실을 적는다.
 *    - 제31조: 공포일은 공보·일간신문이 발행된 날 또는 게시판에 게시된 날로 한다.
 *  · 「행정절차법」
 *    - 제41조·제42조①2호: 자치법규의 입법안은 예고하고, 공보를 통한 공고로 한다.
 *    - 제43조: 예고기간은 특별한 사정이 없으면 자치법규는 20일 이상으로 한다.
 *    - 제44조: 누구든지 의견을 제출할 수 있고, 행정청은 처리 결과를 통지한다.
 *  · 「지방자치법」 제120조: 의결이 월권·법령 위반·공익 침해면 이송받은 날부터 20일 이내에 재의를 요구할 수 있다.
 *
 * 이 도구는 대장에 적힌 날짜와 수만 셉니다. 조례의 내용이 법령에 맞는지 판단하지 않으며,
 * 법제 담당자의 법제심사와 의회의 의결이 우선입니다.
 */

export const VERSION = "1.0.0";
export const RULE_DATE = "2026-12-10";
export const TODAY = Date.UTC(2026, 11, 10);
export const DAY_MS = 86400000;

export const LIMITS = {
  noticeDays: 20, // 행정절차법 제43조 — 자치법규 20일 이상
  transferDays: 5, // 지방자치법 제32조①
  promulgateDays: 20, // 지방자치법 제32조②
  effectDays: 20, // 지방자치법 제32조⑧
  reportDays: 5, // 지방자치법 제35조 — 조례
  ruleReportLead: 15, // 지방자치법 제35조 — 규칙
  councilRatio: 0.5, // 시행령 제28조③ — 재적위원 과반수 찬성
  attendanceRatio: 0.5, // 지방자치법 제76조 — 재적의원 과반수 출석
  voteRatio: 0.5, // 출석의원 과반수 찬성
  overrideRatio: 2 / 3, // 재의결 — 출석의원 3분의 2 이상
};

export const AXES = [
  { key: "register", ko: "대장 등록", en: "Register", max: 10 },
  { key: "notice", ko: "입법예고", en: "Advance notice", max: 16 },
  { key: "council", ko: "심의회", en: "Deliberation", max: 14 },
  { key: "assembly", ko: "제출·의결", en: "Submission & vote", max: 16 },
  { key: "transfer", ko: "이송", en: "Transfer", max: 12 },
  { key: "promulgation", ko: "공포", en: "Promulgation", max: 16 },
  { key: "effect", ko: "효력", en: "Effect", max: 8 },
  { key: "report", ko: "보고·기재", en: "Reporting", max: 8 },
];

export const STAGES = [
  { key: "register", ko: "등록", en: "Register" },
  { key: "notice", ko: "예고", en: "Notice" },
  { key: "council", ko: "심의", en: "Review" },
  { key: "assembly", ko: "제출·의결", en: "Vote" },
  { key: "transfer", ko: "이송", en: "Transfer" },
  { key: "promulgation", ko: "공포", en: "Promulgate" },
  { key: "effect", ko: "시행", en: "Effect" },
  { key: "report", ko: "보고", en: "Report" },
];

const COLS = {
  name: ["법규명", "자치법규명", "조례명", "규칙명", "안건명", "name", "title", "ordinance"],
  type: ["구분", "종류", "법규구분", "type", "kind"],
  dept: ["소관부서", "담당부서", "부서", "제안부서", "dept", "department"],
  no: ["안번호", "의안번호", "관리번호", "번호", "no", "bill no", "number"],
  noticeDate: ["예고일", "입법예고일", "예고시작일", "notice date", "notice", "notice start"],
  noticeDays: ["예고기간", "예고일수", "예고기간일", "notice days", "notice period"],
  noticeEnd: ["예고종료일", "예고마감일", "notice end"],
  channel: ["예고매체", "공고매체", "게재", "게재매체", "매체", "channel", "medium", "notice channel"],
  councilDate: ["심의일", "심의회일", "심의회심의일", "council date", "deliberation date"],
  councilResult: ["심의결과", "심의", "결과", "council result", "result"],
  councilTotal: ["심의재적", "심의위원", "재적위원", "council total", "council members"],
  councilYes: ["심의찬성", "심의위찬성", "council yes", "council votes"],
  submitDate: ["제출일", "의회제출일", "안건제출일", "submit date", "submitted"],
  voteDate: ["의결일", "본회의의결일", "가결일", "vote date", "voted"],
  total: ["재적", "재적의원", "정원", "total", "seats"],
  present: ["출석", "출석의원", "attendance", "present"],
  yes: ["찬성", "찬성의원", "yes", "votes for"],
  transferDate: ["이송일", "집행부이송일", "이송", "transfer date", "transferred"],
  promulDate: ["공포일", "공포", "promulgation date", "promulgated"],
  promulNo: ["공포번호", "공포번호." , "promulgation no", "promulgation number", "gazette no"],
  effectDate: ["시행일", "효력발생일", "시행", "effective date", "in force"],
  reportDate: ["보고일", "보고", "보고일자", "report date", "reported"],
  note: ["비고", "메모", "사유", "note", "remark"],
};

const norm = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
const low = (s) => norm(s).toLowerCase();
const hkey = (s) => low(s).replace(/[\s·・.()\-_/[\]%]/g, "");

const NONE = /^(없음|없|무|미기재|미정|미해당|해당\s*없음|해당없음|비해당|no|none|n|-|—|na|n\/a|not set|not applicable)$/i;
const ORDINANCE = /(조례|ordinance)/i;
const RULE = /(규칙(?!\s*회)|^규칙$|rule(?!r))/i;
const AMEND = /(원안|수정|가결|보류|부결|as proposed|as drafted|approved|amended|withdrawn|rejected)/i;
const GAZETTE = /(공보|게시판|일간신문|관보|gazette|bulletin|board|newspaper)/i;
const EXEMPT = /(긴급|생략|예외|면제|exempt|urgent|omitted)/i;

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
  const s = norm(raw).replace(/,/g, "").replace(/(일|시간|명|건|개|days?)/gi, "").trim();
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
  if (map.name === undefined && map.no === undefined) return { error: "header" };
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i], delim);
    const get = (f) => (map[f] === undefined ? "" : norm(cells[map[f]]));
    const name = get("name");
    if (!name && !get("no")) continue;
    rows.push({
      i: rows.length + 1,
      nameRaw: name,
      typeRaw: get("type"),
      deptRaw: get("dept"),
      noRaw: get("no"),
      noticeDateRaw: get("noticeDate"),
      noticeDaysRaw: get("noticeDays"),
      noticeEndRaw: get("noticeEnd"),
      channelRaw: get("channel"),
      councilDateRaw: get("councilDate"),
      councilResultRaw: get("councilResult"),
      councilTotalRaw: get("councilTotal"),
      councilYesRaw: get("councilYes"),
      submitDateRaw: get("submitDate"),
      voteDateRaw: get("voteDate"),
      totalRaw: get("total"),
      presentRaw: get("present"),
      yesRaw: get("yes"),
      transferDateRaw: get("transferDate"),
      promulDateRaw: get("promulDate"),
      promulNoRaw: get("promulNo"),
      effectDateRaw: get("effectDate"),
      reportDateRaw: get("reportDate"),
      noteRaw: get("note"),
    });
  }
  if (!rows.length) return { error: "rows" };
  return { ok: true, rows };
}

export function typeOf(raw) {
  const s = norm(raw);
  if (!s) return null;
  if (ORDINANCE.test(s)) return "ordinance";
  if (RULE.test(s)) return "rule";
  return null;
}

export function classifyRow(row) {
  const type = typeOf(row.typeRaw);
  const isRule = type === "rule";
  const noticeDate = parseDate(row.noticeDateRaw);
  const noticeEnd = parseDate(row.noticeEndRaw);
  let noticeDays = parseNumber(row.noticeDaysRaw);
  if (noticeDays === null && noticeDate !== null && noticeEnd !== null) noticeDays = diffDays(noticeDate, noticeEnd);
  const councilDate = parseDate(row.councilDateRaw);
  const submitDate = parseDate(row.submitDateRaw);
  const voteDate = parseDate(row.voteDateRaw);
  const transferDate = parseDate(row.transferDateRaw);
  const promulDate = parseDate(row.promulDateRaw);
  const effectDate = parseDate(row.effectDateRaw);
  const reportDate = parseDate(row.reportDateRaw);
  const total = parseNumber(row.totalRaw);
  const present = parseNumber(row.presentRaw);
  const yes = parseNumber(row.yesRaw);
  const cTotal = parseNumber(row.councilTotalRaw) ?? total;
  const cYes = parseNumber(row.councilYesRaw) ?? yes;
  const exempt = EXEMPT.test(norm(row.noteRaw));
  const overdue = (deadline) => deadline !== null && deadline < TODAY;
  const noticeDeadline = addDays(noticeDate, LIMITS.noticeDays);

  const f = {
    type,
    isRule,
    noticeDate,
    noticeDays,
    noticeEnd,
    councilDate,
    submitDate,
    voteDate,
    transferDate,
    promulDate,
    effectDate,
    reportDate,
    total,
    present,
    yes,
    cTotal,
    cYes,
    // register
    nameMissing: !norm(row.nameRaw),
    typeMissing: type === null,
    deptMissing: !norm(row.deptRaw) || NONE.test(norm(row.deptRaw)),
    noMissing: !norm(row.noRaw) || NONE.test(norm(row.noRaw)),
    // notice — 행정절차법 제41조 단서(긴급·단순집행 등)는 비고의 사유로 면제
    noticeMissing: noticeDate === null && !exempt,
    noticeShort:
      !exempt &&
      ((noticeDays !== null && noticeDays < LIMITS.noticeDays) || (noticeDays === null && noticeEnd !== null && noticeDate !== null && diffDays(noticeDate, noticeEnd) < LIMITS.noticeDays)),
    noticeChannelOff: !!norm(row.channelRaw) && !GAZETTE.test(norm(row.channelRaw)),
    // council
    councilMissing: councilDate === null,
    councilResultMissing: !AMEND.test(norm(row.councilResultRaw)) && !NONE.test(norm(row.councilResultRaw)),
    councilQuorumFail:
      norm(row.councilTotalRaw) !== "" && norm(row.councilYesRaw) !== "" && cTotal !== null && cYes !== null && cYes <= cTotal * LIMITS.councilRatio,
    // assembly
    voteMissing: !isRule && submitDate !== null && voteDate === null && overdue(addDays(submitDate, 90)),
    votePending: !isRule && submitDate !== null && voteDate === null && !overdue(addDays(submitDate, 90)),
    submitMissing: !isRule && voteDate !== null && submitDate === null,
    submitOrder: !isRule && submitDate !== null && voteDate !== null && voteDate < submitDate,
    assemblyQuorumFail:
      !isRule &&
      total !== null &&
      present !== null &&
      yes !== null &&
      (present <= total * LIMITS.attendanceRatio || yes <= present * LIMITS.voteRatio),
    // transfer
    transferMissing: !isRule && transferDate === null && overdue(addDays(voteDate, LIMITS.transferDays)),
    transferLate: !isRule && voteDate !== null && transferDate !== null && diffDays(voteDate, transferDate) > LIMITS.transferDays,
    transferEarly: !isRule && voteDate !== null && transferDate !== null && transferDate < voteDate,
    // promulgation — 공포 기한(이송·심의 뒤 20일)이 지나야 '누락'으로 센다
    promulMissing:
      promulDate === null && overdue(addDays(isRule ? councilDate : transferDate, isRule ? 90 : LIMITS.promulgateDays)),
    promulLate: !isRule && promulDate !== null && transferDate !== null && diffDays(transferDate, promulDate) > LIMITS.promulgateDays,
    promulNoMissing: promulDate !== null && (!norm(row.promulNoRaw) || NONE.test(norm(row.promulNoRaw))),
    // effect
    effectMissing: effectDate === null && promulDate !== null,
    effectEarly:
      effectDate !== null && promulDate !== null && effectDate >= promulDate && diffDays(promulDate, effectDate) < LIMITS.effectDays,
    effectBeforePromul: effectDate !== null && promulDate !== null && effectDate < promulDate,
    // report
    reportMissing:
      reportDate === null &&
      (isRule ? promulDate !== null : overdue(addDays(transferDate, LIMITS.reportDays))),
    reportLate:
      reportDate !== null &&
      (isRule
        ? promulDate !== null && diffDays(reportDate, promulDate) < LIMITS.ruleReportLead
        : transferDate !== null && diffDays(transferDate, reportDate) > LIMITS.reportDays),
  };
  return f;
}

const AXIS_FLAGS = {
  register: ["nameMissing", "typeMissing", "deptMissing", "noMissing"],
  notice: ["noticeMissing", "noticeShort", "noticeChannelOff"],
  council: ["councilMissing", "councilResultMissing", "councilQuorumFail"],
  assembly: ["voteMissing", "votePending", "submitMissing", "submitOrder", "assemblyQuorumFail"],
  transfer: ["transferMissing", "transferLate", "transferEarly"],
  promulgation: ["promulMissing", "promulLate", "promulNoMissing"],
  effect: ["effectMissing", "effectEarly", "effectBeforePromul"],
  report: ["reportMissing", "reportLate"],
};

export function flagsByAxis(flags) {
  const out = {};
  for (const [axis, keys] of Object.entries(AXIS_FLAGS)) {
    const hit = keys.filter((k) => flags[k]);
    if (hit.length) out[axis] = hit;
  }
  return out;
}

export function stageOf(flags) {
  const byAxis = flagsByAxis(flags);
  const out = {};
  for (const s of STAGES) out[s.key] = !(s.key in byAxis);
  return out;
}

/** 단계 판 — 대장에 근거가 있는 단계(on)와, 그 단계에서 기한·정족수가 어긋난 단계(late)를 나눈다. */
export function stageState(flags) {
  const byAxis = flagsByAxis(flags);
  const evidence = {
    register: !flags.nameMissing && !flags.typeMissing,
    notice: flags.noticeDate !== null,
    council: flags.councilDate !== null,
    assembly: flags.isRule ? true : flags.voteDate !== null,
    transfer: flags.isRule ? true : flags.transferDate !== null,
    promulgation: flags.promulDate !== null,
    effect: flags.effectDate !== null,
    report: flags.reportDate !== null,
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
  name_missing: "high",
  type_missing: "high",
  dept_missing: "low",
  no_missing: "low",
  notice_missing: "med",
  notice_short: "high",
  notice_channel: "low",
  council_missing: "high",
  council_result: "low",
  council_quorum: "med",
  submit_missing: "med",
  vote_missing: "high",
  vote_pending: "low",
  submit_order: "high",
  assembly_quorum: "high",
  transfer_missing: "med",
  transfer_late: "high",
  transfer_early: "high",
  promul_missing: "high",
  promul_late: "high",
  promul_no: "med",
  effect_missing: "med",
  effect_early: "med",
  effect_before: "high",
  report_missing: "low",
  report_late: "med",
};

const AXIS_OF = {
  name_missing: "register",
  type_missing: "register",
  dept_missing: "register",
  no_missing: "register",
  notice_missing: "notice",
  notice_short: "notice",
  notice_channel: "notice",
  council_missing: "council",
  council_result: "council",
  council_quorum: "council",
  submit_missing: "assembly",
  vote_missing: "assembly",
  vote_pending: "assembly",
  submit_order: "assembly",
  assembly_quorum: "assembly",
  transfer_missing: "transfer",
  transfer_late: "transfer",
  transfer_early: "transfer",
  promul_missing: "promulgation",
  promul_late: "promulgation",
  promul_no: "promulgation",
  effect_missing: "effect",
  effect_early: "effect",
  effect_before: "effect",
  report_missing: "report",
  report_late: "report",
};

export function findingsOf(rows) {
  const map = new Map();
  for (const r of rows) {
    const f = classifyRow(r);
    const byAxis = flagsByAxis(f);
    for (const [axis, keys] of Object.entries(byAxis)) {
      for (const k of keys) {
        const code = k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase()).replace(/^_/, "");
        const mapKey = {
          notice_channel_off: "notice_channel",
          council_result_missing: "council_result",
          council_quorum_fail: "council_quorum",
          submit_order: "submit_order",
          assembly_quorum_fail: "assembly_quorum",
          transfer_early: "transfer_early",
          promul_no_missing: "promul_no",
          effect_before_promul: "effect_before",
        }[code] || code;
        const entry = map.get(mapKey) || {
          code: mapKey,
          axis,
          severity: SEVERITY[mapKey] || "low",
          rows: [],
          sample: r.nameRaw || `#${r.i}`,
          values: [],
        };
        entry.rows.push(r.i);
        if (entry.values.length < 6) entry.values.push({ i: r.i, name: r.nameRaw, f });
        map.set(mapKey, entry);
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
    const applicable = rows.filter((r) => (a.key === "assembly" || a.key === "transfer" ? typeOf(r.typeRaw) !== "rule" : true));
    const affected = applicable.filter((r) => a.key in flagsByAxis(classifyRow(r)));
    const lost = applicable.length ? (a.max * affected.length) / applicable.length : 0;
    return { key: a.key, max: a.max, score: Math.round((a.max - lost) * 10) / 10, affected: affected.length, applicable: applicable.length };
  });

  const score = Math.round(axes.reduce((s, a) => s + a.score, 0) * 10) / 10;
  const stats = {
    rows: rows.length,
    ordinances: rows.filter((r) => typeOf(r.typeRaw) === "ordinance").length,
    rules: rows.filter((r) => typeOf(r.typeRaw) === "rule").length,
    clear: rows.filter((r) => rowVerdict(classifyRow(r)) === "clear").length,
    highCount,
    medCount,
    lowCount,
    noticeShort: rows.filter((r) => classifyRow(r).noticeShort).length,
    transferLate: rows.filter((r) => classifyRow(r).transferLate).length,
    promulLate: rows.filter((r) => classifyRow(r).promulLate).length,
    quorumFail: rows.filter((r) => {
      const f = classifyRow(r);
      return f.assemblyQuorumFail || f.councilQuorumFail;
    }).length,
    effectEarly: rows.filter((r) => classifyRow(r).effectEarly).length,
    worst: rows.map((r) => ({ i: r.i, name: r.nameRaw, score: rowScore(classifyRow(r)) })).sort((a, b) => a.score - b.score)[0] || null,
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

const TYPE_LABEL = { ordinance: { ko: "조례", en: "Ordinance" }, rule: { ko: "규칙", en: "Rule" } };

export function toCsv(result, lang = "ko") {
  const en = lang === "en";
  const head = en
    ? ["No", "Name", "Type", "Department", "Bill no", "Notice date", "Notice days", "Council date", "Council result", "Submitted", "Voted", "Seats", "Present", "Yes", "Transferred", "Promulgated", "Promulgation no", "Effective", "Reported", "Verdict", "Score", "Flags"]
    : ["연번", "법규명", "구분", "소관부서", "안번호", "예고일", "예고기간", "심의일", "심의결과", "제출일", "의결일", "재적", "출석", "찬성", "이송일", "공포일", "공포번호", "시행일", "보고일", "판정", "점수", "지적"];
  const lines = [head.join(",")];
  for (const r of result.rows) {
    const f = r.flags;
    const verdict = r.verdict || rowVerdict(f);
    const cells = [
      r.i,
      r.nameRaw,
      f.type ? TYPE_LABEL[f.type][en ? "en" : "ko"] : "",
      r.deptRaw,
      r.noRaw,
      fmtDate(f.noticeDate),
      f.noticeDays === null ? "" : f.noticeDays,
      fmtDate(f.councilDate),
      r.councilResultRaw,
      fmtDate(f.submitDate),
      fmtDate(f.voteDate),
      f.total ?? "",
      f.present ?? "",
      f.yes ?? "",
      fmtDate(f.transferDate),
      fmtDate(f.promulDate),
      r.promulNoRaw,
      fmtDate(f.effectDate),
      fmtDate(f.reportDate),
      verdict,
      rowScore(f),
      Object.keys(flagsByAxis(f)).join(" "),
    ];
    lines.push(cells.map((c) => (String(c).includes(",") ? `"${String(c).replace(/"/g, '""')}"` : c)).join(","));
  }
  return lines.join("\n");
}
