/*!
 * i18n.js — 정적 문구의 한국어/영어 전환.
 * index.html의 lang-boot가 정한 <html lang>을 읽고, [data-en] 요소의 글자를 바꾼다.
 * 한국어 원문은 처음 한 번만 dataset.koText에 담아 두므로 왕복해도 흔들리지 않는다.
 */
(function () {
  const root = document.documentElement;
  const lang = root.getAttribute("data-lang") === "en" ? "en" : "ko";
  const en = lang === "en";

  function swap(el) {
    if (el.dataset.koText === undefined) el.dataset.koText = el.textContent;
    el.textContent = en ? el.getAttribute("data-en") || el.dataset.koText : el.dataset.koText;
  }

  try {
    if (en) {
      document.title = "Wastebook — within the storage limit, handed over with a number";
      const desc = document.querySelector('meta[name="description"]');
      if (desc) desc.setAttribute("content", "Check a facility waste register against eight signals: 45, 60 or 90 days of storage, electronic manifest entries within two days, treatment permits, matching quantities, the ledger and store labels. The register never leaves the browser.");
    }
    document.querySelectorAll("[data-en]").forEach(swap);
    document.querySelectorAll("[data-en-aria]").forEach((el) => {
      if (el.dataset.koAria === undefined) el.dataset.koAria = el.getAttribute("aria-label") || "";
      el.setAttribute("aria-label", en ? el.getAttribute("data-en-aria") : el.dataset.koAria);
    });
    root.setAttribute("data-i18n-ready", "1");
  } catch (err) {
    /* 전환에 실패해도 한국어 화면은 그대로 읽힌다. */
  }
})();
