# Dhronisync4 Security Specification (Phase 0 Security TDD)

## 1. Data Invariants
1. **Identity & Privilege Separation**: No user can assign `role: "admin"` or `approvalStatus: "active"` (for teachers) via frontend profile creation or update requests. Administrator status requires an explicit `admins/{uid}` document provisioned only via server-verified bootstrap (`lkgaming12112008@gmail.com` with verified email) or existing administrator action.
2. **Teacher Approval Gate**: Teacher registrations start with `role: "teacher"`, `approvalStatus: "pending"`, and a matching `teacherApplications/{uid}` record in `status: "pending"`. Unapproved teachers cannot create classrooms or publish classroom content.
3. **Classroom Master Gate**: All classroom subcollections (`members`, `announcements`, `assignments`, `submissions`, `materials`, `discussions`, `teachingLogs`) derive access from the parent `/classrooms/{classroomId}` document and `/classrooms/{classroomId}/members/{uid}` status (`active`). Revoking membership immediately revokes access.
4. **Student Submission Integrity**: Students can create and resubmit only their own submission (`/submissions/{uid}` matching `request.auth.uid`), while active in the classroom and only before grading. Only the assigned classroom teacher or an administrator can set `marks`, `feedback`, `gradedByUid`, or `status: "graded"`.
5. **PII Isolation**: Email addresses, phone numbers, and notification preferences live in `/users/{uid}/private/info`, readable strictly by the owner (`uid == request.auth.uid`) or an administrator.
6. **Temporal & ID Integrity**: All document IDs are validated against `^[a-zA-Z0-9_\-]+$` and bounded to `<= 128` characters. Creation and update timestamps require server `request.time`, and `createdAt` / ownership fields are immutable after creation.
7. **Strict Schema Enforcement**: Every write passes `hasAll` + `hasOnly` (create) or `affectedKeys().hasOnly(...)` (update) to reject ghost/shadow fields, oversized strings, and invalid enums.
8. **Terminal State Locking**: Reviewed teacher applications (`approved`/`rejected`), cancelled assignments, graded student submissions, and resolved/dismissed content reports cannot be mutated by non-admins.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Submission Create**: Student A attempts to write `/classrooms/cls_1/assignments/asg_1/submissions/student_B` with `{ uid: "student_B", ... }`. Expected: `PERMISSION_DENIED`.
2. **Role Escalation on User Registration**: Attacker registers `/users/attacker_uid` with `{ role: "admin", approvalStatus: "active" }`. Expected: `PERMISSION_DENIED`.
3. **Teacher Self-Approval Bypass**: Pending teacher updates `/users/teacher_uid` or `/teacherApplications/teacher_uid` setting `approvalStatus: "active"` or `status: "approved"`. Expected: `PERMISSION_DENIED`.
4. **Join Code Bypass (Open Enrollment)**: Student attempts to write `/classrooms/cls_1/members/student_uid` without a matching valid `joinCode` for `cls_1`. Expected: `PERMISSION_DENIED`.
5. **Email Spoofing for Admin Bootstrap**: Unverified account (`email_verified: false`) matching admin email attempts to write `/admins/spoof_uid`. Expected: `PERMISSION_DENIED`.
6. **PII Blanket Read Attack**: Student A attempts `get` on `/users/student_B/private/info`. Expected: `PERMISSION_DENIED`.
7. **Ghost / Shadow Field Injection**: Active classroom member sends `{ ..., isVerified: true }` or `{ ..., adminOverride: true }` on announcement/submission/profile create or update. Expected: `PERMISSION_DENIED`.
8. **Terminal State Mutation (Resubmitting After Grading)**: Student attempts to update `/submissions/{uid}` when existing `status == "graded"` to reset status to `"resubmitted"`. Expected: `PERMISSION_DENIED`.
9. **ID Poisoning / Resource Exhaustion**: Attacker writes document with ID length > 128 characters or special traversal characters (`../admin`), or injects a >5000 char `submissionText`. Expected: `PERMISSION_DENIED`.
10. **Student Self-Grading Escalation**: Student updates own submission with `{ marks: 100, feedback: "Full marks", status: "graded", gradedByUid: student_uid }`. Expected: `PERMISSION_DENIED`.
11. **Unauthorized Classroom List Scraping**: Student attempts `list` on `/classrooms/cls_1/assignments/asg_1/submissions` or `/auditLogs` or `/classroomInvites`. Expected: `PERMISSION_DENIED`.
12. **Cross-Classroom Teacher Hijack**: Approved Teacher A attempts to post an announcement or grade a submission inside Classroom B owned by Teacher B. Expected: `PERMISSION_DENIED`.
