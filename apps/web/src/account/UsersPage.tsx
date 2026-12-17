import { useEffect, useState } from "react";
import type { SystemRole, User } from "@consilium/shared";
import { api } from "../api.js";
import { useAuth } from "./auth.js";

const ROLES: { id: SystemRole; label: string; hint: string }[] = [
  { id: "admin", label: "Admin", hint: "Manages users and can create projects" },
  { id: "projectCreator", label: "Project creator", hint: "Can create new projects" },
  { id: "member", label: "Member", hint: "Works in projects they're added to" },
];

/** Admin-only list of all accounts with their roles. */
export function UsersPage() {
  const { user: me, refresh } = useAuth();
  const [users, setUsers] = useState<User[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ users: User[] }>("/api/users")
      .then((r) => setUsers(r.users))
      .catch((e: Error) => setError(e.message));
  }, []);

  const changeRole = async (user: User, systemRole: SystemRole) => {
    setError(null);
    try {
      const { user: updated } = await api<{ user: User }>(`/api/users/${user.id}/role`, {
        method: "PATCH",
        body: { systemRole },
      });
      setUsers((list) => list?.map((u) => (u.id === updated.id ? updated : u)) ?? null);
      if (updated.id === me?.id) await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  };

  return (
    <>
      <header className="page-header">
        <h1>Users</h1>
        <p>Decide who may create projects and who manages this server.</p>
      </header>
      <ul className="role-legend">
        {ROLES.map((r) => (
          <li key={r.id}>
            <span className={`role-chip role-chip--${r.id}`}>{r.label}</span> {r.hint}
          </li>
        ))}
      </ul>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {users === null && !error && <p className="muted">Loading users…</p>}
      {users && (
        <div className="table-card">
          <table className="user-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Joined</th>
                <th>Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <span className="user-name">
                      <span className="avatar" aria-hidden="true">
                        {u.displayName.slice(0, 1).toUpperCase()}
                      </span>
                      {u.displayName}
                      {u.id === me?.id && <span className="muted">(you)</span>}
                    </span>
                  </td>
                  <td>{u.email}</td>
                  <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                  <td>
                    <select
                      aria-label={`Role of ${u.displayName}`}
                      value={u.systemRole}
                      onChange={(e) => void changeRole(u, e.target.value as SystemRole)}
                    >
                      {ROLES.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
