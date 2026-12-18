# Teacher portal (Stage 7)

Teachers build and publish lesson content for the courses they are assigned
to. Academy admins and super admins can edit every course from the same pages
(admin sidebar: **Course content**).

## Pages

| Path | What it does |
|---|---|
| `/teacher` | Courses the viewer can edit, with published/draft lesson counts and active students, all counted from the database. |
| `/teacher/courses/[courseId]` | Outline editor: add, rename, reorder and delete (when empty) subjects and topics; add and reorder lessons. |
| `/teacher/lessons/[lessonId]` | Lesson editor: title, length, free-preview flag, Markdown + LaTeX notes with a live preview; videos, links and file uploads; publish, move back to draft, archive, or delete an unused draft. |
| `/teacher/courses/[courseId]/students` | Actively enrolled students with completed lessons, last activity and join date. Names and student codes only, no guardian or contact data. |

Creating courses and assigning teachers to them is part of the admin portal
(Stage 8). Until then a course and a `course_teachers` row must be created in
the database.

## Rules

- Every read and write goes through `src/modules/teaching/content.ts` or
  `files.ts`, which check `content.manage` and `canManageCourse` for the course
  that owns the record. A teacher who isn't assigned to a course gets a 404.
- New lessons start as drafts. Students only see published lessons in
  published courses (free-preview lessons also to students who haven't joined).
- Published lessons can't be deleted, only archived, so student progress is
  kept. An unused draft can be deleted, which also removes its files.
- Status changes and deletions are written to the audit log.

## Videos and links

Teachers upload the video to YouTube or Vimeo as **unlisted** and paste the
link. Accepted forms: `youtube.com/watch?v=`, `youtu.be/`, `/embed/`,
`/shorts/`, `/live/`, a bare video ID, `vimeo.com/<id>`, `vimeo.com/<id>/<hash>`
(unlisted Vimeo) and `player.vimeo.com/video/<id>?h=<hash>`. Students watch
through the privacy-enhanced YouTube embed or the Vimeo player.

Unlisted videos are not secret: anyone who has the link can watch. Paid
access control for video is only as strong as keeping the link private.

## Files (Cloudflare R2)

PDF, PNG, JPEG and WebP, up to 25 MB. Files are private:

1. The browser asks the server to prepare an upload. The server checks the
   permission, type and size, then returns a signed PUT URL valid for 5 minutes,
   for a key `lessons/<lessonId>/<random>/<name>`.
2. The browser uploads straight to R2.
3. The server checks the object with a HEAD request (type and size). Anything
   not allowed is deleted; otherwise it records a `files` row and a lesson
   resource.
4. Students open files through `/api/files/<id>`, which checks lesson access,
   logs the download and redirects to a signed GET URL valid for 2 minutes.
   Everyone else gets a 404.

Without the R2 variables, uploads are switched off and both portals say so.

### Cloudflare R2 setup

1. In the Cloudflare dashboard, open **R2 Object Storage** and create a bucket
   (for example `sma-lesson-files`). Leave public access **off**.
2. **R2 → Manage API tokens → Create API token**: permission *Object Read &
   Write*, limited to that bucket. Copy the Access Key ID and Secret Access Key
   (the secret is shown once).
3. Your Account ID is shown on the R2 overview page (32 characters).
4. In the bucket's **Settings → CORS policy**, add:

   ```json
   [
     {
       "AllowedOrigins": ["https://<your-vercel-domain>", "http://localhost:3000"],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["content-type"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

5. Optional: add a lifecycle rule that deletes objects under `lessons/` that
   were abandoned. Uploads that never get confirmed (a closed tab mid-upload)
   leave an object behind; it is never served because no `files` row points to it.
6. In Vercel → Project → Settings → Environment Variables, add
   `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET`
   (Production and Preview), then redeploy.

## Tests

- `tests/db/teaching.test.ts`: permissions, outline editing, publishing,
  resources, the upload checks (with an in-memory storage fake) and download
  access.
- `tests/e2e/teacher.spec.ts`: a teacher builds and publishes a lesson with
  maths, a video and a PDF; an enrolled student sees it and downloads the file;
  an anonymous request gets a 404. Uploads go to `tests/e2e/fake-s3.mjs`, an
  in-memory S3 stand-in that does not check signatures. Real R2 has not been
  tested yet: that needs the academy's keys.
