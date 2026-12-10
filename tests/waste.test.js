import { describe, it, expect } from "vitest";
import {
  analyze,
  parseDate,
  parseNumber,
  parseTable,
  parseCsvLine,
  classifyRow,
  rowVerdict,
  rowScore,
  stageState,
  flagsByAxis,
  fmtDate,
  diffDays,
  addDays,
  kindOf,
  storageLimit,
  gradeOf,
  bandOf,
  toCsv,
  AXES,
  STAGES,
  LIMITS,
  RULE_DATE,
} from "../assets/waste.js";
import { SAMPLE_BAD_KO, SAMPLE_CLEAN_KO, SAMPLE_BAD_EN, SAMPLE_CLEAN_EN } from "../data/samples.js";

const HEAD = ["사업장", "신고번호", "구분", "종류", "성상", "배출일", "보관시작일", "보관일수", "인계일", "인계번호", "인계량", "처리업체", "허가번호", "처리방법", "인수일", "처리일", "처리량", "처리입력일", "관리대장", "표지", "비고"];
const row = (over = {}) => ({
  ...{
    siteRaw: "테스트 사업장",
    reportNoRaw: "2026-성남-0001",
    kindRaw: "지정",
    speciesRaw: "폐유",
    formRaw: "액상",
    outDateRaw: "2026-08-03",
    storeDateRaw: "2026-08-03",
    storeDaysRaw: "30",
    handDateRaw: "2026-09-02",
    manifestNoRaw: "OLB-000001",
    qtyRaw: "1.0",
    handlerRaw: "청솔환경",
    permitNoRaw: "경기-0455",
    methodRaw: "소각",
    acceptDateRaw: "2026-09-02",
    treatDateRaw: "2026-09-09",
    treatQtyRaw: "1.0",
    inputDateRaw: "2026-09-03",
    ledgerRaw: "전자",
    labelRaw: "부착",
    noteRaw: "",
  },
  ...over,
  i: 1,
});
const text = (rows) => [HEAD.join("\t"), ...rows.map((r) => HEAD.map((h) => r[h] ?? "").join("\t"))].join("\n");
const base = { 사업장: "테스트 사업장", 신고번호: "2026-1", 구분: "지정", 종류: "폐유", 성상: "액상", 배출일: "2026-08-03", 보관시작일: "2026-08-03", 보관일수: "30", 인계일: "2026-09-02", 인계번호: "OLB-1", 인계량: "1.0", 처리업체: "청솔환경", 허가번호: "경기-0455", 처리방법: "소각", 인수일: "2026-09-02", 처리일: "2026-09-09", 처리량: "1.0", 처리입력일: "2026-09-03", 관리대장: "전자", 표지: "부착", 비고: "" };

const bad = analyze(SAMPLE_BAD_KO);
const clean = analyze(SAMPLE_CLEAN_KO);
const badEn = analyze(SAMPLE_BAD_EN);
const cleanEn = analyze(SAMPLE_CLEAN_EN);

describe("값 해석", () => {
  it("날짜를 읽는다", () => {
    expect(parseDate("2026-09-10")).toBe(Date.UTC(2026, 8, 10));
    expect(parseDate("2026.9.1")).toBe(Date.UTC(2026, 8, 1));
    expect(parseDate("2026년 9월 1일")).toBe(Date.UTC(2026, 8, 1));
    expect(parseDate("")).toBeNull();
    expect(parseDate("없음")).toBeNull();
    expect(parseDate("2026-02-31")).toBeNull();
  });
  it("수량과 일수를 읽는다", () => {
    expect(parseNumber("1.8")).toBe(1.8);
    expect(parseNumber("2,400")).toBe(2400);
    expect(parseNumber("28톤")).toBe(28);
    expect(parseNumber("52일")).toBe(52);
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("—")).toBeNull();
  });
  it("구분을 가린다", () => {
    expect(kindOf("지정")).toBe("designated");
    expect(kindOf("사업장일반")).toBe("general");
    expect(kindOf("건설")).toBe("construction");
    expect(kindOf("Designated")).toBe("designated");
    expect(kindOf("Construction")).toBe("construction");
    expect(kindOf("")).toBeNull();
  });
  it("종류별 보관 기한이 별표 5와 맞는다", () => {
    expect(storageLimit("designated", "폐유")).toBe(45);
    expect(storageLimit("designated", "폐유기용제")).toBe(45);
    expect(storageLimit("designated", "폐수처리오니(유기성)")).toBe(45);
    expect(storageLimit("designated", "감염성폐기물")).toBe(60);
    expect(storageLimit("designated", "폐형광등")).toBe(60);
    expect(storageLimit("general", "폐지")).toBe(90);
    expect(storageLimit("construction", "건설폐재류")).toBe(90);
    expect(LIMITS.inputDays).toBe(2);
    expect(LIMITS.keepYears).toBe(3);
  });
  it("쉼표와 탭을 읽는다", () => {
    expect(parseCsvLine('a,"b,c",d', ",")).toEqual(["a", "b,c", "d"]);
    const t = parseTable("사업장\t구분\n테스트\t지정");
    expect(t.ok).toBe(true);
    expect(t.rows[0].kindRaw).toBe("지정");
  });
  it("배점과 신호가 규격과 맞는다", () => {
    expect(AXES.reduce((s, a) => s + a.max, 0)).toBe(100);
    expect(STAGES.length).toBe(8);
    expect(RULE_DATE).toBe("2026-12-10");
  });
});

describe("한 건의 판정", () => {
  it("기한과 입력이 다 맞으면 정상이다", () => {
    const f = classifyRow(row());
    expect(flagsByAxis(f)).toEqual({});
    expect(rowVerdict(f)).toBe("clear");
    expect(rowScore(f)).toBe(100);
    expect(Object.values(stageState(f)).every((s) => s.on && !s.late)).toBe(true);
  });
  it("지정폐기물 45일을 넘기면 보관에서 걸린다", () => {
    const f = classifyRow(row({ storeDaysRaw: "46" }));
    expect(f.limit).toBe(45);
    expect(f.storageOver).toBe(true);
    expect(rowVerdict(f)).toBe("storage");
    expect(rowScore(f)).toBe(82);
  });
  it("일반폐기물은 90일까지 보관할 수 있다", () => {
    expect(classifyRow(row({ kindRaw: "일반", speciesRaw: "폐지", storeDaysRaw: "90" })).storageOver).toBe(false);
    expect(classifyRow(row({ kindRaw: "일반", speciesRaw: "폐지", storeDaysRaw: "91" })).storageOver).toBe(true);
  });
  it("비고에 예외 사유가 있으면 보관 초과로 세지 않는다", () => {
    expect(classifyRow(row({ storeDaysRaw: "80", noteRaw: "소량 배출로 승인" })).storageOver).toBe(false);
  });
  it("보관일수가 없으면 보관시작일과 인계일로 센다", () => {
    const f = classifyRow(row({ storeDaysRaw: "", storeDateRaw: "2026-08-01", handDateRaw: "2026-09-01" }));
    expect(f.storeDays).toBe(31);
    const g = classifyRow(row({ storeDaysRaw: "", storeDateRaw: "", outDateRaw: "", handDateRaw: "2026-09-01" }));
    expect(g.storageMissing).toBe(true);
  });
  it("인수일이 2일을 넘기면 인계에서 걸린다", () => {
    const f = classifyRow(row({ acceptDateRaw: "2026-09-05" }));
    expect(f.confirmLate).toBe(true);
    expect(rowVerdict(f)).toBe("manifest");
  });
  it("인계번호가 없으면 인계에서 걸린다", () => {
    expect(classifyRow(row({ manifestNoRaw: "" })).manifestNoMissing).toBe(true);
  });
  it("처리업체와 허가번호가 없으면 수탁에서 걸린다", () => {
    const f = classifyRow(row({ handlerRaw: "", permitNoRaw: "" }));
    expect(f.handlerMissing).toBe(true);
    expect(f.permitMissing).toBe(true);
    expect(rowVerdict(f)).toBe("handler");
  });
  it("자가처리는 허가번호를 면제한다", () => {
    const f = classifyRow(row({ handlerRaw: "", permitNoRaw: "", noteRaw: "자가처리(소각시설)" }));
    expect(f.handlerMissing).toBe(false);
    expect(f.permitMissing).toBe(false);
    expect(rowVerdict(f)).toBe("clear");
  });
  it("처리일이 인계일보다 앞서면 처리에서 걸린다", () => {
    const f = classifyRow(row({ treatDateRaw: "2026-08-30" }));
    expect(f.treatOrder).toBe(true);
    expect(rowVerdict(f)).toBe("completion");
  });
  it("처리량이 인계량과 2% 넘게 다르면 처리에서 걸린다", () => {
    expect(classifyRow(row({ treatQtyRaw: "1.01" })).treatQtyOff).toBe(false);
    expect(classifyRow(row({ treatQtyRaw: "1.4" })).treatQtyOff).toBe(true);
  });
  it("처리 입력이 인수 2일을 넘기면 처리에서 걸린다", () => {
    expect(classifyRow(row({ inputDateRaw: "2026-09-05" })).inputLate).toBe(true);
    expect(classifyRow(row({ inputDateRaw: "2026-09-04" })).inputLate).toBe(false);
    expect(classifyRow(row({ inputDateRaw: "2026-09-12" })).treatInputLate).toBe(true);
  });
  it("인계 뒤 30일이 지나도 처리 기록이 없으면 확인 대상이다", () => {
    expect(classifyRow(row({ treatDateRaw: "", treatQtyRaw: "", inputDateRaw: "", handDateRaw: "2026-12-01" })).treatMissing).toBe(false);
    expect(classifyRow(row({ treatDateRaw: "", treatQtyRaw: "", inputDateRaw: "", handDateRaw: "2026-10-01" })).treatMissing).toBe(true);
  });
  it("관리대장이 미기재면 대장에서 걸리고 전자 입력은 통과한다", () => {
    expect(classifyRow(row({ ledgerRaw: "미기재" })).ledgerMissing).toBe(true);
    expect(classifyRow(row({ ledgerRaw: "올바로 입력" })).ledgerMissing).toBe(false);
    expect(classifyRow(row({ ledgerRaw: "" })).ledgerMissing).toBe(true);
  });
  it("표지는 지정폐기물에만 본다", () => {
    expect(classifyRow(row({ labelRaw: "" })).labelMissing).toBe(true);
    expect(classifyRow(row({ kindRaw: "일반", speciesRaw: "폐지", labelRaw: "" })).labelMissing).toBe(false);
  });
  it("구분이 없으면 구분에서 걸린다", () => {
    const f = classifyRow(row({ kindRaw: "" }));
    expect(f.kindMissing).toBe(true);
    expect(rowVerdict(f)).toBe("classify");
  });
  it("신고번호가 없으면 등록에서 걸린다", () => {
    const f = classifyRow(row({ reportNoRaw: "" }));
    expect(f.reportNoMissing).toBe(true);
    expect(rowVerdict(f)).toBe("register");
  });
});

describe("대장 검산", () => {
  it("표본 대장을 계산한다", () => {
    expect(bad.ok).toBe(true);
    expect(bad.stats.rows).toBe(10);
    expect(bad.stats.designated).toBe(5);
    expect(bad.stats.general).toBe(4);
    expect(bad.stats.construction).toBe(1);
    expect(bad.score).toBeCloseTo(77.8, 5);
    expect(bad.grade).toBe("B");
    expect(bad.band).toBe("blocked");
    expect(bad.findings.length).toBe(9);
    expect(bad.stats.highCount).toBe(5);
    expect(bad.stats.medCount).toBe(3);
    expect(bad.stats.lowCount).toBe(1);
    expect(bad.stats.storageOver).toBe(5);
    expect(bad.stats.inputLate).toBe(5);
    expect(bad.stats.clear).toBe(1);
  });
  it("기한과 입력이 맞는 대장은 100점이다", () => {
    expect(clean.score).toBe(100);
    expect(clean.grade).toBe("A+");
    expect(clean.band).toBe("ready");
    expect(clean.findings.length).toBe(0);
  });
  it("영문 대장이 같은 수치를 낸다", () => {
    expect(badEn.score).toBe(bad.score);
    expect(badEn.findings.length).toBe(bad.findings.length);
    expect(badEn.stats.storageOver).toBe(bad.stats.storageOver);
    expect(cleanEn.score).toBe(100);
    expect(cleanEn.findings.length).toBe(0);
  });
  it("사업장 열이 없으면 머리글 오류다", () => {
    expect(analyze("가,나,다\n1,2,3").error).toBe("header");
    expect(analyze("").error).toBe("empty");
  });
  it("지적을 심각도 순으로 놓는다", () => {
    const order = { high: 0, med: 1, low: 2 };
    const ranks = bad.findings.map((f) => order[f.severity]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });
  it("주요 지적 코드가 표본에 있다", () => {
    const codes = bad.findings.map((f) => f.code);
    for (const c of ["storage_over", "report_no_missing", "handler_missing", "permit_missing", "treat_order", "input_late", "treat_qty", "ledger_missing", "manifest_no"]) {
      expect(codes).toContain(c);
    }
  });
  it("CSV로 같은 수의 행을 내보낸다", () => {
    const csv = toCsv(bad, "ko");
    expect(csv.split("\n").filter((l) => l.trim()).length).toBe(11);
    expect(csv.split("\n")[0]).toContain("사업장");
    expect(toCsv(bad, "en").split("\n")[0]).toContain("Manifest no");
  });
  it("등급 경계가 규칙과 맞는다", () => {
    expect(gradeOf(95)).toBe("A+");
    expect(gradeOf(94.9)).toBe("A");
    expect(gradeOf(80)).toBe("B");
    expect(bandOf(100, false)).toBe("ready");
    expect(bandOf(96, true)).toBe("blocked");
    expect(bandOf(80, false)).toBe("partial");
  });
  it("행별 점수가 배점의 합과 맞는다", () => {
    for (const r of bad.rows) {
      const lost = AXES.filter((a) => a.key in flagsByAxis(r.flags)).reduce((s, a) => s + a.max, 0);
      expect(rowScore(r.flags)).toBeCloseTo(100 - lost, 5);
    }
  });
  it("표본 텍스트를 표로 읽는다", () => {
    const t = parseTable(SAMPLE_BAD_KO);
    expect(t.ok).toBe(true);
    expect(t.rows.length).toBe(10);
    expect(t.rows[4].reportNoRaw).toBe("");
  });
  it("text() 헬퍼로 만든 한 행도 100점이다", () => {
    const r = analyze(text([base]));
    expect(r.score).toBe(100);
    expect(r.findings.length).toBe(0);
    expect(fmtDate(addDays(Date.UTC(2026, 11, 10), 2))).toBe("2026-12-12");
    expect(diffDays(Date.UTC(2026, 8, 2), Date.UTC(2026, 8, 5))).toBe(3);
  });
});
