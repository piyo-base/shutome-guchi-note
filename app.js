// 姑グチノート - 匿名掲示板フロントエンド
const cfg = window.APP_CONFIG || {};
const configured =
  cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes("YOUR-PROJECT") &&
  cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes("YOUR-");

const boardMsg = document.getElementById("board-msg");
const postsEl = document.getElementById("posts");
const formMsg = document.getElementById("form-msg");

let db = null;
if (configured) {
  db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
} else {
  boardMsg.textContent = "準備中です（管理者がSupabaseの接続設定を入れると投稿が表示されます）";
  document.getElementById("submit-btn").disabled = true;
}

// 簡易NGワード（個人情報・攻撃表現の入り口チェック。最終判断は管理者）
const NG_WORDS = ["死ね", "殺す", "住所", "電話番号"];
function findNg(text) {
  return NG_WORDS.find((w) => text.includes(w));
}

const ANGER_LABEL = { 1: "モヤッ…", 2: "イラッ！", 3: "限界！！" };

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

async function loadPosts() {
  if (!db) return;
  const filter = document.getElementById("filter").value;
  let q = db.from("shutome_posts").select("id,title,body,category,anger,empathy,created_at").order("created_at", { ascending: false }).limit(50);
  if (filter) q = q.eq("category", filter);
  const { data, error } = await q;
  if (error) {
    boardMsg.textContent = "読み込みに失敗しました。少し待ってから開き直してください。";
    return;
  }
  boardMsg.textContent = data.length ? "" : "まだ投稿がありません。最初の1件を書いてみて。";
  postsEl.innerHTML = data.map((p) => `
    <article class="post">
      ${p.title && p.title !== "（無題）" ? `<h3>${escapeHtml(p.title)}</h3>` : ""}
      <p class="meta">${escapeHtml(p.category)} ／ <span class="anger-${p.anger}">${ANGER_LABEL[p.anger] || ""}</span> ／ ${new Date(p.created_at).toLocaleString("ja-JP")}</p>
      <p class="body">${escapeHtml(p.body)}</p>
      <div class="actions">
        <button data-empathy="${p.id}">わかる… ${p.empathy}</button>
        <button data-report="${p.id}">通報</button>
        <button data-delete="${p.id}">削除</button>
      </div>
    </article>`).join("");

  postsEl.querySelectorAll("[data-empathy]").forEach((b) =>
    b.addEventListener("click", async () => {
      const key = "empathy:" + b.dataset.empathy;
      if (localStorage.getItem(key)) return; // 同じ投稿への連打防止
      localStorage.setItem(key, "1");
      await db.rpc("add_empathy_shutome", { post_id: b.dataset.empathy });
      loadPosts();
    }));
  postsEl.querySelectorAll("[data-report]").forEach((b) =>
    b.addEventListener("click", async () => {
      if (!confirm("この投稿を通報しますか？通報が3件つくと非表示になります。")) return;
      await db.rpc("add_report_shutome", { post_id: b.dataset.report });
      loadPosts();
    }));
  postsEl.querySelectorAll("[data-delete]").forEach((b) =>
    b.addEventListener("click", async () => {
      const key = prompt("投稿した時に決めた削除キーを入れてください");
      if (!key) return;
      const { data, error } = await db.rpc("delete_post_shutome", { post_id: b.dataset.delete, delete_key: key });
      if (error || !data) {
        alert("消せませんでした。削除キーが違うか、この投稿にはキーが設定されていません。");
        return;
      }
      loadPosts();
    }));
}

document.getElementById("filter").addEventListener("change", loadPosts);

document.getElementById("guchi-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!db) return;
  const title = document.getElementById("title").value.trim() || "（無題）"; // タイトルは任意。空なら無題として保存し、表示では出さない
  const body = document.getElementById("body").value.trim();
  const category = document.getElementById("category").value;
  const anger = Number(document.getElementById("anger").value);

  const ng = findNg(title + body);
  if (ng) {
    formMsg.textContent = `「${ng}」を含む投稿はできません。個人情報や強い言葉は避けて書いてね。`;
    return;
  }
  // 連続投稿の制限（この端末では60秒に1回まで）
  const last = Number(localStorage.getItem("lastPostAt") || 0);
  if (Date.now() - last < 60_000) {
    formMsg.textContent = "少し間をあけてから投稿してね（連続投稿の制限中です）";
    return;
  }
  const deleteKey = document.getElementById("delete-key").value.trim();
  if (deleteKey && deleteKey.length < 4) {
    formMsg.textContent = "削除キーは4文字以上にしてください（空でも投稿できます）";
    return;
  }
  const btn = document.getElementById("submit-btn");
  btn.disabled = true;
  const { error } = await db.from("shutome_posts").insert({
    title, body, category, anger,
    delete_key_hash: deleteKey || null, // DB側でハッシュ化されて保存されます
  });
  btn.disabled = false;
  if (error) {
    formMsg.textContent = "投稿できませんでした。少し待ってからもう一度試してください。";
    return;
  }
  localStorage.setItem("lastPostAt", String(Date.now()));
  formMsg.textContent = deleteKey
    ? "書けたよ。削除キーは忘れないでね。"
    : "書けたよ。ここに置いていってね。";
  e.target.reset();
  loadPosts();
});

loadPosts();
