/*!
 * app.js — Wastebook 화면. 셈은 waste.js, 이 파일은 입력·그리기·내보내기만 한다.
 */
import { analyze, toCsv, AXES, STAGES, rowVerdict, rowScore, stageState, flagsByAxis, fmtDate, diffDays, parseDate } from "./waste.js";
import { sample } from "../data/samples.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const EN = document.documentElement.getAttribute("data-lang") === "en";
const NF = new Intl.NumberFormat(EN ? "en-US" : "ko-KR");

let state = null;
let filter = "all";
let codeFilter = "all";

const d1 = (v) => Number(v).toFixed(1);
const clip = (s, n) => {
  const t = String(s || "");
  return t.length > n ? t.slice(0, n) + "…" : t;
};
const gapText = (v) => (v === null || v === undefined ? "—" : `${NF.format(v)}${EN ? "d" : "일"}`);
const qtyText = (v) => (v === null || v === undefined ? "—" : `${NF.format(v)}${EN ? " t" : "톤"}`);
const kindName = (k) => (k === "designated" ? (EN ? "Designated" : "지정") : k === "construction" ? (EN ? "Construction" : "건설") : k === "general" ? (EN ? "General" : "일반") : "—");

const T = {
  ko: {
    ready: (s) =>
      `폐기물 ${NF.format(s.stats.rows)}건 · 지정 ${NF.format(s.stats.designated)} · 일반 ${NF.format(s.stats.general)} · 건설 ${NF.format(s.stats.construction)} · 지적 ${NF.format(s.findings.length)}건 · 보관 초과 ${NF.format(s.stats.storageOver)} · 입력 지연 ${NF.format(s.stats.inputLate)} · 기준일 ${s.ruleDate}`,
    empty: "폐기물 대장을 기다리는 중입니다.",
    noDoc: "점검할 폐기물 대장이 없습니다.",
    badHeader: "머리글에서 사업장(또는 신고번호) 열을 찾지 못했습니다. 첫 줄에 열 이름을 적어 주세요.",
    emptyTable: "대장에 읽을 행이 없습니다.",
    scoreNote: (v) => `기준 ${v} · 신호 8`,
    axesNote: (n) => `${n} / 8 신호 만점`,
    sev: { high: "높음", med: "보통", low: "낮음" },
    noFindings: "지적한 자리가 없습니다. 남은 것은 다음 반출 계획과 관리대장 보존 확인입니다.",
    axes: AXES.reduce((o, s) => ({ ...o, [s.key]: s.ko }), {}),
    band: {
      ready: "보관 기한과 입력이 대장에 남아 있습니다. 인계번호와 허가증을 한 번 더 대조하세요.",
      partial: "기한은 대체로 지켰지만 고칠 자리가 남아 있습니다. 지적을 심각도 순으로 확인하세요.",
      blocked: "보관 기한이나 입력이 어긋났습니다. 다음 반출 전에 먼저 고치세요.",
    },
    verdict: {
      clear: "정상",
      register: "등록",
      classify: "구분",
      storage: "보관",
      manifest: "인계",
      handler: "수탁",
      completion: "처리",
      ledger: "대장",
      label: "표지",
    },
    mapNote: (n) => `인계 ${NF.format(n)}건의 남은 배점`,
    dueNote: (n) => `${NF.format(n)}건 · 날짜는 대장에 적힌 그대로`,
    dueEmpty: "표시할 기한이 없습니다.",
    dueLegend: "보관 45·60·90일, 인수·입력 2일을 넘긴 칸을 붉게 표시합니다. 처리 칸은 인계일에서 처리일까지, 입력 칸은 인수일에서 입력일까지입니다.",
    stageNote: (full, total) => `여덟 단계를 모두 채운 건 ${NF.format(full)} / ${NF.format(total)}건`,
    identNote: (n) => `${NF.format(n)}건 표시`,
    identHint: (n) => `사업장·보관·인계·처리량·입력을 한 줄에 놓았습니다. 문제 유형을 눌러 좁힐 수 있습니다. ${NF.format(n)}건이 조건에 맞습니다.`,
    identEmpty: "조건에 맞는 건이 없습니다.",
    fixEmpty: "지적이 없어 할 일 카드를 만들지 않았습니다. 대장을 그대로 두고 다음 반출을 준비하세요.",
    fixLost: (v) => `−${d1(v)}점`,
    fixNote: (n) => `지적 ${NF.format(n)}건을 심각도 순으로 놓았습니다.`,
    copied: "문장을 복사했습니다.",
    copyFail: "복사하지 못했습니다. 브라우저 권한을 확인하세요.",
    fileBig: "파일이 2MB를 넘습니다. 필요한 행만 잘라 붙여 주세요.",
    fileOk: (n) => `파일에서 ${NF.format(n)}행을 읽었습니다.`,
    fileError: "파일을 읽지 못했습니다.",
    exportNote: "내보냈습니다.",
    next: {
      register: "사업장명과 배출자 신고번호를 먼저 채우세요. 신고번호가 없으면 배출량 신고와 인계 기록을 맞출 수 없습니다.",
      classify: "구분(일반·지정·건설)과 종류를 적으세요. 구분이 없으면 45·60·90일 가운데 어느 기한을 적용할지 정할 수 없습니다.",
      storage: "보관 기한을 넘긴 건부터 반출하세요. 45·60·90일은 보관개시일부터 세며, 대장이 늦었다고 늘어나지 않습니다.",
      manifest: "인계번호와 인계량을 적고, 인수한 날부터 2일 이내에 입력하세요. 예약 입력한 경우 인수 뒤 확정 입력이 필요합니다.",
      handler: "처리업체와 허가번호를 적으세요. 사업장 자기 시설에서 처리했다면 비고에 '자가처리'라고 남기세요.",
      completion: "인계일보다 처리일이 앞서지 않았는지, 처리량이 인계량과 같은지 확인하고 처리 뒤 2일 이내에 입력하세요.",
      ledger: "관리대장을 전자 입력으로 남기거나 별지 제36호서식으로 기록하고, 마지막 기록일부터 3년간 보존하세요.",
      label: "지정폐기물 보관창고에 종류·총보관량·보관기간·관리책임자를 적은 황색 보관표지를 붙이세요.",
    },
    code: {
      site_missing: { title: (d) => `사업장명이 없는 행 ${NF.format(d.n)}건`, text: () => `사업장이 없으면 신고번호와 인계 기록을 붙일 수 없습니다.` },
      report_no_missing: { title: (d) => `배출자 신고번호가 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 신고 대상 사업장이면 사업 개시·발생일부터 1개월 이내에 신고하고 증명서를 받아야 합니다.` },
      kind_missing: { title: (d) => `폐기물 구분이 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 일반·지정·건설 가운데 무엇인지에 따라 보관 기한이 45·60·90일로 갈립니다.` },
      species_missing: { title: (d) => `폐기물 종류가 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 폐유·폐유기용제 같은 종류가 없으면 45일 대상인지 가릴 수 없습니다.` },
      form_missing: { title: (d) => `성상이 적히지 않은 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 액상·고상 구분은 보관 용기와 운반 차량을 정하는 데 쓰입니다.` },
      storage_missing: { title: (d) => `보관일수·보관시작일이 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 보관 기한을 셀 수 없습니다. 보관개시일이나 일수를 적으세요.` },
      storage_over: { title: (d) => `보관 기한을 넘긴 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — ${d.days}일 보관했습니다. 이 구분의 기준은 ${d.limit}일입니다(보관개시일부터).` },
      manifest_missing: { title: (d) => `인계일이 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 아직 창고에 있는지, 인계하고 적지 않은 것인지 확인하세요.` },
      manifest_no: { title: (d) => `인계번호가 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 전자 인계번호가 없으면 운반·처리 기록과 이어지지 않습니다.` },
      qty_missing: { title: (d) => `인계량이 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 인계량이 없으면 처리량과 맞출 수 없습니다.` },
      confirm_late: { title: (d) => `인수 확인이 2일을 넘긴 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 인계일부터 인수일까지 ${d.days}일입니다. 인수한 날부터 2일 이내에 입력해야 합니다.` },
      accept_missing: { title: (d) => `인수일이 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 운반자가 인수한 날짜를 남겨야 인계 사슬이 이어집니다.` },
      handler_missing: { title: (d) => `처리업체가 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 위탁처리라면 처리업체 이름과 허가번호가 있어야 합니다. 자가처리는 비고에 적으세요.` },
      permit_missing: { title: (d) => `처리업 허가번호가 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 폐기물처리업은 허가를 받아야 하므로 허가번호를 대장에 남깁니다.` },
      method_missing: { title: (d) => `처리방법이 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 소각·매립·재활용 가운데 무엇으로 처리했는지 적으세요.` },
      treat_missing: { title: (d) => `인계 뒤 처리 기록이 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 인계일부터 30일이 지났는데 처리일이 없습니다. 처리업체에 확인하세요.` },
      treat_order: { title: (d) => `처리일이 인계일보다 앞선 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 인계 전에 처리할 수 없습니다. 두 날짜를 다시 확인하세요.` },
      treat_qty: { title: (d) => `처리량이 인계량과 다른 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 인계 ${d.qty}톤, 처리 ${d.treat}톤입니다. 계량대 기록과 맞추세요.` },
      input_missing: { title: (d) => `처리 입력이 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 인수한 날부터 2일이 지났는데 입력일이 없습니다.` },
      input_late: { title: (d) => `인수 뒤 2일을 넘겨 입력한 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 인수일부터 입력일까지 ${d.days}일입니다.` },
      treat_input_late: { title: (d) => `처리 뒤 2일을 넘겨 입력한 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 처리일부터 입력일까지 ${d.days}일입니다.` },
      ledger_missing: { title: (d) => `관리대장이 미기재인 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 전자 입력도 서식 장부도 없으면 마지막 기록일부터 3년 보존을 확인할 수 없습니다.` },
      label_missing: { title: (d) => `지정폐기물 보관표지가 없는 행 ${NF.format(d.n)}건`, text: (d) => `“${d.sample}” — 보관창고에는 종류·총보관량·보관기간·관리책임자를 적은 황색 표지(60×40cm 이상)를 붙입니다.` },
    },
    report: (r) => {
      const s = r.stats;
      const top = r.findings.filter((f) => f.severity === "high").slice(0, 3).map((f) => T.ko.code[f.code].title({ n: f.rows.length }));
      return [
        `사업장 폐기물 ${NF.format(s.rows)}건(지정 ${NF.format(s.designated)}·일반 ${NF.format(s.general)}·건설 ${NF.format(s.construction)})을 여덟 신호로 점컀했습니다. ${d1(r.score)}점(${r.grade})이고 높음 ${NF.format(s.highCount)}·보통 ${NF.format(s.medCount)}·낮음 ${NF.format(s.lowCount)}건을 지적했습니다. 기준일은 ${r.ruleDate}입니다.`,
        `보관 기한을 넘긴 건 ${NF.format(s.storageOver)}건입니다. 지정폐기물 45·60일, 일반·건설 90일은 보관개시일부터 세며, 반출이 늦으면 기한이 늘어나지 않습니다.`,
        `인수·처리 입력이 2일을 넘긴 건 ${NF.format(s.inputLate)}건입니다. 인계번호가 없거나 처리업 허가번호가 빠진 건은 인계 사슬을 다시 세워야 합니다.`,
        `처리량이 인계량과 다른 건 ${NF.format(s.qtyOff)}건, 관리대장이 미기재인 건은 따로 표시했습니다. 계량대 기록과 전자 입력을 대조하세요.`,
        top.length
          ? `먼저 볼 것은 ${top.join(", ")}입니다. 고친 뒤 같은 대장을 다시 넣어 점수와 지적 수를 견주세요.`
          : `먼저 볼 지적이 없습니다. 다음 반출의 인계번호와 허가증을 대조하세요.`,
      ];
    },
  },
  en: {
    ready: (s) =>
      `${NF.format(s.stats.rows)} lots · ${NF.format(s.stats.designated)} designated · ${NF.format(s.stats.general)} general · ${NF.format(s.stats.construction)} construction · ${NF.format(s.findings.length)} findings · over storage ${NF.format(s.stats.storageOver)} · late entry ${NF.format(s.stats.inputLate)} · reference ${s.ruleDate}`,
    empty: "Waiting for a waste register.",
    noDoc: "There is no register to check.",
    badHeader: "No site (or report number) column was found in the header. Put column names on the first line.",
    emptyTable: "The register has no readable rows.",
    scoreNote: (v) => `rule ${v} · 8 signals`,
    axesNote: (n) => `${n} / 8 signals full`,
    sev: { high: "High", med: "Medium", low: "Low" },
    noFindings: "No place is off. What remains is the next collection and the ledger retention check.",
    axes: AXES.reduce((o, s) => ({ ...o, [s.key]: s.en }), {}),
    band: {
      ready: "Storage limits and entries are in the register. Match the manifest numbers and permits once more.",
      partial: "Limits mostly hold, but some places still need work. Read the findings by severity.",
      blocked: "A storage limit or an entry slipped. Fix these before the next collection.",
    },
    verdict: {
      clear: "Clear",
      register: "Register",
      classify: "Classify",
      storage: "Storage",
      manifest: "Manifest",
      handler: "Handler",
      completion: "Treatment",
      ledger: "Ledger",
      label: "Label",
    },
    mapNote: (n) => `Points left across ${NF.format(n)} lots`,
    dueNote: (n) => `${NF.format(n)} lots · dates as written in the register`,
    dueEmpty: "No limit to show.",
    dueLegend: "Cells past 45, 60 or 90 days of storage, or past two days for acceptance and entry, are marked in red. Treat runs from handover to treatment; entry runs from acceptance to entry.",
    stageNote: (full, total) => `Lots with all eight steps ${NF.format(full)} / ${NF.format(total)}`,
    identNote: (n) => `${NF.format(n)} shown`,
    identHint: (n) => `Site, storage, handover, treated quantity and entry on one line. Press a problem type to narrow it. ${NF.format(n)} match.`,
    identEmpty: "No lot matches the filter.",
    fixEmpty: "No finding, so no card to fix. Keep the register and prepare the next collection.",
    fixLost: (v) => `−${d1(v)} pts`,
    fixNote: (n) => `${NF.format(n)} findings, ordered by severity.`,
    copied: "Sentences copied.",
    copyFail: "Could not copy. Check the browser permission.",
    fileBig: "The file is over 2MB. Paste only the rows you need.",
    fileOk: (n) => `Read ${NF.format(n)} rows from the file.`,
    fileError: "Could not read the file.",
    exportNote: "Exported.",
    next: {
      register: "Fill in the site and the generator report number first. Without it the declaration and the handover record cannot be tied together.",
      classify: "Record the kind (general, designated, construction) and the species. Without the kind, the 45, 60 or 90 day limit cannot be chosen.",
      storage: "Send out the lots over their limit first. The 45, 60 and 90 days run from the day storage began and do not move because the register is late.",
      manifest: "Record the manifest number and quantity and enter it within two days of acceptance. A reserved entry still needs confirming after acceptance.",
      handler: "Record the contractor and permit number. When the site treats the waste in its own facility, write self-treatment in the note column.",
      completion: "Check that treatment did not precede handover and that the treated quantity matches, then enter it within two days of treatment.",
      ledger: "Keep the ledger electronically or on the prescribed form, and keep it for three years from the last entry.",
      label: "Put the yellow label with kind, total quantity, storage period and manager on the designated waste store (60×40cm or larger).",
    },
    code: {
      site_missing: { title: (d) => `${NF.format(d.n)} rows without a site`, text: () => `Without a site the report number and the handover record cannot be attached.` },
      report_no_missing: { title: (d) => `${NF.format(d.n)} rows without a report number`, text: (d) => `“${d.sample}” — a reporting site declares within one month of starting or first producing waste and keeps the certificate.` },
      kind_missing: { title: (d) => `${NF.format(d.n)} rows without a kind`, text: (d) => `“${d.sample}” — general, designated or construction decides whether the limit is 45, 60 or 90 days.` },
      species_missing: { title: (d) => `${NF.format(d.n)} rows without a species`, text: (d) => `“${d.sample}” — without the species (waste oil, waste solvent) the 45-day category cannot be found.` },
      form_missing: { title: (d) => `${NF.format(d.n)} rows without a form`, text: (d) => `“${d.sample}” — liquid or solid decides the container and the vehicle.` },
      storage_missing: { title: (d) => `${NF.format(d.n)} rows without storage days`, text: (d) => `“${d.sample}” — the storage limit cannot be counted. Add the storage start date or the days.` },
      storage_over: { title: (d) => `${NF.format(d.n)} rows over the storage limit`, text: (d) => `“${d.sample}” — stored ${d.days} days against a limit of ${d.limit} days.` },
      manifest_missing: { title: (d) => `${NF.format(d.n)} rows without a handover date`, text: (d) => `“${d.sample}” — check whether it is still in the store or left without a record.` },
      manifest_no: { title: (d) => `${NF.format(d.n)} rows without a manifest number`, text: (d) => `“${d.sample}” — without the electronic manifest number the transport and treatment records do not connect.` },
      qty_missing: { title: (d) => `${NF.format(d.n)} rows without a quantity`, text: (d) => `“${d.sample}” — without the handed-over quantity the treated quantity cannot be matched.` },
      confirm_late: { title: (d) => `${NF.format(d.n)} rows confirmed late`, text: (d) => `“${d.sample}” — ${d.days} days from handover to acceptance; the entry is due within two days of acceptance.` },
      accept_missing: { title: (d) => `${NF.format(d.n)} rows without an acceptance date`, text: (d) => `“${d.sample}” — the hauler's acceptance date keeps the chain intact.` },
      handler_missing: { title: (d) => `${NF.format(d.n)} rows without a contractor`, text: (d) => `“${d.sample}” — a contracted treatment needs the contractor and permit number; self-treatment goes in the note.` },
      permit_missing: { title: (d) => `${NF.format(d.n)} rows without a permit number`, text: (d) => `“${d.sample}” — waste treatment requires a permit, and the number belongs in the register.` },
      method_missing: { title: (d) => `${NF.format(d.n)} rows without a method`, text: (d) => `“${d.sample}” — record incineration, landfill or recycling.` },
      treat_missing: { title: (d) => `${NF.format(d.n)} rows with no treatment record`, text: (d) => `“${d.sample}” — 30 days from handover with no treatment date. Ask the contractor.` },
      treat_order: { title: (d) => `${NF.format(d.n)} rows treated before handover`, text: (d) => `“${d.sample}” — waste cannot be treated before it is handed over. Check both dates.` },
      treat_qty: { title: (d) => `${NF.format(d.n)} rows where treated differs from handed over`, text: (d) => `“${d.sample}” — ${d.qty} t handed over, ${d.treat} t treated. Match the weighbridge record.` },
      input_missing: { title: (d) => `${NF.format(d.n)} rows with no treatment entry`, text: (d) => `“${d.sample}” — two days past acceptance with no entry date.` },
      input_late: { title: (d) => `${NF.format(d.n)} rows entered late`, text: (d) => `“${d.sample}” — ${d.days} days from acceptance to entry.` },
      treat_input_late: { title: (d) => `${NF.format(d.n)} rows entered after treatment late`, text: (d) => `“${d.sample}” — ${d.days} days from treatment to entry.` },
      ledger_missing: { title: (d) => `${NF.format(d.n)} rows with no ledger`, text: (d) => `“${d.sample}” — with neither an electronic entry nor the paper form, the three-year retention cannot be shown.` },
      label_missing: { title: (d) => `${NF.format(d.n)} rows without a storage label`, text: (d) => `“${d.sample}” — the designated store carries a yellow label (60×40cm or larger) with kind, total quantity, period and manager.` },
    },
    report: (r) => {
      const s = r.stats;
      const top = r.findings.filter((f) => f.severity === "high").slice(0, 3).map((f) => T.en.code[f.code].title({ n: f.rows.length }));
      return [
        `${NF.format(s.rows)} lots (${NF.format(s.designated)} designated, ${NF.format(s.general)} general, ${NF.format(s.construction)} construction) were checked against eight signals. The register scores ${d1(r.score)} (${r.grade}) with ${NF.format(s.highCount)} high, ${NF.format(s.medCount)} medium and ${NF.format(s.lowCount)} low findings. The reference date is ${r.ruleDate}.`,
        `${NF.format(s.storageOver)} lots are over their storage limit. The 45, 60 and 90 days run from the day storage began and do not grow when collection is late.`,
        `${NF.format(s.inputLate)} lots were entered more than two days after acceptance or treatment. A missing manifest number or permit number breaks the chain and needs rebuilding.`,
        `${NF.format(s.qtyOff)} lots show a treated quantity different from the handed-over quantity, and the lots without a ledger are marked separately. Match the weighbridge record against the electronic entry.`,
        top.length
          ? `Start with ${top.join(", ")}. After fixing, put the same register back in and compare the score and the finding count.`
          : `Nothing to fix first. Match the next collection's manifest number and permit.`,
      ];
    },
  },
};

const t = T[EN ? "en" : "ko"];

function findingText(f) {
  const v = (f.values && f.values[0] && f.values[0].f) || {};
  const sampleName = (f.values && f.values[0] && f.values[0].name) || f.sample || "—";
  const data = {
    n: f.rows.length,
    sample: sampleName,
    days: null,
    limit: v.limit,
    qty: v.qty,
    treat: v.treatQty,
  };
  if (f.code === "storage_over") data.days = v.storeDays;
  if (f.code === "confirm_late") data.days = diffDays(v.handDate, v.acceptDate);
  if (f.code === "input_late") data.days = diffDays(v.acceptDate ?? v.handDate, v.inputDate);
  if (f.code === "treat_input_late") data.days = diffDays(v.treatDate, v.inputDate);
  const c = t.code[f.code] || { title: () => f.code, text: () => "" };
  return { title: c.title(data), text: c.text(data) };
}

function renderEmpty() {
  for (const id of ["#score", "#grade"]) $(id).textContent = "—";
  $("#gate").textContent = t.noDoc;
  $("#gate").dataset.pass = "0";
  for (const id of ["#c-high", "#c-med", "#c-low", "#k-rows", "#k-des", "#k-gen", "#k-over"]) $(id).textContent = "0";
  for (const id of ["#axis-bars", "#findings", "#row-chart", "#stage-grid", "#fix-cards", "#fix-list", "#report-body"]) $(id).innerHTML = "";
  $("#ident-table tbody").innerHTML = "";
  $("#due-table tbody").innerHTML = "";
  for (const id of ["#map-note", "#stage-note", "#due-note", "#due-legend", "#ident-note", "#ident-hint", "#fix-note", "#score-note", "#axes-note"]) $(id).textContent = "—";
  $("#ident-hint").textContent = "—";
}

function run() {
  state = analyze($("#doc-text").value);
  render();
}

function render() {
  const r = state;
  if (!r || r.ok === false) {
    if (r && r.error === "header") $("#input-status").textContent = t.badHeader;
    else if (r && r.error === "empty") $("#input-status").textContent = t.emptyTable;
    renderEmpty();
    return;
  }
  $("#input-status").textContent = t.ready(r);
  $("#score").textContent = d1(r.score);
  $("#grade").textContent = r.grade;
  $("#grade").dataset.grade = r.grade;
  $("#score-note").textContent = t.scoreNote(r.ruleDate);
  const full = r.axes.filter((a) => a.score >= a.max - 0.05).length;
  $("#axes-note").textContent = t.axesNote(full);
  $("#gate").textContent = t.band[r.band];
  $("#gate").dataset.pass = r.band === "ready" ? "1" : "0";
  $("#c-high").textContent = String(r.stats.highCount);
  $("#c-med").textContent = String(r.stats.medCount);
  $("#c-low").textContent = String(r.stats.lowCount);

  renderAxes(r);
  renderFindings(r);
  renderRowChart(r);
  renderDue(r);
  renderStages(r);
  renderIdentTable(r);
  renderFixes(r);
  renderReport(r);
}

function renderAxes(r) {
  const box = $("#axis-bars");
  box.innerHTML = "";
  for (const s of AXES) {
    const a = r.axes.find((x) => x.key === s.key);
    const row = document.createElement("div");
    row.className = "axis";
    row.dataset.on = a.score >= s.max - 0.05 ? "1" : "0";
    const name = document.createElement("span");
    name.className = "axis__name";
    name.textContent = t.axes[s.key];
    const track = document.createElement("span");
    track.className = "axis__track";
    const fill = document.createElement("i");
    fill.style.width = `${Math.max(0, Math.min(100, (a.score / s.max) * 100))}%`;
    track.appendChild(fill);
    const val = document.createElement("span");
    val.className = "axis__val";
    val.textContent = `${d1(a.score)} / ${s.max}`;
    row.append(name, track, val);
    box.appendChild(row);
  }
}

function renderFindings(r) {
  const box = $("#findings");
  box.innerHTML = "";
  const list = r.findings.filter((f) => filter === "all" || f.severity === filter);
  if (!list.length) {
    const li = document.createElement("li");
    li.className = "finding--empty";
    li.textContent = t.noFindings;
    box.appendChild(li);
    return;
  }
  for (const f of list) {
    const { title, text } = findingText(f);
    const li = document.createElement("li");
    li.dataset.sev = f.severity;
    const badge = document.createElement("span");
    badge.className = "sev";
    badge.dataset.sev = f.severity;
    badge.textContent = t.sev[f.severity];
    const body = document.createElement("div");
    body.className = "finding__body";
    const head = document.createElement("div");
    head.className = "finding__head";
    const h = document.createElement("b");
    h.className = "finding__title";
    h.textContent = title;
    head.appendChild(h);
    if (f.rows.length) {
      const where = document.createElement("span");
      where.className = "finding__line";
      where.textContent = EN
        ? `row ${f.rows.slice(0, 8).join(", ")}${f.rows.length > 8 ? ` +${f.rows.length - 8}` : ""}`
        : `행 ${f.rows.slice(0, 8).join(", ")}${f.rows.length > 8 ? ` 외 ${f.rows.length - 8}` : ""}`;
      head.appendChild(where);
    }
    const p = document.createElement("p");
    p.className = "finding__text";
    p.textContent = text;
    body.append(head, p);
    li.append(badge, body);
    box.appendChild(li);
  }
}

function renderRowChart(r) {
  const box = $("#row-chart");
  box.innerHTML = "";
  $("#map-note").textContent = t.mapNote(r.stats.rows);
  const rows = [...r.rows].sort((a, b) => rowScore(a.flags) - rowScore(b.flags));
  for (const row of rows) {
    const sc = rowScore(row.flags);
    const el = document.createElement("div");
    el.className = "srow";
    el.dataset.status = sc >= 90 ? "ok" : sc >= 75 ? "watch" : "tight";
    el.title = `${row.i}. ${row.siteRaw} — ${d1(sc)}`;
    const name = document.createElement("span");
    name.className = "srow__name";
    name.textContent = String(row.i).padStart(2, "0");
    const track = document.createElement("span");
    track.className = "srow__track";
    const fill = document.createElement("i");
    fill.style.width = `${Math.max(0, Math.min(100, sc))}%`;
    track.appendChild(fill);
    const mark = document.createElement("b");
    mark.className = "srow__cap";
    mark.style.left = "90%";
    track.appendChild(mark);
    const val = document.createElement("span");
    val.className = "srow__val";
    val.textContent = d1(sc);
    el.append(name, track, val);
    box.appendChild(el);
  }
  $("#k-rows").textContent = NF.format(r.stats.rows);
  $("#k-des").textContent = NF.format(r.stats.designated);
  $("#k-gen").textContent = NF.format(r.stats.general);
  $("#k-over").textContent = NF.format(r.stats.storageOver);
}

function renderDue(r) {
  const tb = $("#due-table tbody");
  tb.innerHTML = "";
  $("#due-note").textContent = r.rows.length ? t.dueNote(r.rows.length) : t.dueEmpty;
  $("#due-legend").textContent = t.dueLegend;
  for (const row of r.rows) {
    const f = row.flags;
    const acceptGap = f.acceptDate === null || f.handDate === null ? null : diffDays(f.handDate, f.acceptDate);
    const treatGap = f.treatDate === null || f.handDate === null ? null : diffDays(f.handDate, f.treatDate);
    const inputGap = f.inputDate === null ? null : diffDays(f.acceptDate ?? f.handDate ?? f.inputDate, f.inputDate);
    const tr = document.createElement("tr");
    if (f.storageOver || f.confirmLate || f.inputLate || f.treatInputLate || f.treatOrder) tr.dataset.k = "over";
    const cells = [
      [clip(row.siteRaw || row.reportNoRaw || "—", 20), ""],
      [kindName(f.kind), "type"],
      [f.storeDays === null ? "—" : gapText(f.storeDays), f.storageOver ? "over" : ""],
      [acceptGap === null ? "—" : gapText(acceptGap), f.confirmLate ? "over" : ""],
      [treatGap === null ? "—" : gapText(treatGap), f.treatOrder ? "over" : ""],
      [inputGap === null ? "—" : gapText(inputGap), f.inputLate || f.treatInputLate ? "over" : ""],
    ];
    for (const [text, cls] of cells) {
      const td = document.createElement("td");
      td.textContent = String(text);
      if (cls === "over") td.dataset.k = "over";
      if (cls === "type") td.className = "typecell";
      if (text !== "—" && cls !== "type") td.classList.add("num");
      tr.appendChild(td);
    }
    tb.appendChild(tr);
  }
}

function renderStages(r) {
  const box = $("#stage-grid");
  box.innerHTML = "";
  const head = document.createElement("div");
  head.className = "qhead";
  const h0 = document.createElement("span");
  h0.textContent = EN ? "Site" : "사업장";
  head.appendChild(h0);
  for (const st of STAGES) {
    const s = document.createElement("span");
    s.textContent = EN ? st.en : st.ko;
    head.appendChild(s);
  }
  const hVal = document.createElement("span");
  hVal.textContent = EN ? "Points" : "배점";
  head.appendChild(hVal);
  box.appendChild(head);

  let full = 0;
  for (const row of r.rows) {
    const st = stageState(row.flags);
    const filled = STAGES.filter((s) => st[s.key].on && !st[s.key].late).length;
    if (filled === 8) full += 1;
    const el = document.createElement("div");
    el.className = "qrow";
    el.dataset.k = filled === 8 ? "ok" : "short";
    el.title = `${row.i}. ${row.siteRaw} — ${t.verdict[rowVerdict(row.flags)]}`;
    const name = document.createElement("span");
    name.className = "qrow__name";
    name.textContent = clip(row.siteRaw || row.reportNoRaw || "—", 18);
    el.appendChild(name);
    for (const stage of STAGES) {
      const cell = document.createElement("span");
      cell.className = "cell";
      const s = st[stage.key];
      cell.dataset.k = s.late ? "late" : "stage";
      cell.dataset.on = s.on ? "1" : "0";
      cell.style.margin = "0 auto";
      cell.setAttribute("aria-label", `${EN ? stage.en : stage.ko}: ${s.late ? (EN ? "slipped" : "어긋남") : s.on ? (EN ? "on file" : "근거 있음") : EN ? "no evidence" : "근거 없음"}`);
      el.appendChild(cell);
    }
    const val = document.createElement("span");
    val.className = "qrow__val";
    val.textContent = d1(rowScore(row.flags));
    el.appendChild(val);
    box.appendChild(el);
  }
  $("#stage-note").textContent = t.stageNote(full, r.rows.length);
}

function renderIdentTable(r) {
  const tb = $("#ident-table tbody");
  tb.innerHTML = "";
  const rows = r.rows.filter((row) => (codeFilter === "all" ? true : codeFilter in flagsByAxis(row.flags)));
  $("#ident-note").textContent = t.identNote(rows.length);
  $("#ident-hint").textContent = t.identHint(rows.length);
  if (!rows.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 6;
    td.textContent = t.identEmpty;
    tr.appendChild(td);
    tb.appendChild(tr);
    return;
  }
  for (const row of rows) {
    const f = row.flags;
    const verdict = rowVerdict(f);
    const handGap = f.acceptDate === null || f.handDate === null ? null : diffDays(f.handDate, f.acceptDate);
    const inputGap = f.inputDate === null || f.handDate === null ? null : diffDays(f.acceptDate ?? f.handDate, f.inputDate);
    const cells = [
      [clip(row.siteRaw || row.reportNoRaw || "—", 20), ""],
      [f.storeDays === null ? "—" : gapText(f.storeDays), f.storageOver || f.storageMissing ? "bad" : "ok"],
      [f.manifestMissing ? "—" : f.manifestNoMissing ? (EN ? "no no." : "번호 없음") : handGap === null ? "—" : gapText(handGap), f.manifestNoMissing || f.confirmLate ? "bad" : ""],
      [f.treatQty === null ? "—" : qtyText(f.treatQty), f.treatQtyOff || f.treatOrder ? "bad" : ""],
      [inputGap === null ? "—" : gapText(inputGap), f.inputLate || f.treatInputLate || f.inputMissing ? "bad" : ""],
      [t.verdict[verdict] || verdict, verdict === "clear" ? "ok" : "bad"],
    ];
    const tr = document.createElement("tr");
    for (const [text, cls] of cells) {
      const td = document.createElement("td");
      td.textContent = String(text);
      if (cls) td.dataset.k = cls;
      tr.appendChild(td);
    }
    tb.appendChild(tr);
  }
}

function renderFixes(r) {
  const box = $("#fix-cards");
  box.innerHTML = "";
  const ranked = AXES.map((s) => ({ s, lost: Math.round((s.max - r.axes.find((x) => x.key === s.key).score) * 10) / 10 })).sort((x, y) => y.lost - x.lost);
  const top = ranked.filter((x) => x.lost > 0.05).slice(0, 3);
  if (!top.length) {
    const p = document.createElement("p");
    p.className = "hint";
    p.textContent = t.fixEmpty;
    box.appendChild(p);
  }
  top.forEach(({ s, lost }, i) => {
    const card = document.createElement("article");
    card.className = "fixcard";
    const num = document.createElement("span");
    num.className = "fixcard__num";
    num.textContent = String(i + 1).padStart(2, "0");
    const h = document.createElement("h3");
    h.textContent = t.axes[s.key];
    const lostEl = document.createElement("span");
    lostEl.className = "fixcard__lost";
    lostEl.textContent = t.fixLost(lost);
    const next = document.createElement("p");
    next.className = "fixcard__next";
    const n = t.next[s.key];
    next.textContent = typeof n === "function" ? n(r) : n;
    card.append(num, h, lostEl, next);
    box.appendChild(card);
  });

  const ol = $("#fix-list");
  ol.innerHTML = "";
  for (const f of r.findings.slice(0, 12)) {
    const { title, text } = findingText(f);
    const li = document.createElement("li");
    li.textContent = `${title} — ${text}`;
    ol.appendChild(li);
  }
  $("#fix-note").textContent = t.fixNote(r.findings.length);
}

function renderReport(r) {
  const ol = $("#report-body");
  ol.innerHTML = "";
  for (const line of t.report(r)) {
    const li = document.createElement("li");
    li.textContent = line;
    ol.appendChild(li);
  }
}

function reportText() {
  if (!state || state.ok === false) return "";
  return t.report(state).map((l, i) => `${i + 1}. ${l}`).join("\n");
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function copyText(text, statusEl) {
  try {
    await navigator.clipboard.writeText(text);
    statusEl.textContent = t.copied;
  } catch (e) {
    statusEl.textContent = t.copyFail;
  }
}

function useSample(kind, focus = true) {
  $("#doc-text").value = sample(kind, EN ? "en" : "ko");
  run();
  if (focus) $("#doc-text").focus({ preventScroll: true });
}

function wire() {
  $("#run-btn").addEventListener("click", run);
  $("#clear-btn").addEventListener("click", () => {
    $("#doc-text").value = "";
    state = null;
    renderEmpty();
    $("#input-status").textContent = t.empty;
    $("#doc-text").focus();
  });
  $("#sample-bad").addEventListener("click", () => useSample("bad"));
  $("#sample-bad-2").addEventListener("click", () => useSample("bad"));
  $("#sample-clean").addEventListener("click", () => useSample("clean"));

  $("#file-input").addEventListener("change", async (e) => {
    const file = (e.target.files || [])[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      $("#input-status").textContent = t.fileBig;
      return;
    }
    try {
      const text = await file.text();
      $("#doc-text").value = text;
      $("#input-status").textContent = t.fileOk(text.split(/\r?\n/).filter((l) => l.trim()).length - 1);
      run();
    } catch (err) {
      $("#input-status").textContent = t.fileError;
    }
  });

  $$(".seg").forEach((b) => {
    b.addEventListener("click", () => {
      filter = b.dataset.sev;
      $$(".seg").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (state && state.ok !== false) renderFindings(state);
    });
  });

  $$(".seg2[data-code]").forEach((b) => {
    b.addEventListener("click", () => {
      codeFilter = b.dataset.code;
      $$(".seg2[data-code]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (state && state.ok !== false) renderIdentTable(state);
    });
  });

  $("#copy-report").addEventListener("click", () => copyText(reportText(), $("#report-status")));
  $("#print-report").addEventListener("click", () => window.print());
  $("#export-txt").addEventListener("click", () => {
    download("wastebook-report.txt", `${reportText()}\n`, "text/plain;charset=utf-8");
    $("#report-status").textContent = t.exportNote;
  });
  $("#export-md").addEventListener("click", () => {
    const md = [`# ${EN ? "Wastebook report" : "Wastebook 점검 보고서"}`, "", ...t.report(state).map((l, i) => `${i + 1}. ${l}`), "", `- ${EN ? "Score" : "점수"}: ${d1(state.score)} (${state.grade})`, `- ${EN ? "Reference" : "기준일"}: ${state.ruleDate}`].join("\n");
    download("wastebook-report.md", md + "\n", "text/markdown;charset=utf-8");
    $("#report-status").textContent = t.exportNote;
  });
  $("#export-json").addEventListener("click", () => {
    const out = {
      tool: "wastebook",
      version: "1.0.0",
      ruleDate: state.ruleDate,
      score: state.score,
      grade: state.grade,
      band: state.band,
      stats: state.stats,
      axes: state.axes,
      findings: state.findings.map((f) => ({ code: f.code, severity: f.severity, rows: f.rows })),
      rows: state.rows.map((r) => ({
        i: r.i,
        site: r.siteRaw,
        reportNo: r.reportNoRaw,
        kind: r.flags.kind,
        species: r.speciesRaw,
        storeDays: r.flags.storeDays,
        limit: r.flags.limit,
        handDate: fmtDate(parseDate(r.handDateRaw)),
        manifestNo: r.manifestNoRaw,
        qty: r.flags.qty,
        handler: r.handlerRaw,
        permitNo: r.permitNoRaw,
        treatDate: fmtDate(r.flags.treatDate),
        treatQty: r.flags.treatQty,
        inputDate: fmtDate(r.flags.inputDate),
        verdict: rowVerdict(r.flags),
        score: rowScore(r.flags),
      })),
    };
    download("wastebook-report.json", JSON.stringify(out, null, 2) + "\n", "application/json;charset=utf-8");
    $("#report-status").textContent = t.exportNote;
  });
  $("#export-csv").addEventListener("click", () => {
    download("wastebook-register.csv", "\ufeff" + toCsv(state, EN ? "en" : "ko") + "\n", "text/csv;charset=utf-8");
    $("#report-status").textContent = t.exportNote;
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") run();
  });
}

wire();
useSample("bad", false);
