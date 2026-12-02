import { type Branding } from "../branding.ts";
import { formatDeadline } from "../envelope-deadline.ts";
import { escapeHtml } from "../utils/html.ts";
import { withUserEmailLegalFooter } from "./email-legal-footer.ts";
import { type TransactionalEmailMessage } from "./email.ts";

type SigningInvitationEmailInput = {
  branding: Branding;
  envelopeTitle: string;
  /** The envelope's deadline, when it has one. */
  expiresAt?: number | null;
  /**
   * Sent in Part 11 mode: the signer opens it with their own account, so
   * the email must not say no account is needed.
   */
  part11?: boolean;
  /** An approver is asked to approve, not to sign. A signer by default. */
  role?: "approver" | "signer";
  senderName: string;
  signerEmail: string;
  signerName: string;
  signingUrl: string;
};

/** "This request expires on …", or nothing for an envelope with no deadline. */
export function buildDeadlineLine(
  expiresAt: number | null | undefined,
): string | null {
  return typeof expiresAt === "number"
    ? `${formatDeadline(expiresAt)} tarihinde süresi dolar.`
    : null;
}

/** What the person is asked to do, in the invitation and the reminders. */
export function describeRequestedAction(
  role: "approver" | "signer" = "signer",
) {
  return role === "approver"
    ? {
        accountLine: "onaylamak",
        linkText: "Belgeyi inceleyin ve onaylayın veya reddedin",
        noun: "onayınızı",
        verb: "onaylayın",
      }
    : {
        accountLine: "imzalamak",
        linkText: "Belgeyi inceleyin ve imzalayın",
        noun: "imzanızı",
        verb: "imzalayın",
      };
}

/**
 * The line about accounts. An ordinary envelope needs none. A Part 11
 * envelope is opened with the signer's own account (docs/part11, SIG-01).
 */
export function buildAccountLine(
  productName: string,
  accountLine: string,
  part11 = false,
): string {
  return part11
    ? `Belgeyi ${accountLine} için kendi ${productName} hesabınızın e-posta adresi ve parolası istenecektir.`
    : `Belgeyi ${accountLine} için bir ${productName} hesabına ihtiyacınız yoktur.`;
}

export function buildSigningInvitationEmail(
  input: SigningInvitationEmailInput,
): TransactionalEmailMessage {
  const { productName } = input.branding;
  const action = describeRequestedAction(input.role);
  const subject = `${input.senderName}, "${input.envelopeTitle}" belgesi için ${action.noun} istedi`;
  const deadlineLine = buildDeadlineLine(input.expiresAt);
  const accountLine = buildAccountLine(
    productName,
    action.accountLine,
    input.part11,
  );
  const textBody = [
    `Merhaba ${input.signerName},`,
    "",
    `${input.senderName}, ${productName} aracılığıyla size "${input.envelopeTitle}" belgesini gönderdi.`,
    "",
    `${action.linkText}:`,
    input.signingUrl,
    ...(deadlineLine ? ["", deadlineLine] : []),
    "",
    accountLine,
    "Daha yeni bir davet veya hatırlatma bağlantısı alırsanız en güncel olanı kullanın.",
  ].join("\n");
  const htmlBody = [
    `<p>Merhaba ${escapeHtml(input.signerName)},</p>`,
    `<p>${escapeHtml(input.senderName)}, ${escapeHtml(productName)} aracılığıyla size &ldquo;${escapeHtml(input.envelopeTitle)}&rdquo; belgesini gönderdi.</p>`,
    `<p><a href="${escapeHtml(input.signingUrl)}">${escapeHtml(action.linkText)}</a></p>`,
    deadlineLine ? `<p>${escapeHtml(deadlineLine)}</p>` : "",
    `<p>${escapeHtml(accountLine)}</p>`,
    "<p>Daha yeni bir davet veya hatırlatma bağlantısı alırsanız en güncel olanı kullanın.</p>",
  ].join("");
  const legalFooter = withUserEmailLegalFooter(
    {
      htmlBody,
      textBody,
    },
    input.branding,
  );

  return {
    htmlBody: legalFooter.htmlBody,
    subject,
    template: "signing_invitation",
    textBody: legalFooter.textBody,
    to: input.signerEmail,
  };
}
