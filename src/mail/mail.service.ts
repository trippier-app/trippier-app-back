import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

const SEND_TIMEOUT_MS = 15_000;

/**
 * Renders one digit of the code as a keycap, matching the landing's mail.
 *
 * @param digit - The character to show.
 * @returns The cell markup.
 */
function keycap(digit: string): string {
  return `<td style="width:52px;height:64px;text-align:center;vertical-align:middle;font-family:'Courier New',ui-monospace,monospace;font-size:32px;font-weight:600;color:#f2f5f3;background:#131817;border:1px solid #1d2422;border-radius:8px;">${digit}</td>`;
}

/**
 * Builds the HTML body of the registration code email.
 *
 * @param to - Recipient address, shown in the mail's own header.
 * @param code - The six-digit code.
 * @param sentAt - When the code was issued, already formatted.
 * @param expiresAt - When the code stops working, already formatted.
 * @param clientIp - Origin of the request, or an em dash when unknown.
 * @returns The full HTML document.
 */
function otpHtml(
  to: string,
  code: string,
  sentAt: string,
  expiresAt: string,
  clientIp: string,
): string {
  const digits = code.padEnd(6, '0').split('');
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Votre code de vérification trippier</title>
</head>
<body style="margin:0;padding:0;background:#0d1110;font-family:'Segoe UI',ui-sans-serif,Arial,sans-serif;-webkit-font-smoothing:antialiased;">

<table width="100%" cellpadding="0" cellspacing="0" style="background:#0d1110;padding:48px 16px 64px;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:720px;">
<tr><td>

  <table width="100%" cellpadding="0" cellspacing="0" style="background:#101413;border:1px solid #1d2422;border-radius:14px;overflow:hidden;box-shadow:0 30px 80px -30px rgba(0,0,0,0.7);">

    <tr><td style="background:#131817;border-bottom:1px solid #1d2422;padding:12px 16px;">
      <table width="100%" cellpadding="0" cellspacing="0"><tr>
        <td style="width:11px;padding:0;"><div style="width:11px;height:11px;background:#e78f8f;border-radius:50%;"></div></td>
        <td style="width:8px;"></td>
        <td style="width:11px;padding:0;"><div style="width:11px;height:11px;background:#e4c87a;border-radius:50%;"></div></td>
        <td style="width:8px;"></td>
        <td style="width:11px;padding:0;"><div style="width:11px;height:11px;background:#4ee39a;border-radius:50%;"></div></td>
        <td style="padding-left:12px;font-family:'Courier New',ui-monospace,monospace;font-size:12px;color:#91a09b;">
          inbox · ${to}
        </td>
        <td style="text-align:right;font-size:13px;color:#91a09b;letter-spacing:4px;">&#9993;&nbsp;&nbsp;&#128465;&nbsp;&nbsp;&#8942;</td>
      </tr></table>
    </td></tr>

    <tr><td style="border-bottom:1px solid #1d2422;padding:18px 24px;">
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="width:72px;font-family:'Courier New',ui-monospace,monospace;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#91a09b;padding:4px 0;">De</td>
          <td style="font-size:13px;color:#c3cec9;padding:4px 0;"><strong style="color:#f2f5f3;font-weight:500;">trippier</strong> &lt;noreply@trippier.dev&gt;</td>
        </tr>
        <tr>
          <td style="width:72px;font-family:'Courier New',ui-monospace,monospace;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#91a09b;padding:4px 0;">À</td>
          <td style="font-size:13px;color:#c3cec9;padding:4px 0;">${to}</td>
        </tr>
        <tr>
          <td style="width:72px;font-family:'Courier New',ui-monospace,monospace;font-size:11px;text-transform:uppercase;letter-spacing:0.06em;color:#91a09b;padding:4px 0;">Objet</td>
          <td style="font-size:13px;padding:4px 0;">
            <strong style="color:#f2f5f3;font-weight:500;">Votre code de vérification : ${digits.slice(0, 3).join('')} ${digits.slice(3).join('')}</strong>
          </td>
        </tr>
      </table>
    </td></tr>

    <tr><td style="padding:48px 44px 40px;background:#101413;">

      <div style="font-size:15px;font-weight:600;color:#f2f5f3;letter-spacing:-0.01em;margin-bottom:28px;">
        trippier
      </div>

      <h2 style="margin:0 0 14px;font-size:26px;font-weight:600;color:#f2f5f3;line-height:1.2;letter-spacing:-0.02em;">
        Confirmez votre adresse pour activer votre compte.
      </h2>
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#c3cec9;">
        Quelqu'un — sûrement vous — vient de créer un compte trippier avec
        l'adresse <span style="color:#4ee39a;">${to}</span>.
        Utilisez le code ci-dessous pour terminer l'inscription.
      </p>

      <table width="100%" cellpadding="0" cellspacing="0" style="margin:32px 0 22px;">
      <tr><td style="background:#0d1110;border:1px solid #1d2422;border-left:3px solid #4ee39a;border-radius:12px;padding:28px 24px;text-align:center;">
        <div style="font-family:'Courier New',ui-monospace,monospace;font-size:10.5px;text-transform:uppercase;letter-spacing:0.08em;color:#91a09b;margin-bottom:14px;">Code à usage unique</div>
        <table cellpadding="0" cellspacing="0" style="margin:0 auto;">
        <tr>
          ${keycap(digits[0])}
          <td style="width:8px;"></td>
          ${keycap(digits[1])}
          <td style="width:8px;"></td>
          ${keycap(digits[2])}
          <td style="width:12px;text-align:center;vertical-align:middle;font-family:'Courier New',ui-monospace,monospace;font-size:24px;color:#697573;">·</td>
          ${keycap(digits[3])}
          <td style="width:8px;"></td>
          ${keycap(digits[4])}
          <td style="width:8px;"></td>
          ${keycap(digits[5])}
        </tr>
        </table>
        <table cellpadding="0" cellspacing="0" style="margin:18px auto 0;">
        <tr>
          <td style="width:7px;padding:0;vertical-align:middle;"><div style="width:7px;height:7px;background:#4ee39a;border-radius:50%;"></div></td>
          <td style="width:6px;"></td>
          <td style="font-family:'Courier New',ui-monospace,monospace;font-size:11.5px;color:#91a09b;vertical-align:middle;">expire à ${expiresAt}</td>
        </tr>
        </table>
      </td></tr>
      </table>

      <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:32px;">
      <tr><td style="background:#131817;border:1px solid #1d2422;border-left:3px solid #697573;border-radius:8px;padding:14px 16px;font-size:13px;line-height:1.55;color:#c3cec9;">
        <strong style="color:#f2f5f3;">Vous n'avez pas demandé ce code ?</strong>
        Vous pouvez ignorer ce message — le compte restera inactif sans lui.
        Si vous recevez plusieurs tentatives, prévenez-nous à
        <a href="mailto:security@trippier.dev" style="color:#4ee39a;text-decoration:underline;">security@trippier.dev</a>.
      </td></tr>
      </table>

      <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;background:#0d1110;border:1px solid #1d2422;border-radius:8px;">
      <tr><td style="padding:14px 16px;">
        <table width="100%" cellpadding="0" cellspacing="0"><tr>
          <td width="50%">
            <div style="font-family:'Courier New',ui-monospace,monospace;font-size:10.5px;text-transform:uppercase;letter-spacing:0.06em;color:#697573;margin-bottom:3px;">demandé</div>
            <div style="font-family:'Courier New',ui-monospace,monospace;font-size:12px;color:#f2f5f3;">${sentAt}</div>
          </td>
          <td width="50%">
            <div style="font-family:'Courier New',ui-monospace,monospace;font-size:10.5px;text-transform:uppercase;letter-spacing:0.06em;color:#697573;margin-bottom:3px;">ip</div>
            <div style="font-family:'Courier New',ui-monospace,monospace;font-size:12px;color:#f2f5f3;">${clientIp}</div>
          </td>
        </tr></table>
      </td></tr>
      </table>

      <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:36px;border-top:1px solid #1d2422;">
      <tr><td style="padding-top:24px;text-align:center;color:#697573;font-size:12px;line-height:1.6;">
        Vous recevez cet email parce qu'un compte trippier a été créé avec cette adresse.
      </td></tr>
      </table>

    </td></tr>

  </table>

</td></tr>
</table>
</td></tr>
</table>

</body>
</html>`;
}

/**
 * Sends the app's transactional mail over SMTP — Mailhog in development,
 * whatever the deployment configures in production.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: ConfigService) {
    const user = config.get<string>('SMTP_USER');
    const pass = config.get<string>('SMTP_PASS');
    this.from = config.get<string>('SMTP_FROM') ?? 'noreply@trippier.dev';
    this.transporter = nodemailer.createTransport({
      host: config.get<string>('SMTP_HOST') ?? 'host.docker.internal',
      port: Number(config.get<string>('SMTP_PORT') ?? 1025),
      secure: false,
      ignoreTLS: !user,
      auth: user && pass ? { user, pass } : undefined,
      connectionTimeout: SEND_TIMEOUT_MS,
      greetingTimeout: SEND_TIMEOUT_MS,
      socketTimeout: SEND_TIMEOUT_MS,
    });
  }

  /**
   * Mails the six-digit code that activates a freshly registered account.
   *
   * @param to - Address the account was registered with.
   * @param code - The code to display.
   * @param expiresAt - Moment the code stops being accepted.
   * @param clientIp - Origin of the request, shown for recognition.
   * @returns Nothing, once the SMTP server has taken the message.
   * @throws When the message cannot be delivered to the SMTP server.
   */
  async sendOtpCode(to: string, code: string, expiresAt: Date, clientIp?: string): Promise<void> {
    const html = otpHtml(
      to,
      code,
      formatMoment(new Date()),
      formatTime(expiresAt),
      clientIp?.trim() || '—',
    );
    await this.transporter.sendMail({
      from: this.from,
      to,
      subject: `Votre code de vérification trippier : ${code}`,
      html,
    });
    this.logger.log(`Verification code sent to ${to}`);
  }
}

/**
 * Formats a date as the mail's "requested at" stamp.
 *
 * @param moment - The instant to render.
 * @returns A UTC day-and-time string.
 */
function formatMoment(moment: Date): string {
  const day = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(moment);
  return `${day} · ${formatTime(moment)}`;
}

/**
 * Formats a date as the mail's expiry stamp.
 *
 * @param moment - The instant to render.
 * @returns A UTC time string.
 */
function formatTime(moment: Date): string {
  const time = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
  }).format(moment);
  return `${time} UTC`;
}
