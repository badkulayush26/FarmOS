'use client';

import { createContext, useContext, type ReactNode } from 'react';

const WorkspaceScope = createContext<string | null>(null);

export function WorkspaceProvider({ organizationId, children }: { organizationId: string; children: ReactNode }) {
  return <WorkspaceScope.Provider value={organizationId}>{children}</WorkspaceScope.Provider>;
}

export function useWorkspaceScope() {
  const organizationId = useContext(WorkspaceScope);
  if (!organizationId) throw new Error('This form needs an active farm workspace.');
  return organizationId;
}
