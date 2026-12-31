"""Read the visible public NUIST academic calendar in a fresh browser."""
from playwright.sync_api import sync_playwright
import json
import sys
url = 'https://i.nuist.edu.cn/qljfwapp/sys/lwSchoolCalendar/schoolYearCalendar.do'
# 与 Android 原生读取器保持同一套提取规则：
# 校历正文后附加 #REST_DAYS 段（YYYY-MM-DD|节日名/寒假/暑假）。
EXTRACT_JS = """
(() => {
  const names = ['元旦节', '元旦', '春节', '除夕', '清明节', '劳动节', '端午节', '中秋节', '国庆节'];
  const lines = [];
  let last = '';
  document.querySelectorAll('td[id]').forEach((td) => {
    if (!/^gl_[0-9]{8}$/.test(td.id)) return;
    const id = td.id.slice(3);
    const lunar = td.querySelector('.show-detail-td-lunar_calendar');
    const txt = lunar ? lunar.textContent.trim() : '';
    const tr = td.closest('tr');
    const labels = tr
      ? Array.from(tr.querySelectorAll('.show-detail-td-label')).map((x) => x.textContent.trim())
      : [];
    const vac = labels.includes('寒假') ? '寒假' : labels.includes('暑假') ? '暑假' : '';
    let name = '';
    if (vac) {
      name = vac;
      last = '';
    } else if (txt === '休') {
      name = last || '休';
    } else if (names.includes(txt)) {
      name = txt;
      last = name;
    } else {
      last = '';
    }
    if (name) lines.push(id.slice(0, 4) + '-' + id.slice(4, 6) + '-' + id.slice(6, 8) + '|' + name);
  });
  return document.body.innerText + '\\n#REST_DAYS\\n' + lines.join('\\n');
})()
"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge" if sys.platform == "win32" else None, headless=True)
    try:
        page = browser.new_page()
        page.set_default_timeout(12000)
        page.goto(url, wait_until="domcontentloaded")
        page.get_by_text('1st', exact=True).nth(1).wait_for()
        print(json.dumps(page.evaluate(EXTRACT_JS), ensure_ascii=True))
    finally:
        browser.close()
