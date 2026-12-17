import type { Config } from "../config.js";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  /** Whether email can be sent at all. Password reset is only offered when it can. */
  readonly enabled: boolean;
  send(message: MailMessage): Promise<void>;
}

/** Sends through an SMTP server. */
class SmtpMailer implements Mailer {
  readonly enabled = true;
  private transport: Promise<{ sendMail(m: object): Promise<unknown> }>;

  constructor(
    url: string,
    private readonly from: string,
  ) {
    this.transport = import("nodemailer").then((m) => m.default.createTransport(url));
  }

  async send(message: MailMessage): Promise<void> {
    await (await this.transport).sendMail({ from: this.from, ...message });
  }
}

/**
 * Development stand-in: prints email to the server console so links can be opened from there.
 * Uses the console directly so it shows even when request logging is off.
 */
class LogMailer implements Mailer {
  readonly enabled = true;

  async send(message: MailMessage): Promise<void> {
    console.info(
      `\n----- Email (not sent; set SMTP_URL to send) -----\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n--------------------------------------------------`,
    );
  }
}

const disabled: Mailer = {
  enabled: false,
  async send() {},
};

/** Keeps sent messages in memory, for tests. */
export class MemoryMailer implements Mailer {
  readonly enabled = true;
  readonly sent: MailMessage[] = [];
  async send(message: MailMessage): Promise<void> {
    this.sent.push(message);
  }
}

export function createMailer(config: Config): Mailer {
  if (config.smtpUrl) return new SmtpMailer(config.smtpUrl, config.mailFrom);
  if (config.logMail) return new LogMailer();
  return disabled;
}
