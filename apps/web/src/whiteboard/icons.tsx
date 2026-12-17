import type { ReactNode } from "react";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const NoteIcon = () => (
  <Icon>
    <rect x="4" y="4" width="16" height="16" rx="2" />
    <path d="M8 9h8M8 13h6" />
  </Icon>
);
export const AreaIcon = () => (
  <Icon>
    <rect x="3" y="5" width="18" height="14" rx="2" strokeDasharray="3 2" />
    <path d="M3 9h18" />
  </Icon>
);
export const FileIcon = () => (
  <Icon>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5" />
  </Icon>
);
export const UndoIcon = () => (
  <Icon>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
  </Icon>
);
export const RedoIcon = () => (
  <Icon>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H10a6 6 0 0 0 0 12h3" />
  </Icon>
);
export const GridIcon = () => (
  <Icon>
    <path d="M4 4h16v16H4zM4 12h16M12 4v16" />
  </Icon>
);
export const ExportIcon = () => (
  <Icon>
    <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
  </Icon>
);
export const ImportIcon = () => (
  <Icon>
    <path d="M12 15V3M7 8l5-5 5 5M5 21h14" />
  </Icon>
);
export const AlignLeftIcon = () => (
  <Icon>
    <path d="M4 3v18M8 7h10M8 15h6" />
  </Icon>
);
export const AlignTopIcon = () => (
  <Icon>
    <path d="M3 4h18M7 8v10M15 8v6" />
  </Icon>
);
export const AlignCenterXIcon = () => (
  <Icon>
    <path d="M12 3v18M6 7h12M8 15h8" />
  </Icon>
);
export const AlignCenterYIcon = () => (
  <Icon>
    <path d="M3 12h18M7 6v12M15 8v8" />
  </Icon>
);
export const DistributeXIcon = () => (
  <Icon>
    <path d="M4 4v16M20 4v16" />
    <rect x="9" y="8" width="6" height="8" rx="1" />
  </Icon>
);
export const DistributeYIcon = () => (
  <Icon>
    <path d="M4 4h16M4 20h16" />
    <rect x="8" y="9" width="8" height="6" rx="1" />
  </Icon>
);
export const ArrangeIcon = () => (
  <Icon>
    <rect x="4" y="4" width="7" height="7" rx="1" />
    <rect x="13" y="4" width="7" height="7" rx="1" />
    <rect x="4" y="13" width="7" height="7" rx="1" />
    <rect x="13" y="13" width="7" height="7" rx="1" />
  </Icon>
);

export const TaskIcon = () => (
  <Icon>
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M8.5 12.2l2.4 2.4 4.6-5" />
  </Icon>
);
