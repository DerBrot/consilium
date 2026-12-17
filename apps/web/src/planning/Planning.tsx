import { useState } from "react";
import type { User } from "@consilium/shared";
import { ProjectList } from "./ProjectList.js";
import { ProjectView } from "./ProjectView.js";

export function Planning({ user, onOpenWhiteboard }: { user: User; onOpenWhiteboard(): void }) {
  const [projectId, setProjectId] = useState<string | null>(null);
  if (projectId) {
    return <ProjectView user={user} projectId={projectId} onBack={() => setProjectId(null)} />;
  }
  return <ProjectList user={user} onOpen={setProjectId} onOpenWhiteboard={onOpenWhiteboard} />;
}
