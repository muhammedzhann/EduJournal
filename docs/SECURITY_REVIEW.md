# Security review

The application stores hashes of session tokens and emits HTTP-only, SameSite Strict cookies, with Secure in production. Logout deletes the server session. Account deactivation revokes existing sessions. Production requires HTTPS. A reverse proxy should preserve the public Host, overwrite forwarded protocol headers, and prevent direct access to the app server. POST, PATCH and DELETE check the request's Origin and Fetch Metadata where present.

API responses use `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`. Each protected handler resolves the current session and role. Teacher grade writes scope the target student and assessment to the authenticated assignment. Student inbox reads and updates scope rows to the authenticated account. PostgreSQL checks and unique constraints back the data model. SQL parameters carry user values. Vue interpolation escapes ordinary rendered content.

The shared login limiter records up to ten attempts per minute per immediate network peer with atomic PostgreSQL updates. Behind a reverse proxy, peers can share a bucket. An ingress should also enforce client-level limits using its own trusted address information. Schedule maintenance for expired sessions and rate buckets. Rate buckets older than one day can be pruned with `DELETE FROM public.login_rate_limits WHERE window_started_at < now() - interval '1 day'`.

Grade history captures actor, timestamp, operation, old score and new score. The current grading flow has no change-reason field. Notifications omit scores and student names. Review deployment settings and data retention before exposing the service to real academic records.
