import type { MailMessage } from "./mailer.js";

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function layout(title: string, paragraphs: string[], button: { label: string; url: string }) {
  const html = `<!doctype html><html><body style="margin:0;background:#f6f7fb;font-family:Segoe UI,Arial,sans-serif;color:#1f2433">
<div style="max-width:480px;margin:32px auto;padding:32px;background:#fff;border-radius:18px;border:1px solid #e3e7ef">
<p style="margin:0 0 20px;font-weight:700;color:#5b6cff">Consilium</p>
<h1 style="margin:0 0 12px;font-size:20px">${escape(title)}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 12px;line-height:1.5">${escape(p)}</p>`).join("\n")}
<p style="margin:24px 0"><a href="${escape(button.url)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#5b6cff;color:#fff;text-decoration:none;font-weight:600">${escape(button.label)}</a></p>
<p style="margin:0;color:#6b7386;font-size:12px">You can turn off email notifications in your account settings.</p>
</div></body></html>`;
  const text = [title, "", ...paragraphs, "", `${button.label}: ${button.url}`].join("\n");
  return { html, text };
}

export function passwordResetMail(to: string, name: string, url: string): MailMessage {
  const { html, text } = layout(
    "Reset your password",
    [
      `Hi ${name}, someone asked to reset the password of your Consilium account.`,
      "The link works once and for one hour. If it wasn't you, ignore this email; your password stays the same.",
    ],
    { label: "Choose a new password", url },
  );
  return { to, subject: "Reset your Consilium password", text, html };
}

export function taskAssignedMail(
  to: string,
  actor: string,
  task: string,
  project: string,
  url: string,
): MailMessage {
  const { html, text } = layout(
    `${actor} assigned you to “${task}”`,
    [`The task is in the project ${project}.`],
    { label: "Open task", url },
  );
  return { to, subject: `New task: ${task}`, text, html };
}

export function addedToProjectMail(
  to: string,
  actor: string,
  project: string,
  url: string,
): MailMessage {
  const { html, text } = layout(
    `${actor} added you to ${project}`,
    ["You can now see the project's folders and tasks."],
    { label: "Open Consilium", url },
  );
  return { to, subject: `You were added to ${project}`, text, html };
}
