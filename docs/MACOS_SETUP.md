# macOS setup

Run these commands from the EduJournal repository on Apple Silicon. Use Node 24.15 or later in the Node 24 line and PostgreSQL 18.

```bash
brew install node@24 postgresql@18
export PATH="$(brew --prefix node@24)/bin:$(brew --prefix postgresql@18)/bin:$PATH"
node --version
brew services start postgresql@18
npm ci
```

For a fresh local database:

```bash
createdb edujournal_db
psql -v ON_ERROR_STOP=1 -d edujournal_db -f database/schema.sql
cp .env.example .env
```

Set `DATABASE_URL` in `.env` using the local PostgreSQL role. URL-encode reserved characters in the credentials. For disposable development data, `npm run db:seed` is optional. Start the app with `npm run dev` and open http://localhost:3000.

For an existing database, review migration history and take a backup before upgrading. Apply the required migrations through 022 before starting this version. If migrations 007–015 are already applied, run the remaining commands in order.

```bash
psql -v ON_ERROR_STOP=1 -d edujournal_db -f database/migrations/016_announcements.sql
psql -v ON_ERROR_STOP=1 -d edujournal_db -f database/migrations/017_examination_instructions.sql
psql -v ON_ERROR_STOP=1 -d edujournal_db -f database/migrations/018_announcement_reads.sql
psql -v ON_ERROR_STOP=1 -d edujournal_db -f database/migrations/019_teacher_documents.sql
psql -v ON_ERROR_STOP=1 -d edujournal_db -f database/migrations/020_teacher_document_sharing.sql
psql -v ON_ERROR_STOP=1 -d edujournal_db -f database/migrations/021_account_locale.sql
psql -v ON_ERROR_STOP=1 -d edujournal_db -f database/migrations/022_grade_audit_context.sql
```

See [database reference](DATABASE.md).

## SQL diagnostics in VS Code

Files under `database/` use the Postgres language mode provided by the recommended `ckolkman.vscode-postgres` extension. This keeps the SQL Server extension's T-SQL diagnostics out of the PostgreSQL schema and migration files. If a file still has old diagnostics, run **Developer: Reload Window** from the command palette and check that its language mode says **Postgres**.

For queries against the running database, open a query editor from the Microsoft PostgreSQL extension (`ms-ossdata.vscode-pgsql`) and select your PostgreSQL connection.

## PostgreSQL service diagnostics

If `brew services start postgresql@18` reports an error, check the launch agent, the PostgreSQL listener, and the connected server version.

```bash
brew services info postgresql@18
pg_isready -h localhost -p 5432
lsof -nP -iTCP:5432 -sTCP:LISTEN
psql -X -h localhost -p 5432 -d edujournal_db -c 'SHOW server_version;'
```

When Homebrew reports `Running: true` and `psql` connects to PostgreSQL 18, the service is ready. If it is down, check the launch agent status and server log for the original startup error.

```bash
launchctl print "gui/$(id -u)/sh.brew.postgresql@18"
tail -n 40 "$(brew --prefix)/var/log/postgresql@18.log"
```

The launch agent status can report a macOS registration failure. The server log can identify PostgreSQL startup failures, such as a port already in use. Keep Homebrew user services under your regular macOS account.
