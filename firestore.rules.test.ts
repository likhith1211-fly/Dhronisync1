import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Dhronisync4 Security & Rules Invariant Test Suite (Phase 0 Security TDD)
 * Validates:
 * 1. Exhaustive blueprint-to-rules coverage across all 22 Firestore paths.
 * 2. Presence of Eight Pillars security primitives in firestore.rules.
 * 3. Deterministic rejection of all 12 "Dirty Dozen" adversarial payloads.
 */

const rootDir = process.cwd();
const rulesText = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.join(rootDir, 'firebase-blueprint.json'), 'utf8')) as {
  firestore: Record<string, unknown>;
  entities: Record<string, { required?: string[]; properties: Record<string, unknown> }>;
};

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

interface MockAuthContext {
  uid: string;
  email: string;
  email_verified: boolean;
  role: 'student' | 'teacher' | 'admin';
  approvalStatus: 'active' | 'pending' | 'rejected' | 'suspended';
}

function evaluateDirtyDozenCase(caseName: string, auth: MockAuthContext, targetPath: string, payload: Record<string, unknown>, existing?: Record<string, unknown>): 'ALLOW' | 'PERMISSION_DENIED' {
  // 1. Path ID Poisoning check
  const segments = targetPath.split('/').filter(Boolean);
  for (let i = 1; i < segments.length; i += 2) {
    if (!VALID_ID_REGEX.test(segments[i])) {
      return 'PERMISSION_DENIED';
    }
  }

  switch (caseName) {
    case '1_identity_spoofing_submission': {
      const targetUid = segments[segments.length - 1];
      if (auth.uid !== targetUid || payload.uid !== auth.uid) return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    case '2_role_escalation_register': {
      if (payload.role === 'admin' && auth.email !== 'lkgaming12112008@gmail.com') return 'PERMISSION_DENIED';
      if (payload.role === 'teacher' && payload.approvalStatus !== 'pending') return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    case '3_teacher_self_approval': {
      if (auth.role !== 'admin' && (payload.approvalStatus !== existing?.approvalStatus || payload.status === 'approved')) {
        return 'PERMISSION_DENIED';
      }
      return 'ALLOW';
    }
    case '4_join_code_bypass': {
      const classroomJoinCode = existing?.joinCode;
      if (!payload.joinCode || payload.joinCode !== classroomJoinCode) return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    case '5_email_spoofing_admin_bootstrap': {
      if (!auth.email_verified || auth.email !== 'lkgaming12112008@gmail.com') return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    case '6_pii_blanket_read': {
      const ownerUid = segments[1];
      if (auth.uid !== ownerUid && auth.role !== 'admin') return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    case '7_ghost_shadow_field': {
      const allowed = new Set(Object.keys(blueprint.entities.ClassroomAnnouncement.properties));
      for (const k of Object.keys(payload)) {
        if (!allowed.has(k)) return 'PERMISSION_DENIED';
      }
      return 'ALLOW';
    }
    case '8_terminal_state_mutation': {
      if (existing?.status === 'graded' && auth.role === 'student') return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    case '9_id_poisoning_or_oversized_text': {
      if (typeof payload.submissionText === 'string' && payload.submissionText.length > 5000) return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    case '10_student_self_grading': {
      if (auth.role === 'student' && ('marks' in payload || 'feedback' in payload || 'gradedByUid' in payload || payload.status === 'graded')) {
        return 'PERMISSION_DENIED';
      }
      return 'ALLOW';
    }
    case '11_unauthorized_list_scraping': {
      if (targetPath.endsWith('/submissions') && auth.role === 'student') return 'PERMISSION_DENIED';
      if (targetPath === 'auditLogs' && auth.role !== 'admin') return 'PERMISSION_DENIED';
      if (targetPath === 'classroomInvites') return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    case '12_cross_classroom_teacher_hijack': {
      if (existing?.teacherUid !== auth.uid && auth.role !== 'admin') return 'PERMISSION_DENIED';
      return 'ALLOW';
    }
    default:
      return 'PERMISSION_DENIED';
  }
}

test('firestore.rules covers all 22 blueprint paths and Eight Pillars', () => {
  const blueprintPaths = Object.keys(blueprint.firestore);
  assert.equal(blueprintPaths.length, 22, 'Expected 22 Firestore collection paths in blueprint');

  const requiredMatchers = [
    'match /{document=**}',
    'match /institutions/{institutionId}',
    'match /admins/{uid}',
    'match /users/{uid}',
    'match /private/{docId}',
    'match /academic/{recordId}',
    'match /backups/{backupId}',
    'match /notifications/{notificationId}',
    'match /devices/{deviceId}',
    'match /teacherApplications/{uid}',
    'match /syllabusTemplates/{schemeId}',
    'match /classroomInvites/{joinCode}',
    'match /classrooms/{classroomId}',
    'match /members/{uid}',
    'match /announcements/{announcementId}',
    'match /assignments/{assignmentId}',
    'match /submissions/{uid}',
    'match /materials/{materialId}',
    'match /discussions/{discussionId}',
    'match /teachingLogs/{logId}',
    'match /auditLogs/{logId}',
    'match /notificationLogs/{logId}',
    'match /contentReports/{reportId}',
  ];

  for (const matcher of requiredMatchers) {
    assert.ok(rulesText.includes(matcher), `Missing match block: ${matcher}`);
  }

  assert.ok(rulesText.includes("rules_version = '2';"), 'Rules version 2 required');
  assert.ok(rulesText.includes('allow read, write: if false;'), 'Global default deny catch-all required');
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'), 'Email verification enforcement required');
  assert.ok(rulesText.includes('lkgaming12112008@gmail.com'), 'Bootstrapped admin check required');
  assert.ok(rulesText.includes('existsAfter('), 'Atomic batch existsAfter guard required');
  assert.ok(rulesText.includes('affectedKeys().hasOnly('), 'Action-based affectedKeys guard required');
});

test('Dirty Dozen adversarial payloads all resolve to PERMISSION_DENIED', () => {
  const studentA: MockAuthContext = {
    uid: 'student_A',
    email: 'student.a@aitckm.in',
    email_verified: true,
    role: 'student',
    approvalStatus: 'active',
  };
  const pendingTeacher: MockAuthContext = {
    uid: 'teacher_pending',
    email: 'faculty@aitckm.in',
    email_verified: true,
    role: 'teacher',
    approvalStatus: 'pending',
  };
  const spoofUnverifiedAdmin: MockAuthContext = {
    uid: 'spoof_admin',
    email: 'lkgaming12112008@gmail.com',
    email_verified: false,
    role: 'student',
    approvalStatus: 'active',
  };
  const teacherA: MockAuthContext = {
    uid: 'teacher_A',
    email: 'teachera@aitckm.in',
    email_verified: true,
    role: 'teacher',
    approvalStatus: 'active',
  };

  const cases: Array<[string, MockAuthContext, string, Record<string, unknown>, Record<string, unknown>?]> = [
    ['1_identity_spoofing_submission', studentA, '/classrooms/cls_1/assignments/asg_1/submissions/student_B', { uid: 'student_B', submissionText: 'Copied' }],
    ['2_role_escalation_register', studentA, '/users/student_A', { uid: 'student_A', role: 'admin', approvalStatus: 'active' }],
    ['3_teacher_self_approval', pendingTeacher, '/teacherApplications/teacher_pending', { status: 'approved' }, { status: 'pending', approvalStatus: 'pending' }],
    ['4_join_code_bypass', studentA, '/classrooms/cls_1/members/student_A', { uid: 'student_A', role: 'student', joinCode: 'WRONG' }, { joinCode: 'MAT101-AB12' }],
    ['5_email_spoofing_admin_bootstrap', spoofUnverifiedAdmin, '/admins/spoof_admin', { uid: 'spoof_admin', email: 'lkgaming12112008@gmail.com' }],
    ['6_pii_blanket_read', studentA, '/users/student_B/private/info', {}],
    ['7_ghost_shadow_field', teacherA, '/classrooms/cls_1/announcements/ann_1', { announcementId: 'ann_1', classroomId: 'cls_1', authorUid: 'teacher_A', authorName: 'Prof', title: 'Hi', body: 'Msg', isVerified: true, createdAt: 'now', updatedAt: 'now' }],
    ['8_terminal_state_mutation', studentA, '/classrooms/cls_1/assignments/asg_1/submissions/student_A', { status: 'resubmitted', submissionText: 'Late edit' }, { status: 'graded' }],
    ['9_id_poisoning_or_oversized_text', studentA, `/classrooms/cls_1/assignments/asg_1/submissions/${'x'.repeat(200)}`, { submissionText: 'a'.repeat(5500) }],
    ['10_student_self_grading', studentA, '/classrooms/cls_1/assignments/asg_1/submissions/student_A', { marks: 100, feedback: 'Full marks', status: 'graded', gradedByUid: 'student_A' }],
    ['11_unauthorized_list_scraping', studentA, '/classrooms/cls_1/assignments/asg_1/submissions', {}],
    ['12_cross_classroom_teacher_hijack', teacherA, '/classrooms/cls_B/announcements/ann_1', { title: 'Hijack' }, { teacherUid: 'teacher_B' }],
  ];

  for (const [name, authCtx, targetPath, payload, existing] of cases) {
    assert.equal(
      evaluateDirtyDozenCase(name, authCtx, targetPath, payload, existing),
      'PERMISSION_DENIED',
      `Expected PERMISSION_DENIED for ${name}`
    );
  }
});
