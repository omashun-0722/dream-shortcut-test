const FIXED_PROMPT_TEMPLATE = `
睡眠データを参考に、夢の推測・日々のアドバイス・それらの根拠・データ上の注意事項を日本語で作成してください。
夢は創作的な推測として扱い、実際の夢や出来事を断定しないでください。
データに存在しない情報は補わず、不確かな点を明記してください。

睡眠データ:
{{sleep_data_json}}
`.trim();

// iPhone側で作成するショートカット名と一致させる。
const SHORTCUT_NAME = "夢占い睡眠取得";
// 作成・動作確認後に発行したiCloud共有リンクをここに貼り付ける。
const SHORTCUT_SHARE_URL = "https://www.icloud.com/shortcuts/3757834d00ba4f96b655382d7f178552";
const homeView = document.querySelector("#home-view");
const loadingView = document.querySelector("#loading-view");
const resultView = document.querySelector("#result-view");
const homeStatus = document.querySelector("#home-status");
let sleepData = null;

function showView(view) {
  [homeView, loadingView, resultView].forEach(section => {
    section.hidden = section !== view;
  });
}

function appendListItems(list, items) {
  list.replaceChildren(...items.map(text => {
    const item = document.createElement("li");
    item.textContent = text;
    return item;
  }));
}

// JSON配列を検証し、必要な3項目だけを保持する。
function parseSleepData(text) {
  const rows = JSON.parse(text);
  if (!Array.isArray(rows)) throw new Error("JSON配列ではありません。");
  if (!rows.length) throw new Error("睡眠記録がありません。ヘルスケアの記録と読み取り権限を確認してください。");
  if (rows.length > 2000) throw new Error("取得件数が多すぎます。");
  return rows.map((row, i) => {
    if (!row || typeof row.start !== "string" || typeof row.end !== "string" ||
        typeof row.stage !== "string" || !row.stage.trim()) {
      throw new Error(`${i + 1}件目のstart・end・stageが不正です。`);
    }
    const start = Date.parse(row.start), end = Date.parse(row.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      throw new Error(`${i + 1}件目の日時が不正です。ISO 8601形式を確認してください。`);
    }
    return {start: row.start, end: row.end, stage: row.stage.trim()};
  }).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

function renderSleepData(rows) {
  sleepData = rows;
  const json = JSON.stringify(sleepData, null, 2);
  const stages = [...new Set(rows.map(row => row.stage))];
  document.querySelector("#sleep-count").textContent = `${rows.length}区間を取得しました。`;
  document.querySelector("#sleep-json").textContent = json;
  document.querySelector("#sleep-prompt").value = FIXED_PROMPT_TEMPLATE.replace("{{sleep_data_json}}", () => json);
  document.querySelector("#prediction-text").textContent = "睡眠データの取得に成功しました。AIによる夢の推測は次の実装段階で行います。";
  appendListItems(document.querySelector("#advice-list"), ["AI未連携のため、まだアドバイスは生成していません。"]);
  appendListItems(document.querySelector("#evidence-list"), [`取得した睡眠ステージ：${stages.join("、")}`]);
  appendListItems(document.querySelector("#caveats-list"), [
    "複数の記録元から取得すると、時間帯が重複する場合があります。",
    "取得対象はショートカットで設定した検索範囲です。一晩分とは限りません。",
    "睡眠時間の集計や夢占いはまだ実装していません。"
  ]);
  showView(resultView);
  window.scrollTo({top: 0, behavior: "smooth"});
}

function receiveSleepData() {
  const hash = location.hash;
  if (!hash.startsWith("#sleep=")) return;
  // 健康データをURLに残さない（サーバーへはフラグメントを送信しない）。
  history.replaceState(null, "", location.pathname + location.search);
  try {
    if (hash.length > 300000) throw new Error("受信データが大きすぎます。");
    renderSleepData(parseSleepData(decodeURIComponent(hash.slice(7))));
  } catch (error) {
    reset();
    homeStatus.textContent = `受信できませんでした：${error.message}`;
  }
}

function openShortcutSetup() {
  homeStatus.textContent = "";
  let url;
  try {
    url = new URL(SHORTCUT_SHARE_URL);
    if (url.origin !== "https://www.icloud.com" || !/^\/shortcuts\/[a-zA-Z0-9]+\/?$/.test(url.pathname)) throw new Error();
  } catch {
    homeStatus.textContent = "初期設定リンクは準備中です。開発者がショートカットを作成し、共有リンクを登録してください。";
    return;
  }
  location.assign(url.href);
}

function startShortcut() {
  homeStatus.textContent = "";
  if (!/^https?:$/.test(location.protocol)) {
    homeStatus.textContent = "HTTPまたはHTTPSで公開したページをiPhoneのSafariで開いてください。";
    return;
  }
  const returnUrl = new URL(location.href);
  returnUrl.hash = "";
  const shortcutUrl = `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}&input=text&text=${encodeURIComponent(returnUrl.href)}`;
  document.querySelector("#loading-title").textContent = "睡眠データを取得中";
  document.querySelector("#loading-message").textContent = "ショートカットで睡眠データを取得し、このページに戻ります。";
  showView(loadingView);
  location.href = shortcutUrl;
}

function reset() {
  sleepData = null;
  document.querySelector("#sleep-json").textContent = "";
  document.querySelector("#sleep-prompt").value = "";
  document.querySelector("#copy-status").textContent = "";
  document.querySelector("#sleep-count").textContent = "";
  document.querySelector("#prediction-text").textContent = "";
  for (const id of ["advice-list", "evidence-list", "caveats-list"]) document.getElementById(id).replaceChildren();
  homeStatus.textContent = "";
  showView(homeView);
  window.scrollTo({top: 0, behavior: "smooth"});
}

document.querySelector("#setup-button").addEventListener("click", openShortcutSetup);
document.querySelector("#start-button").addEventListener("click", startShortcut);
document.querySelector("#reset-button").addEventListener("click", reset);
document.querySelector("#cancel-button").addEventListener("click", reset);
document.querySelector("#copy-prompt").addEventListener("click", async () => {
  const prompt = document.querySelector("#sleep-prompt");
  const status = document.querySelector("#copy-status");
  try {
    await navigator.clipboard.writeText(prompt.value);
    status.textContent = "コピーしました。";
  } catch {
    prompt.focus();
    prompt.select();
    status.textContent = "自動コピーできませんでした。選択したテキストを手動でコピーしてください。";
  }
});
window.addEventListener("hashchange", receiveSleepData);
receiveSleepData();
