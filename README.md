# EduJournal

**BAGA** — студенттерге, оқытушыларға және әкімшілерге арналған электронды журнал. Бағалар, тапсырмалар және сабақ кестесі Nuxt Server API арқылы PostgreSQL дерекқорында сақталады.

## Технологиялар

- Nuxt 4, Vue 3, TypeScript, Tailwind CSS, Lucide Vue
- Nuxt/Nitro Server API
- PostgreSQL 18 және `pg` (node-postgres)
- `bcryptjs`, `zod`, HTTP-only cookie және PostgreSQL-де сақталатын серверлік сессия

Prisma, Firebase, Supabase, MongoDB немесе Express қолданылмайды.

## PostgreSQL

`.env` файлы жобаның түбірінде орналасады және Git-ке қосылмайды:

```env
DATABASE_URL=postgresql://YOUR_LOCAL_ROLE@localhost:5432/edujournal_db
NUXT_SESSION_MAX_AGE_SECONDS=43200
```

PostgreSQL 18 қызметі мен `edujournal_db` базасы macOS-та жергілікті жұмыс істейді. Homebrew қондырғысының дерекқор файлдары әдетте `/opt/homebrew/var/postgresql@18` жолында болады; бұл бума сайттың кодынан бөлек. pgAdmin немесе VS Code PostgreSQL кеңейтімінде `localhost:5432`, database `edujournal_db`, user ретінде PostgreSQL рөліңізді параметрлерімен қосылыңыз. Қосылу үшін жүйеде password сұралса, `.env` ішіне сыртқа таратылмайтын тиісті PostgreSQL құпиясөзін енгізіңіз.

## Кестелер және деректер моделі

| Кесте | Мақсаты |
|---|---|
| `users` | Username, bcrypt password hash, рөл және аккаунт күйі |
| `students` | Студент профилі, топ, ішкі нөмір және демо ЖСН идентификаторы |
| `teachers` | Мұғалім профилі мен кафедрасы |
| `groups` | Оқу топтары |
| `subjects` | Пәндер мен пән коды |
| `semesters` | Оқу жылы, мерзімі және басталу/аяқталу күні |
| `group_subjects` | Топ, пән және семестр байланысы |
| `teacher_assignments` | Мұғалімнің бекітілген топ-пәні |
| `schedule_entries` | Аптаның күні, басталу/аяқталу уақыты және аудитория; студентке өз тобының кестесін ғана көрсетеді |
| `assessments` | Күнтізбелік баға, санаты (күнделікті/рубежка/сессия), рубежка нөмірі және күні |
| `grades` | Студент бағасы, 0–100; НБ белгісі; бір студентке бір тапсырмаға бір баға |
| `auth_sessions` | Хэштелген cookie токені мен мерзімі |

Қорытынды пән бағасы: күнделікті бағалардың орташа мәні — 40%, екі рубежканың орташа мәні — 20% (әрқайсысы 10%), сессия — 40%. Әлі баға қойылмаған бөлік уақытша орташаға кірмейді. `НБ` 0 балл болып сақталып, санақта екі нөл ретінде есептеледі (мысалы, 100 және НБ → 100/3). Бос ұяшыққа сақтау бағаны дерекқордан өшіреді. Бағаны қайта сақтау бұрынғы жазбаны жаңартады. Студент пен оқытушы кабинетіндегі салмақталған баға PostgreSQL функциясымен есептеледі. Триггер тапсырманы тек тиісті топтағы студенттерге бағалауды қамтамасыз етеді; API оқытушының рұқсатын серверде қосымша тексереді.

`students.national_id` — бос болуы мүмкін 12 таңбалы мәтіндік өріс; басындағы нөлдер сақталады. `database/migrations/002_student_national_id.sql` бар жолдарды жоймай бағанды, бірегей индексті және формат CHECK шектеуін қосады. `database/migrations/004_student_schedule.sql` апта кестесінің кестесін және уақыт/күн шектеулерін қосады. `CREATE TABLE IF NOT EXISTS` бұрыннан бар кестенің бағандарын жаңартпайды, сондықтан бөлек migration қажет.

Демо seed-ке 2026–2027 оқу жылының 2-семестрі, тіркемедегі 3–4 курс топ атаулары және сол топтарда кездесетін пән атаулары қосылған. Тіркемедегі оқытушы деректері, уақыт пен аудитория көшірілмейді. Әкімші `/admin/schedule` бөлімінде бекітілген топ-пән-оқытушыны таңдап, аптаның күнін, уақытын және аудиториясын енгізеді; студент оны `/student/schedule` бөлімінде өз тобы бойынша көреді. Демо мұғалімдерге пәндер бөлініп беріледі (әр оқытушыға екі бөлек пән); seed бар бағаларды және тапсырмаларды сақтай отырып, демо бекітулердің оқытушысын сәйкестендіреді.

## Project Structure

| Directory | Responsibility |
|---|---|
| `app/pages` | Nuxt routes for login and each role |
| `app/components` | Workspace shell, shared controls and feature views |
| `app/composables`, `app/middleware`, `app/utils` | Session, localization, route access and client helpers |
| `app/assets/css` | Theme tokens, typography, motion and component styles |
| `server/api`, `server/services`, `server/utils` | Nitro routes, server operations, authorization and PostgreSQL access |
| `shared/types` | Browser-safe API contracts |
| `database` | Schema, numbered migrations and optional demo seed |
| `tests` | Grade validation and opt-in API workflow verification |

## Орнату және іске қосу

Use Node.js 24.15+ within the Node 24 release line and PostgreSQL 18. See [macOS setup](docs/MACOS_SETUP.md) for fresh installation and migration instructions.

```bash
npm ci
npm run dev
npm test
npm run typecheck
npm run build
```

The dev server is available at http://localhost:3000. Accounts are provisioned by an administrator. A fresh local database can be provisioned with the optional development seed.

- [Architecture and development examples](docs/ARCHITECTURE.md)
- [Contributing](CONTRIBUTING.md)
- [Database reference](docs/DATABASE.md)
- [API reference](docs/API.md)
- [Verification results](docs/TEST_RESULTS.md)
