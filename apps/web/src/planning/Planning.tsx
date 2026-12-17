import { useState } from "react";
import type { User } from "@consilium/shared";
import { ProjectList } from "./ProjectList.js";
import { ProjectView } from "./ProjectView.js";

export interface PlanningTarget {
  projectId: string;
  taskId?: string | undefined;
  /** Makes repeated requests for the same task open it again. */
  seq?: number;
}

interface Props {
  user: User;
  /** Project (and task) to open first. */
  initial?: PlanningTarget | null;
  onOpenWhiteboard(): void;
}

export function Planning({ user, initial, onOpenWhiteboard }: Props) {
  const [projectId, setProjectId] = useState<string | null>(initial?.projectId ?? null);
  if (projectId) {
    return (
      <ProjectView
        user={user}
        projectId={projectId}
        initialTaskId={projectId === initial?.projectId ? initial.taskId : undefined}
        onBack={() => setProjectId(null)}
      />
    );
  }
  return <ProjectList user={user} onOpen={setProjectId} onOpenWhiteboard={onOpenWhiteboard} />;
}
