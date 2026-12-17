import { roundMoney } from './formatUtils';

export type PaymentKind = 'vista' | 'parcelado' | 'conclusao';

const currency = (val: number) =>
  `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const buildPaymentText = (kind: PaymentKind, total: number, entry = 0, installments = 1): string => {
  if (kind === 'vista') {
    return `Pagamento à vista na aprovação do orçamento. Total: ${currency(total)}.`;
  }
  if (kind === 'conclusao') {
    return `Pagamento integral de ${currency(total)} a ser realizado após entrega técnica e aprovação dos serviços.`;
  }

  entry = roundMoney(entry);
  const remainder = roundMoney(Math.max(0, total - entry));
  const parcValue = installments > 0 ? remainder / installments : 0;

  let text = `Entrada de ${currency(entry)} na aprovação.`;
  if (installments === 1) {
    text += `\nSaldo restante de ${currency(remainder)}, na conclusão dos serviços prestados.`;
  } else if (installments > 1) {
    text += `\nSaldo restante de ${currency(remainder)} dividido em ${installments}x de ${currency(parcValue)}.`;
  }
  return text;
};

const parseMoney = (raw: string) => Number(raw.replace(/\./g, '').replace(',', '.'));

const MONEY = '(\\d{1,3}(?:\\.\\d{3})*,\\d{2})';

// ---------- Entrada + medições ----------
// O plano é gravado no próprio texto da condição de pagamento (sem coluna nova no banco);
// o contrato reconhece esse texto e escreve a cláusula de medições por extenso.

export interface MeasurementPlan {
  entryPercent: number;
  /** Intervalo entre medições, em dias corridos */
  intervalDays: number;
  /** Prazo do contratante para aprovar a medição, em dias úteis */
  approvalDays: number;
  /** Prazo para pagar a medição aprovada, em dias úteis */
  paymentDays: number;
}

export const DEFAULT_MEASUREMENT_PLAN: MeasurementPlan = { entryPercent: 10, intervalDays: 15, approvalDays: 3, paymentDays: 5 };

const percentText = (value: number) => String(Math.round(value * 100) / 100).replace('.', ',');

export const buildMeasurementText = (total: number, plan: MeasurementPlan): string => {
  const entry = roundMoney((total * plan.entryPercent) / 100);
  const balance = roundMoney(Math.max(0, total - entry));
  return `Entrada de ${currency(entry)} (${percentText(plan.entryPercent)}%) na assinatura do contrato.\n` +
    `Saldo de ${currency(balance)} (${percentText(100 - plan.entryPercent)}%) por medições a cada ${plan.intervalDays} dias corridos, ` +
    `com aprovação em até ${plan.approvalDays} dias úteis e pagamento em até ${plan.paymentDays} dias úteis após a aprovação.`;
};

const RE_MEDICAO = new RegExp(
  `^Entrada de R\\$ ${MONEY} \\((\\d+(?:,\\d+)?)%\\) na assinatura do contrato\\.\\n` +
  `Saldo de R\\$ ${MONEY} \\(\\d+(?:,\\d+)?%\\) por medições a cada (\\d+) dias corridos, ` +
  `com aprovação em até (\\d+) dias úteis e pagamento em até (\\d+) dias úteis após a aprovação\\.$`
);

/** Plano de medições se o texto foi gerado por buildMeasurementText; senão null. */
export const parseMeasurementPlan = (text?: string): MeasurementPlan | null => {
  if (!text) return null;
  const m = RE_MEDICAO.exec(text.replace(/\r\n/g, '\n').trim());
  if (!m) return null;
  return {
    entryPercent: Number(m[2].replace(',', '.')),
    intervalDays: Number(m[4]),
    approvalDays: Number(m[5]),
    paymentDays: Number(m[6])
  };
};

const RE_VISTA = new RegExp(`^Pagamento à vista na aprovação do orçamento\\. Total: R\\$ ${MONEY}\\.$`);
const RE_CONCLUSAO = new RegExp(`^Pagamento integral de R\\$ ${MONEY} a ser realizado após entrega técnica e aprovação dos serviços\\.$`);
const RE_PARCELADO = new RegExp(
  `^Entrada de R\\$ ${MONEY} na aprovação\\.\\nSaldo restante de R\\$ ${MONEY}` +
  `(?:, na conclusão dos serviços prestados|` +
  ` dividido em (\\d+)x de R\\$ ${MONEY})\\.$`
);

/**
 * Se o texto foi gerado pelo gerador de condição de pagamento (e não editado à mão),
 * recalcula-o para o novo total, mantendo o tipo, as parcelas e a proporção da entrada.
 * Texto digitado manualmente não é reconhecido e volta como está (null = nada a fazer).
 */
export const refreshPaymentText = (text: string, newTotal: number, entryPercent?: number): string | null => {
  if (!text || !(newTotal > 0)) return null;
  const normalized = text.replace(/\r\n/g, '\n').trim();
  const total = roundMoney(newTotal);

  let next: string | null = null;

  const vista = RE_VISTA.exec(normalized);
  const conclusao = RE_CONCLUSAO.exec(normalized);
  const parcelado = RE_PARCELADO.exec(normalized);
  const medicao = parseMeasurementPlan(normalized);

  if (medicao) {
    next = buildMeasurementText(total, medicao);
  } else if (vista) {
    next = buildPaymentText('vista', total);
  } else if (conclusao) {
    next = buildPaymentText('conclusao', total);
  } else if (parcelado) {
    const oldEntry = parseMoney(parcelado[1]);
    const oldTotal = oldEntry + parseMoney(parcelado[2]);
    const installments = parcelado[3] ? Number(parcelado[3]) : 1;

    // O percentual salvo vale se bater com a entrada escrita; senão deduz-se do próprio texto.
    let percent = oldTotal > 0 ? (oldEntry / oldTotal) * 100 : 0;
    if (entryPercent !== undefined && Math.abs(roundMoney((oldTotal * entryPercent) / 100) - oldEntry) <= 0.01) {
      percent = entryPercent;
    }

    next = buildPaymentText('parcelado', total, roundMoney((total * percent) / 100), installments);
  }

  return next !== null && next !== normalized ? next : null;
};
