# API

JSON endpoints use the HTTP-only EduJournal session cookie. Mutations validate request data and perform role and record authorization on the server.

| Path | Methods | Access |
|---|---|---|
| `/api/auth/login`, `/api/auth/logout`, `/api/auth/me` | POST, POST, GET respectively | Session lifecycle |
| `/api/student/{dashboard,grades,schedule,profile}` | GET | Current student and authorized academic data |
| `/api/teacher/{dashboard,groups,gradebook,assessments}` | GET | Current teacher's assigned resources |
| `/api/teacher/assessments`, `/api/teacher/grades` | POST | Scoped assessment creation and grade upsert |
| `/api/teacher/assessments/:id` | PATCH, DELETE | Assigned teacher |
| `/api/teacher/grades/:assessmentId` | DELETE | Assigned teacher |
| `/api/admin/{stats,students,teachers,groups,subjects,assignments,semesters,schedule}` | GET, POST on resources | Administrator |
| `/api/admin/:resource/:id` | PATCH, DELETE | Administrator |
| `/api/{teacher,admin}/grade-audit` | GET | Teacher's assigned records or administrator |
| `/api/notifications` | GET | Latest 50 notifications for the signed-in student |
| `/api/notifications/:id` | PATCH | Marks a student's own notification as read |

PostgreSQL identifiers travel as decimal strings. Grade responses retain the existing `items` and `averageScore` fields. The optional analytics payload `subjectAverages` supplies weighted subject and period values. A missing grade or weighted result is represented by null. The teacher assessment DELETE clears grades and retains the assessment definition, consistent with the existing journal operation.

Student notifications cover new and changed grades, grade removal, new assessments, schedule changes and academic group transfers.

Assessment POST and PATCH accept JSON or multipart data with an `assessment` JSON field and an optional `document` file. DOC, DOCX and PDF files up to 8 MiB are accepted. `GET /api/assessments/:id/document` downloads the file for the assigned teacher or an authorized student.
