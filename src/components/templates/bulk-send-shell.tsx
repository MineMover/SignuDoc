"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent } from "react";

import { ShellButton } from "@/components/shared/form-shell";
import { PageHeader } from "@/components/shared/page-header";
import { StatusPanel } from "@/components/shared/status-panel";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type BulkSendBatchKey,
  type BulkSendResult,
  type BulkSendRowResult,
  bulkSendBatchKeyForCheck,
  bulkSendPreviewKey,
  copyRecipientPairError,
  serializeBulkSendResultsCsv,
} from "@/lib/bulk-send-csv";
import { PERMITTED_USE_PATH } from "@/lib/permitted-uses";
import { formatReminderInterval } from "@/lib/services/reminders";
import { SIGNATURE_MEANING_DETAILS } from "@/lib/signature-meanings";
import type { UseTemplateData } from "@/lib/templates";
import {
  DEFAULT_ENVELOPE_DEADLINE_DAYS,
  DEFAULT_ENVELOPE_REMINDER_DAYS,
  ENVELOPE_DEADLINE_DAY_OPTIONS,
  ENVELOPE_REMINDER_DAY_OPTIONS,
  signatureMeanings,
  type SignatureMeaning,
} from "@/lib/types/domain";

type BulkSendRequest = {
  copyRecipients: { email: string; name: string }[] | undefined;
  csv: string;
  expiresInDays: number;
  reminderIntervalDays: number | null;
  requireEmailCode: boolean;
  signatureMeaning: SignatureMeaning | null;
};

type BulkSendShellProps = {
  errorMessage?: string;
  exampleCsv: string;
  maxRows: number;
  part11Mode?: boolean;
  template?: UseTemplateData;
};

const genericError = "Bir şeyler ters gitti. Lütfen tekrar deneyin.";

function statusPill(status: BulkSendRowResult["status"]) {
  if (status === "sent" || status === "ok") {
    return "pill pill-success";
  }

  if (status === "failed") {
    return "pill pill-danger";
  }

  return "pill pill-warning";
}

function statusLabel(status: BulkSendRowResult["status"]) {
  if (status === "ok") {
    return "Hazır";
  }

  if (status === "sent") {
    return "Gönderildi";
  }

  if (status === "failed") {
    return "Başarısız";
  }

  return "Atlandı";
}

function downloadResults(
  result: BulkSendResult,
  roleNames: readonly string[],
  templateName: string,
) {
  const csv = serializeBulkSendResultsCsv(result.rows, roleNames);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `${templateName.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "") || "bulk-send"}-results.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function newBulkSendBatchKey(): string {
  return crypto.randomUUID();
}

function csvColumnHelp(roleNames: readonly string[]): string {
  if (roleNames.length === 1) {
    return "Bu şablon için başlıklar name,email şeklindedir. Bir unvan sütunu ekleyebilirsiniz. Her satır ayrı bir zarf oluşturur.";
  }

  return `For this template name the columns after each signer: ${roleNames
    .map((name) => `${name} name, ${name} email`)
    .join("; ")}. A title column is optional.`;
}

export function BulkSendShell({
  errorMessage,
  exampleCsv,
  maxRows,
  part11Mode = false,
  template,
}: BulkSendShellProps) {
  const [csv, setCsv] = useState("");
  const [deadlineDays, setDeadlineDays] = useState(
    DEFAULT_ENVELOPE_DEADLINE_DAYS,
  );
  const [reminderDays, setReminderDays] = useState<number | null>(
    DEFAULT_ENVELOPE_REMINDER_DAYS,
  );
  const [copyName, setCopyName] = useState("");
  const [copyEmail, setCopyEmail] = useState("");
  const batchKeyRef = useRef<BulkSendBatchKey>({
    key: newBulkSendBatchKey(),
    requestKey: null,
  });
  const [requireEmailCode, setRequireEmailCode] = useState(false);
  const [signatureMeaning, setSignatureMeaning] = useState<
    SignatureMeaning | ""
  >("");
  // The preview is only valid for the exact inputs that were checked, so it
  // is stored with the request it came from and sending reuses that request.
  const [checked, setChecked] = useState<{
    key: string;
    preview: BulkSendResult;
    request: BulkSendRequest;
  } | null>(null);
  const [results, setResults] = useState<BulkSendResult | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!template) {
    return (
      <div className="space-y-5">
        <PageHeader title="Toplu Gönder" />
        <StatusPanel
          action={{ href: "/templates", label: "Şablonlara Geri Dön" }}
          description={
            errorMessage ??
            "We couldn't load this template. Try again in a moment."
          }
          title="Bu şablon kullanılamaz"
          tone="error"
        />
      </div>
    );
  }

  const current = template;
  const roleNames = current.roles.map((role) => role.name);
  const copyError = copyRecipientPairError(copyName, copyEmail);
  const copyRecipients =
    copyError === null &&
    copyName.trim().length > 0 &&
    copyEmail.trim().length > 0
      ? [{ email: copyEmail, name: copyName }]
      : [];
  const requestBody: BulkSendRequest = {
    copyRecipients: copyRecipients.length > 0 ? copyRecipients : undefined,
    csv,
    expiresInDays: deadlineDays,
    reminderIntervalDays: reminderDays,
    requireEmailCode,
    signatureMeaning: signatureMeaning || null,
  };
  const requestKey = bulkSendPreviewKey({
    copyEmail,
    copyName,
    csv,
    expiresInDays: deadlineDays,
    reminderIntervalDays: reminderDays,
    requireEmailCode,
    signatureMeaning: signatureMeaning || null,
  });
  // A check that finishes after the inputs changed describes a different
  // batch, so it is ignored until the list is checked again.
  const preview =
    checked && checked.key === requestKey ? checked.preview : null;

  async function postBulkSend(
    request: BulkSendRequest,
    confirm: boolean,
    permittedUseConfirmed = false,
  ) {
    const response = await fetch(`/api/templates/${current.id}/bulk-send`, {
      body: JSON.stringify({
        ...request,
        batchKey: confirm ? batchKeyRef.current.key : undefined,
        confirm,
        permittedUseConfirmed,
      }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });
    const payload = (await response.json().catch(() => null)) as
      (BulkSendResult & { error?: string }) | { error?: string } | null;

    if (!response.ok) {
      throw new Error(payload?.error ?? genericError);
    }

    if (!payload || !("rows" in payload) || !Array.isArray(payload.rows)) {
      throw new Error(genericError);
    }

    return payload;
  }

  async function handleCheck() {
    if (isChecking || isSending || csv.trim().length === 0) {
      return;
    }

    if (copyError) {
      setActionError(copyError);
      return;
    }

    setActionError(null);
    setResults(null);
    setIsChecking(true);

    const request = requestBody;
    const key = requestKey;

    try {
      const checkedPreview = await postBulkSend(request, false);

      batchKeyRef.current = bulkSendBatchKeyForCheck(
        batchKeyRef.current,
        key,
        newBulkSendBatchKey,
      );
      setChecked({
        key,
        preview: checkedPreview,
        request,
      });
    } catch (error) {
      setChecked(null);
      setActionError(error instanceof Error ? error.message : genericError);
    } finally {
      setIsChecking(false);
    }
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file) {
      return;
    }

    const text = await file.text();

    setCsv(text);
    setChecked(null);
    setResults(null);
    setActionError(null);
  }

  async function handleConfirmSend() {
    if (isSending || !checked || !preview || preview.summary.ok === 0) {
      return;
    }

    setActionError(null);
    setIsSending(true);

    try {
      const sent = await postBulkSend(checked.request, true, true);

      setResults(sent);
      setChecked(null);
      setIsConfirming(false);
      batchKeyRef.current = {
        key: newBulkSendBatchKey(),
        requestKey: null,
      };
    } catch (error) {
      setActionError(error instanceof Error ? error.message : genericError);
    } finally {
      setIsSending(false);
    }
  }

  const readyCount = preview?.summary.ok ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        description={`${template.name} · ${template.pageCountLabel} · ${template.fieldCountLabel}`}
        title="Toplu Gönder"
      />

      {results ? (
        <section className="panel space-y-5 p-5 sm:p-8" data-animate="enter">
          <div className="space-y-1">
            <h2 className="text-lg font-extrabold text-(--fg)">Sonuçlar</h2>
            <p className="text-sm leading-6 text-(--secondary)">
              {results.summary.sent} gönderildi
              {results.summary.skipped > 0
                ? ` · ${String(results.summary.skipped)} atlandı`
                : ""}
              {results.summary.failed > 0
                ? ` · ${String(results.summary.failed)} başarısız oldu`
                : ""}
              . Gönderilen her zarf bağımsızdır.
            </p>
          </div>
          <RowTable result={results} roleNames={roleNames} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <ShellButton href="/dashboard" variant="secondary">
              Belgelere git
            </ShellButton>
            <ShellButton
              onClick={() => downloadResults(results, roleNames, current.name)}
              variant="secondary"
            >
              Sonuçları CSV olarak indir
            </ShellButton>
            <ShellButton
              onClick={() => {
                batchKeyRef.current = {
                  key: newBulkSendBatchKey(),
                  requestKey: null,
                };
                setResults(null);
                setChecked(null);
                setActionError(null);
              }}
            >
              Başka bir lote gönder
            </ShellButton>
          </div>
        </section>
      ) : (
        <form
          className="panel space-y-6 p-5 sm:p-8"
          data-animate="enter"
          data-animate-delay="1"
          onSubmit={(event) => {
            event.preventDefault();
            void handleCheck();
          }}
        >
          <div className="space-y-2">
            <h2 className="text-lg font-extrabold text-(--fg)">
              Kim imzalamalı?
            </h2>
            <p className="text-sm leading-6 text-(--secondary)">
              Bir CSV dosyası yükleyin veya aşağıya yapıştırın. {csvColumnHelp(roleNames)} Bir lote
              en fazla {String(maxRows)} zarf gönderebilir. Onaylamadan önce hiçbir şey oluşturulmaz.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="btn-quiet cursor-pointer">
              CSV dosyası yükle
              <input
                accept=".csv,text/csv,text/plain"
                aria-label="CSV dosyası yükle"
                className="sr-only"
                onChange={(event) => {
                  void handleFile(event);
                }}
                type="file"
              />
            </label>
            <button
              className="btn-quiet"
              onClick={() => {
                setCsv(exampleCsv);
                setChecked(null);
                setResults(null);
                setActionError(null);
              }}
              type="button"
            >
              Örneği kullan
            </button>
          </div>

          <label className="grid gap-1.5">
            <span className="text-[0.8125rem] font-semibold text-(--secondary)">
              CSV
            </span>
            <textarea
              aria-label="İmzalaması gereken kişiler"
              className="field-input min-h-40 font-mono text-[0.8125rem] leading-6"
              onChange={(event) => {
                setCsv(event.target.value);
                setChecked(null);
                setActionError(null);
              }}
              spellCheck={false}
              value={csv}
            />
          </label>

          <div className="well space-y-4 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5">
                <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                  İmza son tarihi
                </span>
                <select
                  className="field-input"
                  onChange={(event) =>
                    setDeadlineDays(Number(event.target.value))
                  }
                  value={deadlineDays}
                >
                  {ENVELOPE_DEADLINE_DAY_OPTIONS.map((days) => (
                    <option key={days} value={days}>
                      {days} gün
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5">
                <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                  Automatic reminders
                </span>
                <select
                  className="field-input"
                  onChange={(event) =>
                    setReminderDays(
                      event.target.value === "off"
                        ? null
                        : Number(event.target.value),
                    )
                  }
                  value={reminderDays ?? "off"}
                >
                  <option value="off">{formatReminderInterval(null)}</option>
                  {ENVELOPE_REMINDER_DAY_OPTIONS.map((days) => (
                    <option key={days} value={days}>
                      {formatReminderInterval(days)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="text-sm leading-6 text-(--secondary)">
              Every envelope in the batch gets the same deadline, reminders,
              copy recipient and extra check. Consent and the audit trail are
              the same as a hand-sent envelope.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5">
                <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                  Kopya alıcı adı
                </span>
                <input
                  className="field-input"
                  maxLength={120}
                  onChange={(event) => setCopyName(event.target.value)}
                  placeholder="İsteğe bağlı"
                  type="text"
                  value={copyName}
                />
              </label>
              <label className="grid gap-1.5">
                <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                  Alıcı e-postasını kopyala
                </span>
                <input
                  className="field-input"
                  maxLength={320}
                  onChange={(event) => setCopyEmail(event.target.value)}
                  placeholder="İsteğe bağlı"
                  type="email"
                  value={copyEmail}
                />
              </label>
            </div>
            {copyError ? (
              <p className="notice notice-danger" role="alert">
                {copyError}
              </p>
            ) : null}
            <label className="flex items-start gap-3 text-sm leading-6 text-(--secondary)">
              <Checkbox
                checked={requireEmailCode}
                className="mt-1"
                onCheckedChange={(checked) =>
                  setRequireEmailCode(checked === true)
                }
              />
              Her imzalayan bağlantıyı açtığında tek kullanımlık bir kod gönder
            </label>
            {part11Mode ? (
              <label className="grid max-w-md gap-1.5">
                <span className="text-[0.8125rem] font-semibold text-(--secondary)">
                  Her imzanın ne anlama geldiği
                </span>
                <select
                  className="field-input"
                  onChange={(event) =>
                    setSignatureMeaning(
                      event.target.value as SignatureMeaning | "",
                    )
                  }
                  value={signatureMeaning}
                >
                  <option value="">Birini seçin</option>
                  {signatureMeanings.map((meaning) => (
                    <option key={meaning} value={meaning}>
                      {SIGNATURE_MEANING_DETAILS[meaning].label}
                    </option>
                  ))}
                </select>
                <span className="text-sm leading-6 text-(--secondary)">
                  Bölüm 11 modu, yalnızca kimliği bir yönetici tarafından onaylanmış doğrulanmış hesaba sahip kişilerin imzalamasına izin verir. Bu şartı karşılamayan satırlar, nedeni belirtilerek atlanır.
                </span>
              </label>
            ) : null}
          </div>

          {actionError ? (
            <div className="notice notice-danger" role="alert">
              <p>{actionError}</p>
            </div>
          ) : null}

          {preview ? (
            <div className="space-y-3">
              <p className="text-sm leading-6 text-(--secondary)">
                {readyCount} {readyCount === 1 ? "envelope" : "envelopes"} gönderilebilir
                {preview.summary.skipped > 0
                  ? ` · ${String(preview.summary.skipped)} atlandı`
                  : ""}
                . Onaylamadan önce tabloyu kontrol edin.
              </p>
              <RowTable result={preview} roleNames={roleNames} />
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <ShellButton href="/templates" variant="secondary">
              İptal
            </ShellButton>
            <ShellButton
              disabled={csv.trim().length === 0 || Boolean(copyError)}
              loading={isChecking}
              type="submit"
              variant="secondary"
            >
              {isChecking ? "Checking..." : "Bu listeyi kontrol edin"}
            </ShellButton>
            <ShellButton
              disabled={
                !preview || readyCount === 0 || isChecking || Boolean(copyError)
              }
              onClick={() => {
                setActionError(null);
                setIsConfirming(true);
              }}
            >
              {readyCount > 0
                ? `Send ${String(readyCount)} ${readyCount === 1 ? "envelope" : "envelopes"}`
                : "Zarfları gönder"}
            </ShellButton>
          </div>
        </form>
      )}

      {isConfirming && preview ? (
        <SendManyDialog
          errorMessage={actionError}
          isSending={isSending}
          onCancel={() => {
            if (!isSending) {
              setIsConfirming(false);
            }
          }}
          onConfirm={() => {
            void handleConfirmSend();
          }}
          readyCount={readyCount}
          skippedCount={preview.summary.skipped}
          templateName={current.name}
        />
      ) : null}
    </div>
  );
}

function RowTable({
  result,
  roleNames,
}: {
  result: BulkSendResult;
  roleNames: readonly string[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] border-separate border-spacing-y-2 text-left text-sm">
        <caption className="sr-only">
          {result.summary.sent > 0 ? "Toplu gönderim sonuçları" : "Toplu gönderim önizlemesi"}
        </caption>
        <thead>
          <tr className="text-[0.8125rem] text-(--secondary)">
            <th className="px-3 py-1 font-semibold">Satır</th>
            <th className="px-3 py-1 font-semibold">Durum</th>
            {roleNames.map((name) => (
              <th className="px-3 py-1 font-semibold" key={name}>
                {name}
              </th>
            ))}
            <th className="px-3 py-1 font-semibold">Başlık</th>
            <th className="px-3 py-1 font-semibold">Notlar</th>
          </tr>
        </thead>
        <tbody>
          {result.rows.map((row) => (
            <tr className="well" key={row.rowNumber}>
              <td className="rounded-l-xl px-3 py-3 font-semibold">
                {row.rowNumber}
              </td>
              <td className="px-3 py-3">
                <span className={statusPill(row.status)}>
                  {statusLabel(row.status)}
                </span>
              </td>
              {row.signers.map((signer) => (
                <td className="px-3 py-3" key={signer.roleName}>
                  <span className="block font-semibold text-(--fg)">
                    {signer.name || "—"}
                  </span>
                  <span className="block text-(--secondary)">
                    {signer.email || "—"}
                  </span>
                </td>
              ))}
              <td className="px-3 py-3">{row.title}</td>
              <td className="rounded-r-xl px-3 py-3">
                {row.envelopePath ? (
                  <Link
                    className="font-semibold text-(--accent-ink) underline-offset-4 hover:underline"
                    href={row.envelopePath}
                  >
                    Zarfı aç
                  </Link>
                ) : null}
                {row.reason ? (
                  <p className="text-(--secondary)">{row.reason}</p>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SendManyDialog({
  errorMessage,
  isSending,
  onCancel,
  onConfirm,
  readyCount,
  skippedCount,
  templateName,
}: {
  errorMessage: string | null;
  isSending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  readyCount: number;
  skippedCount: number;
  templateName: string;
}) {
  const [isPermittedUseConfirmed, setIsPermittedUseConfirmed] = useState(false);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSending) {
          onCancel();
        }
      }}
    >
      <DialogContent className="max-w-md sm:p-8" showCloseButton={false}>
        <div className="space-y-4">
          <DialogHeader className="space-y-3">
            <DialogTitle>Bu zarflar gönderilsin mi?</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-3 text-sm leading-6 text-(--secondary)">
                <p>
                  &quot;{templateName}&quot; şu şekilde gönderilecek {readyCount}{" "}
                  {readyCount === 1 ? "envelope" : "envelopes"}
                  {skippedCount > 0
                    ? `, and ${String(skippedCount)} ${skippedCount === 1 ? "row" : "rows"} will be skipped`
                    : ""}
                  . Her zarf ayrı ayrı gönderilir, bu nedenle bir başarısızlık diğerlerini etkilemez.
                </p>
              </div>
            </DialogDescription>
          </DialogHeader>

          <label className="well block px-4 py-4">
            <span className="flex items-start gap-3">
              <Checkbox
                autoFocus
                checked={isPermittedUseConfirmed}
                className="mt-1"
                disabled={isSending}
                onCheckedChange={(checked) =>
                  setIsPermittedUseConfirmed(checked === true)
                }
              />
              <span className="text-sm leading-6 text-(--secondary)">
                Göndererek, bu belgelerin sıradan iş anlaşmaları olduğunu ve vasiyet, mahkeme kararı, yasal olarak gereken tüketici açıklaması veya diğer{" "}
                <a
                  className="font-semibold text-(--accent-ink) underline decoration-[rgb(var(--accent-rgb)/0.35)] underline-offset-4"
                  href={PERMITTED_USE_PATH}
                  rel="noreferrer"
                  target="_blank"
                >
                  elektronik olarak imzalanamayan belge olmadığını onaylarsınız
                </a>
                .
              </span>
            </span>
          </label>

          {errorMessage ? (
            <div className="notice notice-danger" role="alert">
              <p>{errorMessage}</p>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <ShellButton
              disabled={isSending}
              onClick={onCancel}
              variant="secondary"
            >
              İptal
            </ShellButton>
            <ShellButton
              disabled={!isPermittedUseConfirmed}
              loading={isSending}
              onClick={onConfirm}
            >
              {isSending ? "Sending..." : "Şimdi Gönder"}
            </ShellButton>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
