# 姑グチノート

姑への愚痴を匿名で書ける掲示板。旦那グチノート（piyo-base/danna-guchi-note）の姉妹サイト。

- フロントエンド: GitHub Pages（index.html / style.css / app.js / config.js）
- バックエンド: Supabase（旦那グチノートと同じプロジェクト、`shutome_posts` テーブル）
- 機能: 匿名投稿、カテゴリ（同居／子育て口出し／お金／行事・帰省／距離感／言い方／その他）、
  怒りレベル3段階、共感ボタン、通報3件で自動非表示、削除キーで自分の投稿を削除

## セットアップ

1. Supabase の SQL Editor で `supabase/schema.sql` を実行する
2. `config.js` に Project URL と Publishable key（公開用）を入れる
3. GitHub Pages を main ブランチのルートで有効化する
