import { type DbExecutor, getDb } from "./db/connection.ts";
import {
  renewRecipientDownloadLinks,
  type RenewedDownloadLinks,
} from "./downloads.ts";
import { getBranding } from "./settings.ts";
import { recordEmailSent } from "./services/audit.ts";
import { createEmailService, type EmailService } from "./services/email.ts";
import { withUserEmailLegalFooter } from "./services/email-legal-footer.ts";
import { RECIPIENT_DOWNLOAD_LINK_TTL_SECONDS } from "./types/domain.ts";
import { escapeHtml } from "./utils/html.ts";

const TTL_DAYS = RECIPIENT_DOWNLOAD_LINK_TTL_SECONDS / (24 * 60 * 60);

/** Sends fresh download links to the signer an expired link belonged to. */
export async function sendFreshDownloadLinks(
  token: string,
  {
    database = getDb(),
    emailService = createEmailService(),
  }: { database?: DbExecutor; emailService?: EmailService } = {},
): Promise<RenewedDownloadLinks> {
  const branding = await getBranding();

  return renewRecipientDownloadLinks(token, {
    database,
    async sendLinks({ envelope, evidenceUrl, signedUrl, signer }) {
      const subject = `"${envelope.title}" için yeni indirme bağlantıları`;
      const textBody = [
        `Merhaba ${signer.name},`,
        "",
        `${branding.productName} üzerindeki "${envelope.title}" belgesi için yeni indirme bağlantıları aşağıdadır. Bu bağlantılar ${String(TTL_DAYS)} gün boyunca geçerlidir.`,
        "",
        ...(signedUrl ? [`Signed PDF: ${signedUrl}`] : []),
        `Sertifika: ${evidenceUrl}`,
        "",
        "Dosyaları indirip saklayın: bunlar kayıtların sizin kopyanızdır.",
      ].join("\n");
      const htmlBody = [
        `<p>Merhaba ${escapeHtml(signer.name)},</p>`,
        `<p>${escapeHtml(branding.productName)} üzerindeki &ldquo;${escapeHtml(envelope.title)}&rdquo; belgesi için yeni indirme bağlantıları aşağıdadır. Bu bağlantılar ${String(TTL_DAYS)} gün boyunca geçerlidir.</p>`,
        "<p>",
        signedUrl
          ? `<a href="${escapeHtml(signedUrl)}">İmzalı PDF'i indir</a><br />`
          : "",
        `<a href="${escapeHtml(evidenceUrl)}">Sertifikayı indir</a></p>`,
        "<p>Dosyaları indirip saklayın: bunlar kayıtların sizin kopyanızdır.</p>",
      ].join("");
      const body = withUserEmailLegalFooter({ htmlBody, textBody }, branding);
      const delivery = await emailService.send({
        htmlBody: body.htmlBody,
        subject,
        template: "download_links",
        textBody: body.textBody,
        to: signer.email,
      });

      await recordEmailSent(
        {
          envelopeId: envelope.id,
          messageId: delivery.messageId,
          recipient: signer.email,
          signerId: signer.id,
          template: "download_links",
        },
        database,
      );
    },
  });
}
