import { SigningDoneShell } from "@/components/signing/signing-done-shell";
import { SigningStateScreen } from "@/components/signing/signing-state-screen";

type SignDonePageProps = {
  searchParams?: Promise<{
    approved?: string | string[];
    status?: string | string[];
    title?: string | string[];
  }>;
};

export default async function SignDonePage({
  searchParams,
}: SignDonePageProps) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const status = Array.isArray(resolvedSearchParams?.status)
    ? resolvedSearchParams.status[0]
    : resolvedSearchParams?.status;

  if (status === "voided") {
    return (
      <SigningStateScreen
        description="Gönderen bu belgeyi iptal etti. Başka bir işlem yapmanıza gerek yok."
        title="Bu zarf geçersiz kılındı"
      />
    );
  }

  if (status === "declined") {
    return (
      <SigningStateScreen
        description="Bir imzalayan reddetti veya bir onaylayan bu belgeyi reddetti. Başka bir işlem yapmanıza gerek yok."
        title="Bu zarf reddedildi"
      />
    );
  }

  const envelopeTitle = Array.isArray(resolvedSearchParams?.title)
    ? resolvedSearchParams.title[0]
    : resolvedSearchParams?.title;

  return (
    <SigningDoneShell
      approved={resolvedSearchParams?.approved === "1"}
      envelopeTitle={envelopeTitle}
    />
  );
}
