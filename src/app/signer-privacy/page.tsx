import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { PublicDocumentShell } from "@/components/layout/public-document-shell";
import { STALE_DRAFT_RETENTION_DAYS } from "@/lib/retention";
import { ServiceConfigurationError } from "@/lib/services/service-config";
import {
  getSettings,
  resolveSettings,
  type ResolvedSettings,
} from "@/lib/settings";
import { resolveSignerPrivacyPage } from "@/lib/signer-privacy";
import { isHostedMode } from "@/lib/utils/env";

export const metadata: Metadata = {
  description: "Burada bir belge imzaladığınızda bilgilerinizin nasıl kullanıldığına ilişkin açıklama.",
  title: "İmzacılar için gizlilik bildirimi",
};

async function loadSignerPrivacySettings(): Promise<ResolvedSettings> {
  try {
    return await getSettings();
  } catch (error) {
    if (error instanceof ServiceConfigurationError) {
      return resolveSettings(null);
    }

    throw error;
  }
}

// A GDPR Article 13 notice for signers, built from the install's settings.
// Shown in the footer when the organization has not linked its own privacy
// policy. The organization remains the controller and should check it.
export default async function SignerPrivacyPage() {
  await connection();

  if (isHostedMode()) {
    redirect("/privacy");
  }

  const settings = await loadSignerPrivacySettings();
  const resolved = resolveSignerPrivacyPage(settings);

  if (resolved.kind === "redirect") {
    redirect(resolved.destination);
  }

  const { notice } = resolved;

  return (
    <PublicDocumentShell
      description={notice.description}
      lastUpdated="2026-11-13"
      title="İmzacılar için gizlilik bildirimi"
    >
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          Sorumlu olan taraf
        </h2>
        <p>
          {notice.organizationSubject} bilgilerinizden sorumludur (&ldquo;veri sorumlusu&rdquo;).{" "}
          {notice.contact ? (
            <>
              Kendileriyle şu adresten iletişime geçebilirsiniz:{" "}
              <a className="underline" href={notice.contact.href}>
                {notice.contact.address}
              </a>
              .
            </>
          ) : (
            "Contact them through the person who sent you the document."
          )}
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          Hangi veriler toplanır
        </h2>
        <ul className="list-disc space-y-2 pl-6">
          <li>Gönderici tarafından sağlanan adınız ve e-posta adresiniz.</li>
          <li>
            Girdiğiniz bilgiler: imzanız veya parafınız (yazılı veya çizili), tarihler,
 metinler ve onay kutuları veya reddetme nedeniniz.
          </li>
          <li>
            İmza kanıtları: belgenizi ne zaman açtığınız, kabul ettiğiniz ve imzaladığınız, IP
 adresiniz, tarayıcı bilgileri ve geçtiğiniz doğrulamalar (örneğin e-postayla gelen kod).
          </li>
          <li>Belge ile ilgili olarak size gönderilen e-postaların kayıtları.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          Neden ve hangi hukuki dayanakla
        </h2>
        <p>
          Belgeyi inceleyip imzalamanıza olanak tanımak, kopyaları iletmek ve kimin, neyi, ne zaman imzaladığına dair kanıt tutmak amacıyla. Hukuki dayanağı; taraf olduğunuz bir sözleşmenin ifası veya kurulması için gereken adımların atılması (GDPR Madde 6(1)(b)), kuruluşun anlaşmayı kanıtlama konusundaki meşru menfaati (Madde 6(1)(f)) ve kayıt tutma yönündeki yasal yükümlülüklerdir (Madde 6(1)(c)).
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          Verilerinizi başka kimler işler
        </h2>
        <p>{notice.processors}</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          Ne kadar süre saklanır
        </h2>
        <p>
          {notice.retention} Gönderilmemiş taslaklar, {" "}
          {String(STALE_DRAFT_RETENTION_DAYS)} gün boyunca değişiklik yapılmadığında silinir.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
          Haklarınız
        </h2>
        <p>{notice.rights}</p>
      </section>
    </PublicDocumentShell>
  );
}
