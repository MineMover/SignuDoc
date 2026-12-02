import type { Metadata } from "next";

import { PublicDocumentShell } from "@/components/layout/public-document-shell";
import { VerifyForm } from "@/components/verify/verify-form";

export const metadata: Metadata = {
  description:
    "İmzalı bir PDF'nin veya denetim sertifikasının, bu sitenin ürettiği dosyayla tam olarak aynı olduğunu kontrol edin.",
  title: "Bir belgeyi doğrulayın",
};

export default function VerifyPage() {
  return (
    <PublicDocumentShell
      description="İmzalı bir PDF'nin veya denetim sertifikasının, imzalama tamamlandığında bu sitenin ürettiği dosyayla tam olarak aynı olduğunu kontrol edin. Dosyada ne kadar küçük olursa olsun yapılan her değişiklik farklı bir parmak izi verir."
      title="Bir belgeyi doğrulayın"
    >
      <div className="mx-auto w-full max-w-[52rem] space-y-8">
        <VerifyForm />
        <section className="space-y-3">
          <h2 className="text-xl font-extrabold tracking-[-0.02em] text-(--fg)">
            PDF okuyucuda mührü kontrol etme
          </h2>
          <p>
            Tamamlanan belgeler ve sertifikalar ayrıca dijital bir mühür taşır. Dosyayı Adobe Acrobat Reader'da veya başka bir PDF okuyucuda açın ve imza paneline bakın. Okuyucu, belgenin mühürlendiğinden beri değiştirilip değiştirilmediğini söyler. Kuruluş bir sertifika yetkilisinden sertifika yüklemediyse, okuyucu ayrıca imzalayanın kimliğinin bilinmediğini söyler; bu beklenen bir durumdur ve değişiklik kontrolünü etkilemez.
          </p>
        </section>
      </div>
    </PublicDocumentShell>
  );
}
