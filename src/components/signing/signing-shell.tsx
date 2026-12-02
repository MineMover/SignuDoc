"use client";

import type {
  SigningPayload,
  SigningVerificationState,
} from "@/lib/schemas/signing";
import { EmbedParentMessage } from "./embed-parent-message";
import { SignerVerificationScreen } from "./signer-verification-screen";
import { SigningStateScreen } from "./signing-state-screen";
import {
  SigningLiveShell,
  type ProviderSignatureProblem,
} from "./signing-live-shell";

type SigningUnavailableState =
  "already-signed" | "completed" | "declined" | "error" | "expired" | "voided";

type SigningShellProps = {
  /**
   * Set on an embedded signing page: the site framing it, which is told
   * when the signer signs or declines, or why the page cannot be used.
   */
  embedOrigin?: string | null;
  initialState?: SigningUnavailableState;
  record?: SigningPayload;
  /** Set when the signer came back from a signing provider without signing. */
  signatureProblem?: ProviderSignatureProblem | null;
  token: string;
  verification?: SigningVerificationState;
};

const tokenStateCopy: Record<
  SigningUnavailableState,
  { description: string; title: string }
> = {
  error: {
    title: "Bir şeyler ters gitti. Lütfen tekrar deneyin.",
    description:
      "Bu belgeyi şu anda yükleyemedik. Sayfayı yenileyin veya göndericiden yeni bir imzalama bağlantısı isteyin.",
  },
  expired: {
    title: "Bu bağlantının süresi doldu",
    description: "Göndericiden yeni bir imzalama bağlantısı isteyin.",
  },
  "already-signed": {
    title: "Zaten tamamladınız",
    description:
      "Bu belgeyi zaten imzaladınız veya onayladınız. Başka bir işlem yapmanıza gerek yok.",
  },
  completed: {
    title: "Bu zarf tamamlandı",
    description:
      "Herkes bu belgeyi imzaladı. Başka bir işlem yapmanıza gerek yok.",
  },
  voided: {
    title: "Bu zarf geçersiz kılındı",
    description:
      "Gönderici bu belgeyi iptal etti. Başka bir işlem yapmanıza gerek yok.",
  },
  declined: {
    title: "Bu zarf reddedildi",
    description:
      "Bir imzalayan reddetti veya bir onaylayan bu belgeyi reddetti. Başka bir işlem yapmanıza gerek yok.",
  },
};

export function SigningShell({
  embedOrigin = null,
  initialState,
  record,
  signatureProblem,
  token,
  verification,
}: SigningShellProps) {
  if (record) {
    return (
      <SigningLiveShell
        embedOrigin={embedOrigin}
        record={record}
        signatureProblem={signatureProblem}
      />
    );
  }

  if (verification) {
    return <SignerVerificationScreen state={verification} token={token} />;
  }

  const state = initialState ?? "error";
  const tokenState = tokenStateCopy[state];

  return (
    <>
      {embedOrigin ? (
        <EmbedParentMessage
          message={{ state, type: "signudoc:error" }}
          origin={embedOrigin}
        />
      ) : null}
      <SigningStateScreen
        description={
          embedOrigin && state === "expired"
            ? "Kullandığınız uygulamadan yeni bir imzalama bağlantısı isteyin."
            : tokenState.description
        }
        title={tokenState.title}
      />
    </>
  );
}
