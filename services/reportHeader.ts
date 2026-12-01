import { CompanyProfile } from '../types';
import { escapeHtml } from './formatUtils';

interface CompanyHeaderOptions {
  company: CompanyProfile;
  /** Conteúdo da coluna da direita (número do documento, datas...). */
  rightHtml: string;
  /** Estilo do contêiner (espaçamentos e linha inferior), que varia por documento. */
  containerStyle: string;
  /** Linha azul opcional abaixo do nome (ex.: tipo do documento). */
  subtitle?: string;
}

/** (62) 99993-2676: telefone de 10 ou 11 dígitos com hífen; outros formatos ficam como estão. */
const formatPhone = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11) return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  if (digits.length === 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return phone;
};

/**
 * Cabeçalho único dos documentos: logo com divisória, nome da empresa em uma linha,
 * CNPJ | Inscrição Municipal, endereço e FONE, cada um em sua linha. Orçamento, contrato e O.S. usam este.
 */
export const buildCompanyHeaderHtml = ({ company, rightHtml, containerStyle, subtitle }: CompanyHeaderOptions) => {
  const registration = [
    company.cnpj ? `CNPJ: ${escapeHtml(company.cnpj)}` : '',
    company.municipalRegistration ? `INSCRIÇÃO MUNICIPAL: ${escapeHtml(company.municipalRegistration)}` : ''
  ].filter(Boolean).join('&nbsp;&nbsp;|&nbsp;&nbsp;');

  const phoneLine = company.phone ? `FONE: ${escapeHtml(formatPhone(company.phone))}` : '';

  return `
    <div class="report-header" style="${containerStyle}">
        <table style="width:100%; border-collapse:collapse;">
            <tr>
                ${company.logo ? `
                <td style="width:1%; vertical-align:middle; padding:0 16px 0 0;">
                    <img src="${company.logo}" style="display:block; width:auto; height:auto; max-height:${company.logoSize || 80}px; max-width:200px; object-fit:contain;">
                </td>
                ` : ''}
                <td style="vertical-align:middle; padding:0 0 0 ${company.logo ? '16px' : '0'}; ${company.logo ? 'border-left:2px solid #e2e8f0;' : ''}">
                    <h1 style="font-size: 13px; font-weight: 900; color: #0f172a; line-height: 1.2; margin: 0; text-transform: uppercase; white-space: nowrap;">
                        ${escapeHtml(company.name)}
                    </h1>
                    ${subtitle ? `
                    <p style="margin: 3px 0 0 0; font-size: 10px; font-weight: 800; color: #2563eb; text-transform: uppercase; letter-spacing: 0.04em;">
                        ${subtitle}
                    </p>
                    ` : ''}
                    ${registration ? `
                    <p style="margin: 3px 0 0 0; font-size: 9px; color: #000; font-weight: 700; line-height: 1.25; text-transform: uppercase;">
                        ${registration}
                    </p>
                    ` : ''}
                    ${company.address ? `
                    <p style="margin: 1px 0 0 0; font-size: 8.5px; color: #000; font-weight: 600; line-height: 1.25; text-transform: uppercase;">
                        ${escapeHtml(company.address)}
                    </p>
                    ` : ''}
                    ${phoneLine ? `
                    <p style="margin: 0; font-size: 8.5px; color: #000; font-weight: 600; line-height: 1.25; text-transform: uppercase;">
                        ${phoneLine}
                    </p>
                    ` : ''}
                </td>
                <td style="width:1%; vertical-align:top; text-align:right; white-space:nowrap; padding:0 0 0 16px;">
                    ${rightHtml}
                </td>
            </tr>
        </table>
    </div>`;
};
