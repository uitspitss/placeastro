# セットアップ

コマンド一覧とディレクトリ構成は [README.md](./README.md)、開発ルールは
[AGENTS.md](./AGENTS.md) を見ること。ここには環境変数とデプロイだけを書く。

## 初回セットアップ

```bash
mise install          # node / pnpm / ni をインストール
ni                    # 依存関係
cp apps/api/.dev.vars.example apps/api/.dev.vars   # 値は下記「環境変数」を参照
nr types:generate     # wrangler types（Cloudflare.Env の型）
nr db:migrate         # ローカル D1 にマイグレーション（seed は含まない）
nr db:seed            # Messier カタログのシードを流す
nr dev                # API + Web を同時起動
```

`nr db:migrate` が呼ぶ `packages/database` の `migrate:local` は
`0000_init.sql`・`0001_auth.sql`・`0002_u7s_images.sql` だけで、seed は `nr db:seed` が別に流す。
（`apps/api` 側にも同名の `migrate:local` があり、そちらは seed まで流す。
`nr dev` は API の dev がこれを呼ぶので、`nr dev` 経由なら seed も入る）

ポートは portless が両方に動的に割り当てる（`portless run --name web vite` /
`portless run --name api`）。実際の URL は `portless get web` / `portless get api`
で引く。portless を使わない場合は vite の既定ポート、API は
`apps/api/wrangler.jsonc` の `dev` 設定に従う。

## 環境変数

### API (`apps/api/.dev.vars`)

`apps/api/.dev.vars.example` をコピーして値を埋める。gitignore 済み。
`BETTER_AUTH_SECRET` / `R2_*` / `IMGIX_SECURE_URL_TOKEN` のような秘密の値は
ここと Cloudflare の Secrets にだけ置き、`wrangler.jsonc` には書かない。

秘密でない設定は `apps/api/wrangler.jsonc` の `vars` に入っている
（既定 = ローカル、`env.production` = 本番）。

### サインアップの開閉 (`ALLOW_SIGN_UP`)

`"true"` のときだけ better-auth のサインアップが開く（`lib/auth.ts`）。
値が無ければ閉じる。本番は `"false"` 固定で、新規ユーザーは受け付けない。

`/sign-up` は画面としても `beforeLoad` で `/` に飛ばしているが、画面を塞ぐだけでは
`POST /api/auth/sign-up/email` を直接叩けてしまうので API 側で閉じている。

E2E は既定の vars のまま `wrangler dev` を起動するのでサインアップが通る
（`e2e/auth.setup.ts` がこの API を叩いてセッションを作る）。

### Web (`apps/web/.env.local`)

`VITE_API_URL`: 空にする。開発時は Vite のプロキシ経由、本番は同一オリジンへ出す。

## デプロイ

`main` への push で `.github/workflows/ci.yml` が lint / typecheck / test / E2E を
通してから、web をビルドし、本番の D1 に未適用のマイグレーションを流して、api の Worker をデプロイする。
api の Worker が web のビルド成果物（`apps/web/dist`）を静的アセットとして配る
（[ADR 0001](docs/adr/0001-single-worker-serves-spa.md)）。**手元から `wrangler deploy` しないこと。**

Actions に次の値を登録しておく。

| 登録先 | 種類 | 名前 | 用途 |
|---|---|---|---|
| リポジトリ | Secret | `CLOUDFLARE_API_TOKEN` | Worker のデプロイ |
| Environment `production` | Secret | `CLOUDFLARE_D1_TOKEN` | 本番の D1 のマイグレーション（権限は Account > D1 > Edit） |
| Environment `production` | Variable | `CLOUDFLARE_ACCOUNT_ID` | 同上 |

`production` は `main` からしか使えない。D1 のトークンは対象を 1 つのデータベースに絞れず、
アカウントのすべての D1 を編集できるので、リポジトリの Secret には置かない。

### 本番の D1 のマイグレーション

`packages/database/drizzle` のうち、本番の `__drizzle_migrations` の最後の記録より新しいものが流れる。

流す前に `migrate:prod:check` が次を確かめ、当てはまればデプロイを止める。

- 生成時刻が前のものより古い。`drizzle-kit` は黙って飛ばすので、最新の `main` の上で生成し直す
- 本番の履歴がリポジトリと食い違う。適用した後に SQL を書き換えたか、飛ばされたものがある
- 未適用の SQL に `DROP TABLE` がある。D1 では `PRAGMA foreign_keys=OFF` が効かず、
  `ON DELETE CASCADE` で参照元の行まで消える（`users` を作り直すと `accounts` と `sessions` が消える）。
  バックアップを取り、書き込みを止めて手で流す。流したら `__drizzle_migrations` に
  `hash`（SQL ファイルの SHA-256）と `created_at`（`_journal.json` の `when`）を足す

そのほかの注意:

- **上の場合を除き、手で SQL を流さないこと。** 履歴に残らず、次のデプロイが `CREATE TABLE` などで失敗する。
- 流し終えてからデプロイが済むまでは、古いコードが新しいスキーマで動く。
  列やテーブルの削除と改名は、使わなくするデプロイと消すデプロイの 2 回に分ける。
- 失敗するとデプロイも止まる。`drizzle-kit` はエラーの理由を出さず、SQL を 1 文ずつ送るので
  途中まで適用されていることもある。本番のテーブルと `__drizzle_migrations` を見て、
  揃えてから流し直す。
- `main` の先端でないコミットはデプロイしない。続けてマージして先端の CI が落ちると、
  その前のコミットもデプロイされないので、直して push し直す。

## 関連ドキュメント

- [Cloudflare Workers](https://developers.cloudflare.com/workers/)
- [Hono Framework](https://hono.dev/)
- [oRPC](https://orpc.dev/)
- [TanStack Router](https://tanstack.com/router/)
- [Drizzle ORM](https://orm.drizzle.team/)
- [Vite](https://vite.dev/)
