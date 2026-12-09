import type { ActivityType, AttendanceStatus, MemberRole } from '@/lib/types';

export const workspaceChangeKey = 'farmos.workspace.changed';
export const workspaceBatchLimit = 100;
export const workspaceReviewPageSize = 20;
export const workspaceOperatorRoles: MemberRole[] = ['owner', 'manager', 'supervisor'];

export const attendanceOptions: Record<AttendanceStatus, string> = {
  present: 'Present',
  half_day: 'Half day',
  absent: 'Absent',
  leave: 'Leave',
};

export type WorkspaceReview = {
  id: string;
  title: string;
  activity_type: ActivityType;
  notes: string | null;
  field_name: string | null;
  completed_at: string | null;
  updated_at: string;
  approved_at: string | null;
  approver_name: string | null;
  approval_notes: string | null;
};
