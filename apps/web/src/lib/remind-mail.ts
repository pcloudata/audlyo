/**
 * Remind Me confirmation mail via Resend (transactional).
 * Never invents secrets — unset keys → mailMode "unset", no send.
 */

export type RemindMailMode = "resend" | "unset";

export interface RemindMailEnv {
  apiKey: string;
  from: string;
  appUrl: string;
}

export interface ReminderEmailPayload {
  to: string;
  sessionTitle: string;
  sessionWhen: string;
  sessionId: string;
  category?: string;
  hostName?: string;
}

export interface RemindMailResult {
  sent: boolean;
  mode: RemindMailMode;
  error?: string;
}

export function readRemindMailEnv(
  env: Record<string, string | undefined> = process.env,
): RemindMailEnv {
  return {
    apiKey: (env.RESEND_API_KEY || "").trim(),
    from: (env.REMIND_FROM_EMAIL || "").trim(),
    appUrl: (
      env.NEXT_PUBLIC_APP_URL ||
      env.SITE_URL ||
      ""
    ).trim(),
  };
}

export function isRemindMailConfigured(env: RemindMailEnv = readRemindMailEnv()): boolean {
  return Boolean(env.apiKey && env.from);
}

export function remindMailMode(env: RemindMailEnv = readRemindMailEnv()): RemindMailMode {
  return isRemindMailConfigured(env) ? "resend" : "unset";
}

function buildBodies(payload: ReminderEmailPayload, appUrl: string): {
  subject: string;
  text: string;
  html: string;
} {
  const subject = `Reminder set: ${payload.sessionTitle}`;
  const link = appUrl ? `${appUrl.replace(/\/$/, "")}/` : "https://audlyo.vercel.app/";
  const meta = [
    payload.sessionWhen,
    payload.category,
    payload.hostName ? `Host: ${payload.hostName}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const text = [
    "You're set for an Audlyo session.",
    "",
    payload.sessionTitle,
    meta,
    "",
    `Open Audlyo: ${link}`,
    "",
    "This confirms your Remind Me preference. Pre-session reminder delivery may follow in a later release.",
  ].join("\n");

  const html = `
    <div style="font-family:ui-sans-serif,system-ui,sans-serif;line-height:1.5;color:#0B0D11">
      <p style="margin:0 0 12px">You're set for an Audlyo session.</p>
      <h1 style="font-size:18px;margin:0 0 8px">${escapeHtml(payload.sessionTitle)}</h1>
      <p style="margin:0 0 16px;color:#475569;font-size:14px">${escapeHtml(meta)}</p>
      <p style="margin:0 0 16px">
        <a href="${escapeHtml(link)}" style="color:#ea580c;font-weight:600">Open Audlyo</a>
      </p>
      <p style="margin:0;color:#64748b;font-size:12px">
        This confirms your Remind Me preference. Pre-session reminder delivery may follow in a later release.
      </p>
    </div>
  `.trim();

  return { subject, text, html };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Send confirmation email when Resend is configured; otherwise no-op. */
export async function sendReminderConfirmationEmail(
  payload: ReminderEmailPayload,
  env: RemindMailEnv = readRemindMailEnv(),
): Promise<RemindMailResult> {
  const mode = remindMailMode(env);
  if (mode === "unset") {
    return { sent: false, mode: "unset" };
  }

  const { subject, text, html } = buildBodies(payload, env.appUrl);

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.from,
        to: [payload.to],
        subject,
        text,
        html,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        sent: false,
        mode,
        error: `Resend HTTP ${res.status}${body ? `: ${body.slice(0, 200)}` : ""}`,
      };
    }

    return { sent: true, mode };
  } catch (err) {
    const message = err instanceof Error ? err.message : "send failed";
    return { sent: false, mode, error: message };
  }
}
