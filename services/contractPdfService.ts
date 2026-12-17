// No longer using html2pdf here
import { ServiceOrder, CompanyProfile } from '../types';
import { escapeHtml, toNumber, formatMoney, valorPorExtenso, inteiroPorExtenso, roundMoney } from './formatUtils';
import { parseMeasurementPlan } from './paymentTerms';
import { buildCompanyHeaderHtml } from './reportHeader';
import { buildBudgetHeaderHtml, buildBudgetFooterHtml, getBudgetBodyHtml, formatDate } from './budgetPdfService';

// Styles are now handled by the unified ReportPreview component.

// Cabeçalho e caixas de CONTRATANTE/CONTRATADA compartilhados entre os
// modelos de contrato, para os dois manterem exatamente o mesmo layout.
const buildContractHeaderHtml = (
  order: ServiceOrder,
  customer: any,
  company: CompanyProfile,
  subtitle: string,
  contractLabel: string
) => `
  ${buildCompanyHeaderHtml({
    company,
    subtitle,
    containerStyle: 'padding-bottom:18px; border-bottom:2px solid #e2e8f0; margin-bottom:18px;',
    rightHtml: `
                  <h2 style="font-size: 15px; font-weight: 900; color: #2563eb; margin: 0; letter-spacing: -0.5px; line-height: 1.1;">
                      ${contractLabel}
                  </h2>
                  <p style="font-size: 10px; font-weight: 800; color: #334155; text-transform: uppercase; margin: 6px 0 0 0;">
                      EMISSÃO: ${new Date().toLocaleDateString("pt-BR")}
                  </p>`
  })}

  <!-- Info Boxes -->
  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; margin-bottom: 15px;">
    <div style="background:#f8fafc; padding: 15px; border-radius: 12px; border: 1px solid #dbeafe;">
      <h4 style="font-size:10px; font-weight:900; color:#3b82f6; text-transform:uppercase; letter-spacing:1px; margin:0 0 2mm 0;">CONTRATADA</h4>
      <p style="font-size:14px; font-weight:900; color:#0f172a; text-transform:uppercase; margin:0;">${escapeHtml(company.name)}</p>
      <p style="font-size:11px; font-weight:600; color:#64748b; margin:1mm 0 0 0;">CNPJ: ${escapeHtml(company.cnpj || "")}${company.municipalRegistration ? ` | INSCRIÇÃO MUNICIPAL: ${escapeHtml(company.municipalRegistration)}` : ""}</p>
      <p style="font-size:11px; font-weight:600; color:#64748b; margin:0;">${escapeHtml(company.address || "")}</p>
    </div>
    <div style="background:#f8fafc; padding: 15px; border-radius: 12px; border: 1px solid #dbeafe;">
      <h4 style="font-size:10px; font-weight:900; color:#3b82f6; text-transform:uppercase; letter-spacing:1px; margin:0 0 2mm 0;">CONTRATANTE</h4>
      <p style="font-size:14px; font-weight:900; color:#0f172a; text-transform:uppercase; margin:0;">${escapeHtml(customer.name)}</p>
      <p style="font-size:11px; font-weight:600; color:#64748b; margin:1mm 0 0 0;">${(customer.document || "").replace(/\D/g, "").length <= 11 ? "CPF" : "CNPJ"}: ${escapeHtml(customer.document || "N/A")}</p>
      <p style="font-size:11px; font-weight:600; color:#64748b; margin:0;">${escapeHtml(customer.address || "")}, ${escapeHtml(customer.number || "")} - ${escapeHtml(customer.city || "")}</p>
    </div>
  </div>
`;

// ---------- Escopo dos serviços e proposta comercial (Anexo I) ----------

// Orçamento aprovado vira O.S. mantendo o número; originBudgetId cobre a O.S. criada à parte.
const proposalNumber = (order: ServiceOrder) => order.originBudgetId || order.id;

/** Letras normais, com a inicial maiúscula. Item digitado todo em maiúsculas também é convertido. */
const sentenceCase = (text: string) => {
  const base = text === text.toLocaleUpperCase('pt-BR') ? text.toLocaleLowerCase('pt-BR') : text;
  return base.charAt(0).toLocaleUpperCase('pt-BR') + base.slice(1);
};

/** Escopo dos serviços: os itens do orçamento, com marcadores. */
const buildServiceListHtml = (order: ServiceOrder) => {
  const rows = (order.items || [])
    .map(item => (item.description || '').trim())
    .filter(Boolean)
    .map(text => `<li style="margin:0 0 1mm 0; break-inside: avoid;">${escapeHtml(sentenceCase(text)).replace(/\n/g, '<br/>')}</li>`)
    .join('');

  return rows ? `<ul style="font-size:14px; color:#475569; line-height:1.6; margin:0 0 2mm 6mm;">${rows}</ul>` : '';
};

const clauseParagraph = (text: string) =>
  `<p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">${text}</p>`;

const CLAUSE_TITLE_STYLE = 'font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;';

/** Cláusula comum: o título fica junto do primeiro item; os demais seguem em sequência. */
const buildClauseHtml = (title: string, items: string[]) => `
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="${CLAUSE_TITLE_STYLE}">${title}</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">${items[0]}</p>
            </div>
            ${items.slice(1).map(text => clauseParagraph(text)).join('')}
        </div>`;

/** Condições preexistentes e interferências não identificadas (obra e manutenção mudam só o objeto examinado). */
const buildHiddenConditionsClause = (title: string, n: number, kind: 'work' | 'maintenance') => {
  const subject = kind === 'work'
    ? 'vícios construtivos preexistentes, patologias ocultas, deficiências estruturais ou irregularidades nas instalações existentes'
    : 'defeitos, desgastes, vícios de instalação ou irregularidades preexistentes nos equipamentos e nas instalações abrangidos por este contrato';
  const report = kind === 'work'
    ? 'relatório técnico, registro fotográfico e, quando necessário, orçamento complementar e revisão do prazo de execução'
    : 'relatório técnico, registro fotográfico e orçamento específico dos reparos necessários';

  return buildClauseHtml(title, [
    `${n}.1. A CONTRATADA não será responsável pelos custos de correção de ${subject} que não tenham sido identificados, ou que não fossem razoavelmente identificáveis, durante a vistoria técnica e a elaboração da proposta comercial.`,
    `${n}.2. Constatada condição dessa natureza durante a execução dos serviços, a CONTRATADA comunicará formalmente o CONTRATANTE, apresentando ${report}.`,
    `${n}.3. A execução dos serviços decorrentes dependerá de autorização formal do CONTRATANTE, ressalvadas as medidas emergenciais necessárias à segurança das pessoas e do patrimônio.`,
    `${n}.4. Esta cláusula não exclui a responsabilidade da CONTRATADA por falhas próprias de execução, negligência técnica ou descumprimento de suas obrigações legais.`
  ]);
};

/** Suspensão dos serviços por inadimplência; `lateFeeReference` indica onde estão os encargos de mora. */
const buildSuspensionClause = (title: string, n: number, lateFeeReference: string) => buildClauseHtml(title, [
  `${n}.1. O atraso superior a 10 (dez) dias corridos no pagamento de obrigação financeira vencida, líquida e incontroversa facultará à CONTRATADA, mediante notificação formal e concessão de prazo de 5 (cinco) dias úteis para regularização, suspender a execução dos serviços, preservadas as condições de segurança do local.`,
  `${n}.2. O prazo de execução será revisto proporcionalmente ao período de paralisação e ao tempo necessário à remobilização da equipe, podendo ser acrescidos os custos adicionais comprovadamente decorrentes da inadimplência do CONTRATANTE.`,
  `${n}.3. A suspensão não afasta a incidência dos encargos moratórios previstos ${lateFeeReference}.`
]);

/** Número com o extenso entre parênteses: "15 (quinze)". */
const withWords = (n: number) => `${n} (${inteiroPorExtenso(n)})`;

/** Percentual com o extenso quando inteiro: "10% (dez por cento)". */
const percentWithWords = (p: number) =>
  Number.isInteger(p) ? `${p}% (${inteiroPorExtenso(p)} por cento)` : `${String(p).replace('.', ',')}%`;

/**
 * Cláusula 4.2 (forma de pagamento). Quando a condição de pagamento do orçamento é "entrada + medições",
 * escreve as alíneas de entrada e saldo e as regras de medição (4.2.1 a 4.2.5); senão, usa o texto digitado.
 */
const buildPaymentFormHtml = (order: ServiceOrder, contractValue: number) => {
  const plan = parseMeasurementPlan(order.paymentTerms);
  if (!plan) {
    return `<p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">4.2. O pagamento será realizado da seguinte forma: <b>${escapeHtml(order.paymentTerms || 'Conforme combinado')}</b>.</p>`;
  }

  const entry = roundMoney((contractValue * plan.entryPercent) / 100);
  const balance = roundMoney(Math.max(0, contractValue - entry));
  const balancePercent = Math.round((100 - plan.entryPercent) * 100) / 100;
  const money = (value: number) => `R$ ${formatMoney(value)} (${valorPorExtenso(value)})`;

  return [
    `<div style="break-inside: avoid; page-break-inside: avoid;">${clauseParagraph('4.2. O pagamento será realizado da seguinte forma:')}${letteredList([
      `a) <b style="color:#0f172a;">Entrada de ${money(entry)}</b>, correspondente a ${percentWithWords(plan.entryPercent)} do valor global, a ser paga na assinatura deste contrato, como condição para o início dos serviços;`,
      `b) <b style="color:#0f172a;">Saldo de ${money(balance)}</b>, correspondente a ${percentWithWords(balancePercent)} do valor global, a ser pago por meio de medições dos serviços executados, acompanhadas das notas fiscais dos materiais adquiridos e aplicados na obra.`
    ])}</div>`,
    clauseParagraph(`4.2.1. As medições serão realizadas a cada ${withWords(plan.intervalDays)} dias corridos, contados do início efetivo dos serviços, ou em outra periodicidade acordada por escrito entre as partes.`),
    clauseParagraph('4.2.2. Em cada medição, a CONTRATADA apresentará ao CONTRATANTE boletim de medição com a descrição e o percentual dos serviços executados no período, acompanhado das notas fiscais dos materiais correspondentes.'),
    clauseParagraph(`4.2.3. O CONTRATANTE terá até ${withWords(plan.approvalDays)} dias úteis, contados do recebimento do boletim, para conferir e aprovar a medição ou apontar, por escrito, divergências justificadas. Na ausência de manifestação nesse prazo, a medição será considerada aprovada.`),
    clauseParagraph(`4.2.4. O pagamento de cada medição aprovada será efetuado em até ${withWords(plan.paymentDays)} dias úteis após a aprovação.`),
    clauseParagraph('4.2.5. A soma das medições não poderá ultrapassar o saldo previsto na alínea "b", e a última medição será feita na conclusão e entrega da obra.')
  ].join('');
};

/** Garantia dos serviços (obra: com a garantia legal de solidez e segurança; manutenção: peças seguem a garantia do fabricante). */
const buildWarrantyClause = (title: string, n: number, kind: 'work' | 'maintenance') => buildClauseHtml(title, kind === 'work' ? [
  `${n}.1. A CONTRATADA garante os serviços e acabamentos executados pelo prazo de 90 (noventa) dias, contados do recebimento definitivo da obra, contra defeitos de execução.`,
  `${n}.2. Sem prejuízo do prazo anterior, a CONTRATADA responde pela solidez e pela segurança da obra pelo prazo de 5 (cinco) anos, nos termos do art. 618 do Código Civil.`,
  `${n}.3. Não estão cobertos pela garantia: danos decorrentes de mau uso, falta de manutenção adequada, intervenção de terceiros, desgaste natural, caso fortuito ou força maior, e materiais ou equipamentos fornecidos pelo CONTRATANTE.`,
  `${n}.4. A garantia depende da regularidade dos pagamentos devidos pelo CONTRATANTE.`,
  `${n}.5. Constatado defeito, o CONTRATANTE o comunicará por escrito em prazo razoável e permitirá a vistoria e a correção pela CONTRATADA, sob pena de perda da garantia quanto ao defeito não comunicado ou corrigido por terceiros.`
] : [
  `${n}.1. A CONTRATADA garante os serviços executados pelo prazo de 90 (noventa) dias, contados da conclusão de cada serviço, contra defeitos de execução.`,
  `${n}.2. Peças, componentes e equipamentos fornecidos seguem a garantia dos respectivos fabricantes, cabendo à CONTRATADA prestar o auxílio necessário ao seu acionamento.`,
  `${n}.3. Não estão cobertos pela garantia: danos decorrentes de mau uso, falta de manutenção adequada, intervenção de terceiros, desgaste natural, caso fortuito ou força maior, e materiais ou equipamentos fornecidos pelo CONTRATANTE.`,
  `${n}.4. A garantia depende da regularidade dos pagamentos devidos pelo CONTRATANTE.`,
  `${n}.5. Constatado defeito, o CONTRATANTE o comunicará por escrito em prazo razoável e permitirá a vistoria e a correção pela CONTRATADA, sob pena de perda da garantia quanto ao defeito não comunicado ou corrigido por terceiros.`
]);

/** Seguro; `liabilityReference` indica a cláusula de responsabilidade por danos. */
const buildInsuranceClause = (title: string, n: number, liabilityReference: string) => buildClauseHtml(title, [
  `${n}.1. Havendo exigência de apólice de seguro de responsabilidade civil ou de riscos de engenharia pelo CONTRATANTE, pelo condomínio ou por norma aplicável, a CONTRATADA a contratará, e o custo do prêmio será incluído no preço ou cobrado à parte, conforme previsto na proposta comercial ou ajustado por escrito entre as partes.`,
  `${n}.2. Não havendo essa exigência, a CONTRATADA responde pelos danos comprovadamente causados por sua culpa, nos termos ${liabilityReference}.`
]);

/** Responsável técnico: sai preenchido quando cadastrado na tela Empresa; senão, linhas para preencher à mão. */
const technicalResponsibleHtml = (company: CompanyProfile) => {
  const name = (company.technicalResponsibleName || '').trim();
  const registry = (company.technicalResponsibleRegistry || '').trim();
  // Cada dado em sua linha: preenchido em negrito, ou uma linha em branco até o fim da margem.
  const row = (label: string, value: string) => `<span style="display:flex; align-items:flex-end; gap:2mm; margin-top:2.5mm; text-align:left;"><span style="white-space:nowrap;">${label}</span>${value
    ? `<b style="color:#0f172a;">${escapeHtml(value)}</b>`
    : '<span style="flex:1; height:5mm; border-bottom:1px solid #64748b;"></span>'}</span>`;
  return `<span style="display:block; margin-top:1.5mm;">${row('Nome:', name)}${row('Registro profissional (CREA/CAU/CFT) nº:', registry)}</span>`;
};

/** ART/RRT/TRT; sem responsável cadastrado, os dados são preenchidos à mão no contrato impresso. */
const buildTechnicalResponsibilityClause = (title: string, n: number, company: CompanyProfile) => buildClauseHtml(title, [
  `${n}.1. Sempre que a legislação exigir, a CONTRATADA providenciará a Anotação de Responsabilidade Técnica (ART), o Registro de Responsabilidade Técnica (RRT) ou o Termo de Responsabilidade Técnica (TRT), conforme o conselho profissional competente, em nome de profissional habilitado, identificado a seguir:${technicalResponsibleHtml(company)}`,
  `${n}.2. O custo da ART, RRT ou TRT está incluído no preço contratado, salvo alteração de escopo que exija nova anotação.`,
  `${n}.3. O CONTRATANTE fornecerá as informações e os documentos necessários à emissão da ART, RRT ou TRT.`
]);

/** Assinaturas das partes, com os dados dos representantes e duas testemunhas (preenchidos à mão). */
const buildSignaturesHtml = (customer: any, company: CompanyProfile) => {
  const LINE = '#94a3b8';
  // Rótulo à esquerda numa coluna fixa, para todas as linhas começarem no mesmo ponto.
  const field = (label: string) =>
    `<div style="display:grid; grid-template-columns:34mm 1fr; column-gap:3mm; align-items:end; margin-top:6mm; font-size:11px; color:#64748b;"><span>${label}</span><span style="display:block; height:5mm; border-bottom:1px solid ${LINE};"></span></div>`;
  // O espaço acima da linha é onde se assina.
  const signatureLine = (content: string) =>
    `<div style="padding-top:18mm;"><div style="border-top:1px solid ${LINE}; padding-top:3mm; text-align:center;">${content}</div>`;
  const roleLabel = (text: string) =>
    `<p style="font-size:9px; font-weight:700; color:#94a3b8; text-transform:uppercase; letter-spacing:1px; margin:0 0 1.5mm 0;">${text}</p>`;
  const party = (role: string, name: string) => `
                ${signatureLine(`${roleLabel(role)}<p style="font-size:14px; font-weight:700; line-height:1.25; text-transform:uppercase; color:#0f172a; margin:0; min-height:11mm;">${escapeHtml(name)}</p>`)}
                    ${field('Representante legal:')}${field('CPF:')}${field('Cargo:')}
                </div>`;
  const witness = (number: number) => `
                ${signatureLine(roleLabel(`TESTEMUNHA ${number}`))}
                    ${field('Nome:')}${field('CPF:')}
                </div>`;

  return `
        <div style="margin: 14mm 0 12mm 0; page-break-inside: avoid; break-inside: avoid;">
            <div style="display: grid; grid-template-columns: 1fr 1fr; column-gap: 16mm; padding: 0 10mm;">
                ${party('CONTRATADA', company.name)}
                ${party('CONTRATANTE', customer.name)}
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; column-gap: 16mm; padding: 0 10mm; margin-top: 6mm;">
                ${witness(1)}
                ${witness(2)}
            </div>
        </div>`;
};

/**
 * Cláusula 2ª dos dois contratos. `followingItems` são os itens que continuam a
 * numeração (2.3, 2.4...) depois da proposta e do escopo.
 */
const buildScopeClauseHtml = (order: ServiceOrder, title: string, followingItems: string[] = [], tail = '') => {
  const services = buildServiceListHtml(order);
  const firstNumber = services ? 3 : 2;

  return `
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">${title}</h4>
              ${clauseParagraph(`2.1. A Proposta Comercial nº ${escapeHtml(proposalNumber(order))}, de ${formatDate(order.createdAt)}, aprovada pelo CONTRATANTE e anexada a este contrato como Anexo I, integra este instrumento para todos os fins, independentemente de transcrição.`)}
            </div>
            ${services ? `
              <div style="break-inside: avoid; page-break-inside: avoid;">
                ${clauseParagraph('2.2. Escopo dos Serviços')}
              </div>
              ${services}
            ` : ''}
            ${followingItems.map((text, index) => clauseParagraph(`2.${firstNumber + index}. ${text}`)).join('')}
            ${tail}
        </div>`;
};

/** A própria proposta, em página nova depois das assinaturas. */
const buildProposalAnnexHtml = (order: ServiceOrder, customer: any, company: CompanyProfile) => {
  const proposal = { ...order, id: proposalNumber(order) };
  const customerDoc = customer.document && customer.document !== 'N/A' ? customer.document : undefined;

  return `
        <div style="break-before: page; page-break-before: always;">
          <p style="font-size:14px; font-weight:900; color:#0f172a; text-align:center; text-transform:uppercase; letter-spacing:1px; margin:0 0 6mm 0;">ANEXO I – PROPOSTA COMERCIAL Nº ${escapeHtml(proposal.id)}</p>
          ${buildBudgetHeaderHtml(proposal, company)}
          ${getBudgetBodyHtml(proposal, company, customerDoc)}
          ${buildBudgetFooterHtml(company)}
        </div>`;
};

export const getContractHtml = (order: ServiceOrder, customer: any, company: CompanyProfile) => {
  const contractValue = order.contractPrice && order.contractPrice > 0
    ? order.contractPrice
    : order.totalAmount;

  return `
    <div class="pdf-page-content">
      <div style="width:100%; background:#ffffff; font-family:Inter, Arial, sans-serif; color:#1e293b; padding:0;">
        ${buildContractHeaderHtml(order, customer, company, 'CONTRATO DE PRESTAÇÃO DE SERVIÇOS', order.id.replace('OS-', 'CONTRATO-'))}

        <!-- Introduction -->
        <div style="margin-bottom: 4mm;">
          <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0;">
            As partes acima identificadas resolvem firmar o presente Contrato de Prestação de Serviços por Empreitada Global, nos termos da legislação civil e previdenciária vigente, mediante as cláusulas e condições seguintes:
          </p>
        </div>

        <!-- CLÁUSULA 1 -->
        <div style="margin-bottom: 3.5mm;">
          <div style="break-inside: avoid; page-break-inside: avoid;">
            <h4 style="font-size:16px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:0.5px; margin:0 0 10px 0; padding-top: 3mm;">CLÁUSULA 1ª – DO OBJETO</h4>
            <p style="font-size:13px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 10px 0;">
              1.1. O presente contrato tem por objeto a execução de reforma na unidade situada no endereço do CONTRATANTE, compreendendo os serviços descritos em memorial descritivo e/ou proposta comercial anexa, que passa a integrar este instrumento para todos os fins legais.
            </p>
          </div>

          <div style="background:#f8fafc; padding: 15px; border-radius: 8px; border-left: 5px solid #2563eb; margin: 15px 0; break-inside: avoid; page-break-inside: avoid;">
            <p style="font-size:14px; font-weight:800; color:#1e3a8a; text-transform:uppercase; letter-spacing:0.5px; margin:0;">${escapeHtml((order.description || "").toUpperCase())}</p>
            ${order.osType === 'EQUIPMENT' && order.items && order.items.length > 0 ? `<p style="font-size:12px; color:#1e3a8a; margin-top:4px;">${order.items.map((i: any) => `${toNumber(i.quantity)}x ${escapeHtml(i.description)}`).join(', ')}</p>` : ''}
          </div>

          <p style="font-size:13px; color:#475569; line-height:1.6; text-align:justify; margin:10px 0 0 0;">1.2. A contratação se dá sob regime de empreitada global, com fornecimento de materiais e mão de obra, assumindo a CONTRATADA integral responsabilidade técnica, administrativa e operacional pela execução da obra.</p>
          <p style="font-size:13px; color:#475569; line-height:1.6; text-align:justify; margin:10px 0 0 0;">1.3. Não se caracteriza, em hipótese alguma, cessão ou locação de mão de obra.</p>
        </div>

        <!-- CLÁUSULA 2 -->
        ${buildScopeClauseHtml(order, 'CLÁUSULA 2ª – DO ESCOPO DOS SERVIÇOS E DA PROPOSTA COMERCIAL')}

        <!-- CLÁUSULA 3 -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA 3ª – DA FORMA DE EXECUÇÃO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">3.1. A CONTRATADA executará os serviços com autonomia técnica e gerencial, utilizando meios próprios, inclusive pessoal, ferramentas, equipamentos e métodos de trabalho.</p>
            </div>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">3.2. Não haverá subordinação, exclusividade, controle de jornada ou disponibilização de trabalhadores ao CONTRATANTE.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">3.3. A CONTRATADA assume integral responsabilidade pela obra e pelos profissionais por ela contratados.</p>
        </div>

        <!-- CLÁUSULA 4 -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA 4ª – DO PREÇO E FORMA DE PAGAMENTO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">4.1. Pelos serviços objeto deste contrato, o CONTRATANTE pagará à CONTRATADA o valor global de <b style="color:#0f172a;">R$ ${formatMoney(contractValue)} (${valorPorExtenso(contractValue)})</b>.</p>
            </div>
            ${buildPaymentFormHtml(order, contractValue)}
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">4.3. Os pagamentos deverão ser feitos via Pix chave <b>CNPJ (${escapeHtml(company.cnpj || '57.886.036/0001-31')})</b>.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">4.4. O valor contratado corresponde a preço fechado por obra certa, não estando vinculado a horas trabalhadas ou número de funcionários.</p>
        </div>

        <!-- CLÁUSULA 5 -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA 5ª – DAS OBRIGAÇÕES DA CONTRATADA</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; margin: 3mm 0 2mm 0;">5.1. Executar os serviços conforme escopo contratado e normas técnicas aplicáveis.</p>
              <p style="font-size:14px; color:#475569; line-height:1.6; margin: 2mm 0 2mm 0;">5.2. Responsabilizar-se por seus empregados quanto a encargos trabalhistas, previdenciários e fiscais.</p>
              <p style="font-size:14px; color:#475569; line-height:1.6; margin: 2mm 0 2mm 0;">5.3. Manter regularidade fiscal durante a execução do contrato.</p>
              <p style="font-size:14px; color:#475569; line-height:1.6; margin: 2mm 0 0 0;">5.4. Responder por danos causados ao imóvel decorrentes de culpa comprovada.</p>
            </div>
        </div>

        <!-- CLÁUSULA 6 -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA 6ª – DAS OBRIGAÇÕES DO CONTRATANTE</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; margin: 3mm 0 2mm 0;">6.1. Garantir acesso ao local da obra.</p>
              <p style="font-size:14px; color:#475569; line-height:1.6; margin: 2mm 0 2mm 0;">6.2. Efetuar os pagamentos conforme pactuado.</p>
              <p style="font-size:14px; color:#475569; line-height:1.6; margin: 2mm 0 0 0;">6.3. Providenciar autorizações condominiais, quando exigidas.</p>
            </div>
        </div>

        <!-- CLÁUSULA 7 -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA 7ª – DAS RESPONSABILIDADES PREVIDENCIÁRIAS E FISCAIS</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">7.1. O presente contrato caracteriza empreitada total, nos termos da legislação previdenciária vigente, especialmente Lei nº 8.212/91 e IN RFB 2110/2022.</p>
            </div>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">7.2. Serão observadas as retenções tributárias e previdenciárias legalmente exigíveis, de acordo com a natureza dos serviços contratados e o enquadramento das partes.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">7.3. A CONTRATADA é responsável pelo recolhimento de tributos incidentes sobre suas atividades.</p>
        </div>

        <!-- CLÁUSULA 8 -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA 8ª – DO PRAZO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">8.1. O prazo estimado para execução da obra é de <b>${escapeHtml(order.deliveryTime || '15 dias úteis')}</b>, contados do início efetivo dos serviços.</p>
            </div>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">8.2. O prazo poderá ser prorrogado em caso de: serviços adicionais, atraso de pagamento, impedimento de acesso, ou caso fortuito/força maior.</p>
        </div>

        <!-- CLÁUSULA 9 -->
        ${buildTechnicalResponsibilityClause('CLÁUSULA 9ª – DA RESPONSABILIDADE TÉCNICA', 9, company)}

        <!-- CLÁUSULA 10 -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA 10ª – DOS SERVIÇOS ADICIONAIS</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">10.1. Qualquer serviço não previsto no escopo original será considerado extra e dependerá de orçamento complementar e aprovação formal do CONTRATANTE.</p>
            </div>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">10.2. A execução de serviços adicionais implicará ajuste de prazo e valor mediante termo aditivo.</p>
        </div>

        <!-- CLÁUSULA 11 -->
        ${buildHiddenConditionsClause('CLÁUSULA 11ª – DAS CONDIÇÕES PREEXISTENTES E INTERFERÊNCIAS NÃO IDENTIFICADAS', 11, 'work')}

        <!-- CLÁUSULA 12 -->
        ${buildClauseHtml('CLÁUSULA 12ª – DA APROVAÇÃO DE MATERIAIS E ACABAMENTOS', [
          '12.1. Os materiais, revestimentos, cores e acabamentos serão aprovados pelo CONTRATANTE antes da aquisição ou da aplicação, por meio de amostra, catálogo, fotografia ou documento equivalente do qual constem a referência, o código ou a especificação escolhida.',
          '12.2. A aprovação será registrada por escrito, inclusive por meio eletrônico, e vinculará as partes quanto ao material ou ao acabamento aprovado.',
          '12.3. A substituição posterior de material ou acabamento já aprovado, que não decorra de defeito ou de desconformidade com o que foi aprovado, será tratada como serviço adicional, mediante orçamento complementar e eventual ajuste de prazo, nos termos da Cláusula 10ª.'
        ])}

        <!-- CLÁUSULA 13 -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA 13ª – DA MULTA E INADIMPLEMENTO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">13.1. O atraso no pagamento implicará multa de 2% sobre o valor devido, juros de 1% ao mês e correção monetária pelo índice oficial vigente.</p>
            </div>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">13.2. Em caso de rescisão imotivada por parte do CONTRATANTE, será devida multa equivalente a 10% do valor restante do contrato.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">13.3. O atraso na conclusão dos serviços por culpa exclusiva da CONTRATADA, superior a 10 (dez) dias úteis além do prazo contratual, sujeitará a CONTRATADA a multa moratória de 0,2% (dois décimos por cento) ao dia sobre o valor do contrato, limitada a 5% (cinco por cento) desse valor.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">13.4. Não incidirá a multa do item anterior quando o atraso decorrer de falta de acesso ao local, condições climáticas adversas, atraso de pagamento ou de aprovação pelo CONTRATANTE, serviços adicionais, alteração de materiais ou acabamentos, condições preexistentes (Cláusula 11ª), suspensão por inadimplência (Cláusula 14ª), caso fortuito ou força maior.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">13.5. A multa do item 13.3 é o único encargo devido pela CONTRATADA em razão do atraso, e poderá ser compensada com valores a ela devidos.</p>
        </div>

        <!-- CLÁUSULA 14 -->
        ${buildSuspensionClause('CLÁUSULA 14ª – DA SUSPENSÃO DOS SERVIÇOS POR INADIMPLÊNCIA', 14, 'na Cláusula 13ª')}

        <!-- CLÁUSULA 15 -->
        ${buildClauseHtml('CLÁUSULA 15ª – DO RECEBIMENTO DA OBRA', [
          '15.1. Concluídos os serviços, a CONTRATADA comunicará o fato ao CONTRATANTE, que realizará, em conjunto com ela, vistoria para o recebimento provisório da obra, com o registro das eventuais pendências em relação escrita.',
          '15.2. A vistoria será realizada em até 10 (dez) dias úteis da comunicação de conclusão. Não realizada a vistoria nesse prazo por razão não imputável à CONTRATADA, a obra será considerada recebida provisoriamente.',
          '15.3. As pendências apontadas serão corrigidas pela CONTRATADA em prazo compatível com a sua natureza, ajustado entre as partes na própria relação de pendências.',
          '15.4. Corrigidas as pendências, será firmado o termo de recebimento definitivo da obra.',
          '15.5. O recebimento da obra não afasta a responsabilidade da CONTRATADA por vícios ocultos, nos termos da legislação aplicável.',
          '15.6. Caso a proposta comercial ou as condições de pagamento prevejam retenção de garantia, esta será de 5% (cinco por cento) do valor do contrato e será liberada em até 10 (dez) dias úteis após o recebimento definitivo da obra, podendo ser substituída, a critério da CONTRATADA, por garantia de 90 (noventa) dias sem retenção, nos termos da Cláusula 16ª.'
        ])}

        <!-- CLÁUSULA 16 -->
        ${buildWarrantyClause('CLÁUSULA 16ª – DA GARANTIA', 16, 'work')}

        <!-- CLÁUSULA 17 -->
        ${buildInsuranceClause('CLÁUSULA 17ª – DO SEGURO', 17, 'da Cláusula 5ª, item 5.4')}

        <!-- CLÁUSULA 18 -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA 18ª – DA RESCISÃO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0;">18.1. O contrato poderá ser rescindido por descumprimento contratual mediante notificação escrita.</p>
            </div>
        </div>

        <!-- CLÁUSULA 19 -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA 19ª – DO FORO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0;">19.1. Fica eleito o foro da Comarca de <b>${escapeHtml(customer.city || 'Brasília')} - ${escapeHtml(customer.state || 'DF')}</b> para dirimir quaisquer controvérsias oriundas deste contrato.</p>
            </div>
        </div>

        <div style="break-inside: avoid; page-break-inside: avoid;">
        <div style="margin-top: 10mm; font-size: 14px; color: #475569; line-height: 1.6;">
            <p>E por estarem justas e contratadas, assinam as partes o presente instrumento em duas vias de igual teor.</p>
            <p style="margin-top: 5mm;">${escapeHtml(customer.city || 'Brasília')}/${escapeHtml(customer.state || 'DF')}, ${new Date().getDate()} de ${new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date())} de ${new Date().getFullYear()}.</p>
        </div>
        ${buildSignaturesHtml(customer, company)}
        </div>

        ${buildProposalAnnexHtml(order, customer, company)}
      </div>
    </div>
  `;
};

// Helper para renderizar uma lista de sub-itens com letras (a, b, c...),
// usada nas cláusulas de obrigações e penalidades do contrato de manutenção.
const letteredList = (items: string[]) => `
  <div style="margin: 2mm 0 2mm 6mm;">
    ${items.map(text => `<p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:1mm 0;">${text}</p>`).join('')}
  </div>
`;

export const getMaintenanceContractHtml = (order: ServiceOrder, customer: any, company: CompanyProfile) => {
  const contractValue = order.contractPrice && order.contractPrice > 0
    ? order.contractPrice
    : order.totalAmount;

  const contractLabel = order.id.replace('OS-', 'CONTRATO-').replace('ORC-', 'CONTRATO-');
  const scopeDescription = (order.description || 'MANUTENÇÃO PREVENTIVA, PREDITIVA E CORRETIVA').toUpperCase();

  return `
    <div class="pdf-page-content">
      <div style="width:100%; background:#ffffff; font-family:Inter, Arial, sans-serif; color:#1e293b; padding:0;">
        ${buildContractHeaderHtml(order, customer, company, 'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE MANUTENÇÃO', contractLabel)}

        <!-- Introduction -->
        <div style="margin-bottom: 4mm;">
          <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0;">
            As partes acima identificadas têm entre si justo e contratado o presente Contrato de Prestação de Serviços de Manutenção, com fornecimento de mão de obra, sem fornecimento de materiais de consumo e aplicação, salvo quando expressamente acordado entre as partes, que será regido pelas cláusulas e condições seguintes:
          </p>
        </div>

        <!-- CLÁUSULA PRIMEIRA -->
        <div style="margin-bottom: 3.5mm;">
          <div style="break-inside: avoid; page-break-inside: avoid;">
            <h4 style="font-size:16px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:0.5px; margin:0 0 10px 0; padding-top: 3mm;">CLÁUSULA PRIMEIRA – DO OBJETO</h4>
            <p style="font-size:13px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 10px 0;">
              1.1. O presente contrato tem por objeto a prestação de serviços de manutenção preventiva, preditiva e corretiva descritos na proposta comercial aprovada pelo CONTRATANTE, que passa a integrar este instrumento para todos os fins, compreendendo o fornecimento da mão de obra necessária à execução dos serviços, sem fornecimento de materiais de consumo, peças ou componentes de aplicação, salvo quando expressamente acordado entre as partes.
            </p>
          </div>

          <div style="background:#f8fafc; padding: 15px; border-radius: 8px; border-left: 5px solid #2563eb; margin: 15px 0; break-inside: avoid; page-break-inside: avoid;">
            <p style="font-size:14px; font-weight:800; color:#1e3a8a; text-transform:uppercase; letter-spacing:0.5px; margin:0;">${escapeHtml(scopeDescription)}</p>
            ${order.items && order.items.length > 0 ? `<p style="font-size:12px; color:#1e3a8a; margin-top:4px;">${order.items.map((i: any) => escapeHtml(i.description)).join(', ')}</p>` : ''}
          </div>
        </div>

        <!-- CLÁUSULA SEGUNDA -->
        ${buildScopeClauseHtml(order, 'CLÁUSULA SEGUNDA – DO ESCOPO DOS SERVIÇOS E DA PROPOSTA COMERCIAL', [
            'As disposições da Proposta Comercial aplicam-se desde que não contrariem as cláusulas deste instrumento.',
            'Os equipamentos que eventualmente forem desativados, substituídos ou retirados de operação durante a vigência deste contrato deixarão de integrar o escopo dos serviços. Eventuais intervenções necessárias à sua reativação somente serão executadas mediante apresentação e aprovação prévia de proposta comercial específica.',
            'Para a execução dos serviços previstos na Cláusula Primeira, o CONTRATANTE deverá permitir e facilitar o acesso da equipe técnica da CONTRATADA às instalações e aos equipamentos abrangidos pelo contrato, possibilitando a realização das inspeções, visitas técnicas e manutenções preventivas e corretivas necessárias.',
            'A CONTRATADA deverá disponibilizar profissionais devidamente capacitados e qualificados para a execução dos serviços, observando as normas técnicas, operacionais e de segurança aplicáveis às atividades contratadas.',
            'O CONTRATANTE poderá solicitar, mediante justificativa, a substituição de qualquer profissional da CONTRATADA cuja conduta, desempenho ou qualificação técnica se mostre incompatível com as atividades a serem executadas.',
            'A CONTRATADA poderá substituir seus profissionais sempre que necessário, desde que os substitutos possuam qualificação compatível com as funções desempenhadas e sejam devidamente identificados perante o CONTRATANTE.',
            'A CONTRATADA deverá observar, no momento da admissão e durante a permanência de seus profissionais nas dependências do CONTRATANTE, as condições de aptidão, identificação, apresentação pessoal e demais requisitos necessários ao exercício das respectivas funções.',
            'O CONTRATANTE poderá solicitar, mediante justificativa, o afastamento de profissional da CONTRATADA cuja permanência seja considerada inadequada em razão de conduta incompatível, descumprimento das normas internas ou outro motivo devidamente fundamentado.',
            'O retorno de profissional anteriormente afastado das dependências do CONTRATANTE para execução dos serviços dependerá de autorização prévia do CONTRATANTE.',
            'A substituição de profissionais em razão de férias, licenças, afastamentos ou outros impedimentos deverá ocorrer de modo a não prejudicar a continuidade dos serviços.',
            'Na execução dos serviços, a CONTRATADA deverá observar as normas técnicas vigentes, as normas de segurança aplicáveis e as determinações administrativas do CONTRATANTE, desde que compatíveis com o objeto deste contrato.',
            'O CONTRATANTE poderá solicitar a execução de serviços extraordinários não compreendidos no objeto deste contrato, mediante orçamento específico e autorização prévia e formal.',
            'A CONTRATADA manterá profissional encarregado ou responsável pela coordenação dos serviços, competindo-lhe:',
        ], letteredList([
              'a) coordenar os serviços;',
              'b) acompanhar e fiscalizar o seu adequado andamento;',
              'c) orientar os profissionais quanto à disciplina, assiduidade, pontualidade e apresentação pessoal;',
              'd) manter contato com o representante do CONTRATANTE;',
              'e) acompanhar e conferir os serviços executados;',
              'f) controlar os registros administrativos de sua equipe; e',
              'g) adotar as providências necessárias para solucionar falhas ou irregularidades constatadas.'
            ]))}

        <!-- CLÁUSULA TERCEIRA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA TERCEIRA – DAS OBRIGAÇÕES DO CONTRATANTE</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">3.1. Constituem obrigações do CONTRATANTE:</p>
            </div>
            ${letteredList([
              '3.1.1. Promover, por meio de seu representante, o acompanhamento e a fiscalização dos serviços, sob os aspectos quantitativos e qualitativos, anotando em registro próprio as falhas detectadas e comunicando à CONTRATADA as ocorrências que exijam correção.',
              '3.1.2. Manter o relacionamento contratual com a CONTRATADA exclusivamente por intermédio da pessoa ou representante por ele credenciado.',
              '3.1.3. Efetuar pontualmente os pagamentos devidos à CONTRATADA, após o cumprimento das formalidades legais e contratuais.',
              '3.1.4. Proporcionar os meios e as condições necessárias de segurança e higiene aos empregados da CONTRATADA, nas dependências que estejam sob responsabilidade do CONTRATANTE, para a adequada execução dos serviços.',
              '3.1.5. Fiscalizar o cumprimento das obrigações assumidas pela CONTRATADA, inclusive quanto à continuidade da prestação dos serviços necessários aos custos e à programação contratados.',
              '3.1.6. Permitir o livre acesso dos profissionais da CONTRATADA, devidamente identificados, às áreas necessárias à execução dos serviços.',
              '3.1.7. Prestar as informações e os esclarecimentos solicitados pela CONTRATADA e necessários à correta execução dos serviços.',
              '3.1.8. Fornecer à CONTRATADA, quando existentes e disponíveis, projetos, memoriais descritivos, manuais e demais documentos referentes às instalações e aos equipamentos objeto deste contrato.',
              '3.1.9. Fornecer os materiais de aplicação e consumo necessários à realização dos serviços, conforme a demanda apresentada pela CONTRATADA, dentro dos prazos definidos em conjunto.',
              '3.1.10. Cumprir e fazer cumprir as demais disposições previstas neste contrato.'
            ])}
        </div>

        <!-- CLÁUSULA QUARTA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA QUARTA – DAS OBRIGAÇÕES DA CONTRATADA</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">4.1. Constituem obrigações da CONTRATADA:</p>
            </div>
            ${letteredList([
              '4.1.1. Responsabilizar-se integralmente pela execução dos serviços contratados, nos termos da legislação vigente, bem como por todas as despesas inerentes à sua execução, inclusive encargos sociais, trabalhistas, previdenciários, fiscais e comerciais relativos aos seus empregados.',
              '4.1.2. Selecionar e preparar adequadamente os profissionais que prestarão os serviços, encaminhando ao CONTRATANTE somente pessoas devidamente capacitadas, identificadas e aptas ao exercício das respectivas funções.',
              '4.1.3. Manter disciplina durante a execução dos serviços e retirar, no prazo máximo de 24 (vinte e quatro) horas após notificação do CONTRATANTE, qualquer profissional cuja conduta seja considerada incompatível com as normas estabelecidas.',
              '4.1.4. Manter seus profissionais devidamente identificados, inclusive por meio de crachá quando exigido, e fornecer uniformes e equipamentos de proteção individual – EPIs necessários à execução segura dos serviços.',
              '4.1.5. Indicar representante ou encarregado para manter contato com o CONTRATANTE, fornecendo nome e telefone para comunicação durante a execução dos serviços. O representante deverá informar ocorrências relevantes e prestar os esclarecimentos solicitados.',
              '4.1.6. Responsabilizar-se pelo cumprimento, por parte de seus empregados e prepostos, das normas disciplinares estabelecidas pelo CONTRATANTE, desde que previamente comunicadas e compatíveis com a legislação.',
              '4.1.7. Registrar e controlar a assiduidade e a pontualidade de seus profissionais, de acordo com a programação dos serviços.',
              '4.1.8. Apresentar ao CONTRATANTE, quando legalmente exigível e relacionado aos profissionais alocados na execução deste contrato, documentação comprobatória do cumprimento das obrigações trabalhistas, previdenciárias e fundiárias pertinentes.',
              '4.1.9. Manter, durante a execução do contrato, todas as condições de habilitação, regularidade e qualificação necessárias à prestação dos serviços.',
              '4.1.10. Não caucionar, ceder ou utilizar este contrato como garantia de operação financeira sem autorização prévia e expressa do CONTRATANTE.',
              '4.1.11. Responsabilizar-se pelos danos comprovadamente causados ao patrimônio do CONTRATANTE ou de terceiros por ação ou omissão, dolo ou culpa, de seus empregados ou prepostos durante a execução dos serviços, obrigando-se ao correspondente ressarcimento quando comprovada sua responsabilidade.',
              '4.1.12. Responder pelos danos pessoais ou materiais decorrentes diretamente de seus atos ou dos atos de seus empregados ou prepostos durante a execução dos serviços, observados o nexo causal e a responsabilidade legal aplicável.',
              '4.1.13. Implantar, após a assinatura do contrato e dentro do prazo necessário à mobilização dos serviços, as normas, procedimentos e controles indispensáveis à correta execução das atividades.',
              '4.1.14. Não repassar aos seus empregados custos relativos a uniformes ou equipamentos de proteção individual necessários à execução dos serviços, quando tais itens forem de responsabilidade da CONTRATADA.',
              '4.1.15. Manter quantitativo de profissionais compatível com as necessidades dos serviços contratados, realizando substituições quando necessárias para assegurar sua continuidade.',
              '4.1.16. Informar imediatamente ao CONTRATANTE qualquer irregularidade constatada durante a execução dos serviços.',
              '4.1.17. Comunicar por escrito ao CONTRATANTE qualquer anormalidade de caráter urgente e prestar os esclarecimentos necessários.',
              '4.1.18. Providenciar a substituição de profissional cuja ausência possa comprometer a continuidade dos serviços, sempre que necessário.',
              '4.1.19. Corrigir, dentro de prazo razoável e compatível com a natureza da ocorrência, eventuais falhas decorrentes dos serviços executados pela própria CONTRATADA.',
              '4.1.20. Alocar seus profissionais nos postos, locais ou atividades necessários ao cumprimento do objeto contratado, de acordo com a programação dos serviços.',
              '4.1.21. Fornecer uniformes aos seus profissionais quando exigidos para a execução das atividades, observadas as normas trabalhistas aplicáveis.',
              '4.1.22. Solicitar ao CONTRATANTE, com antecedência razoável, os materiais de aplicação e consumo necessários à execução das manutenções programadas quando, conforme este contrato, o fornecimento desses materiais for de responsabilidade do CONTRATANTE.'
            ])}
        </div>

        <!-- CLÁUSULA QUINTA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA QUINTA – DAS OBRIGAÇÕES SOCIAIS, COMERCIAIS E FISCAIS</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">5.1. A CONTRATADA, relativamente às obrigações sociais, comerciais, fiscais, trabalhistas e previdenciárias relacionadas à execução deste contrato e sem prejuízo das demais obrigações estabelecidas na legislação, obriga-se a:</p>
            </div>
            ${letteredList([
              '5.1.1. Assumir integral responsabilidade pelos encargos previdenciários e pelas obrigações sociais previstas na legislação social e trabalhista em vigor, relativas aos seus empregados, prepostos ou profissionais vinculados à execução dos serviços.',
              '5.1.2. Assumir responsabilidade pelas providências e obrigações previstas na legislação específica relativas a acidentes de trabalho envolvendo seus empregados ou prepostos durante a execução dos serviços, inclusive quando ocorridos nas dependências do CONTRATANTE.',
              '5.1.3. Assumir todos os encargos de eventual demanda trabalhista, cível, administrativa ou penal relacionada aos seus empregados, prepostos ou à execução dos serviços, quando decorrente de ato ou fato imputável à CONTRATADA.',
              '5.1.4. Assumir integral responsabilidade pelos encargos fiscais e comerciais resultantes da execução deste contrato, naquilo que lhe competir legalmente.'
            ])}
        </div>

        <!-- CLÁUSULA SEXTA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA SEXTA – DA NÃO TRANSFERÊNCIA DE ENCARGOS</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0;">6.1. A eventual inadimplência da CONTRATADA quanto aos encargos trabalhistas, previdenciários, fiscais ou comerciais de sua responsabilidade não transfere automaticamente tais obrigações ao CONTRATANTE, observadas as responsabilidades que possam decorrer diretamente da legislação ou de decisão judicial.</p>
            </div>
        </div>

        <!-- CLÁUSULA SÉTIMA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA SÉTIMA – DO PREÇO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">7.1. O valor mensal devido pelo CONTRATANTE à CONTRATADA, para cobertura das despesas decorrentes da execução dos serviços objeto deste contrato, incluindo tributos e demais custos previstos, será de <b style="color:#0f172a;">R$ ${formatMoney(contractValue)} (${valorPorExtenso(contractValue)})</b> mensais.</p>
            </div>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">7.2. O valor estabelecido nesta cláusula corresponde exclusivamente ao escopo definido neste contrato e na proposta comercial que o integra.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">7.3. Serviços extraordinários, peças, materiais, componentes e equipamentos não incluídos no escopo serão objeto de orçamento específico e somente poderão ser cobrados após aprovação do CONTRATANTE.</p>
        </div>

        <!-- CLÁUSULA OITAVA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA OITAVA – DA ALTERAÇÃO DO VALOR DO CONTRATO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0;">8.1. O valor contratado poderá ser reajustado nas datas-base das categorias profissionais envolvidas na execução dos serviços ou após o período legalmente permitido para reajuste, mediante negociação e formalização entre as partes.</p>
            </div>
        </div>

        <!-- CLÁUSULA NONA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA NONA – DA REPACTUAÇÃO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">9.1. O preço previsto na Cláusula Sétima poderá ser repactuado mediante negociação entre as partes, desde que a CONTRATADA apresente solicitação devidamente fundamentada e acompanhada de documentação que demonstre a variação efetiva dos componentes de custo relacionados à execução do contrato.</p>
            </div>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">9.2. Para fins de repactuação relacionada à mão de obra, poderá ser considerada como referência a data de vigência do acordo, convenção ou dissídio coletivo aplicável à categoria profissional envolvida.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">9.3. Poderão ser considerados, para fins de repactuação, os componentes de custo que tenham sofrido variação efetivamente demonstrada e que possuam relação direta com a execução dos serviços.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">9.4. Não será admitida a inclusão, por ocasião da repactuação, de item de custo inexistente ou não previsto originalmente, salvo quando decorrer de obrigação legal, normativa ou convencional superveniente.</p>
        </div>

        <!-- CLÁUSULA DÉCIMA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA DÉCIMA – DA VIGÊNCIA</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">10.1. O presente contrato terá vigência de 12 (doze) meses, contados da data de sua assinatura, podendo ser renovado mediante acordo entre as partes e formalização por escrito.</p>
            </div>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">10.2. A renovação do contrato poderá ser condicionada à avaliação da qualidade dos serviços prestados, à manutenção das condições técnicas e comerciais e à inexistência de fatos que desaconselhem sua continuidade.</p>
        </div>

        <!-- CLÁUSULA DÉCIMA PRIMEIRA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA DÉCIMA PRIMEIRA – DO PAGAMENTO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">11.1. O pagamento dos serviços objeto deste contrato será efetuado até o 10º (décimo) dia corrido do mês subsequente ao da prestação dos serviços, mediante apresentação da respectiva Nota Fiscal, acompanhada da documentação contratualmente exigida.</p>
            </div>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">11.2. Para efeito de pagamento, a CONTRATADA deverá apresentar o documento de cobrança emitido a partir do primeiro dia útil de cada mês, referente aos serviços prestados no mês imediatamente anterior.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">11.3. O pagamento ficará condicionado à apresentação correta da documentação necessária e ao aceite dos serviços pelo representante responsável do CONTRATANTE.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">11.4. O CONTRATANTE poderá efetuar diretamente aos empregados da CONTRATADA, quando autorizado ou exigido pela legislação ou por determinação judicial, valores correspondentes a obrigações trabalhistas não adimplidas, procedendo aos respectivos abatimentos dos créditos da CONTRATADA, quando juridicamente cabível.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">11.5. Quando exigível e relacionado à mão de obra alocada neste contrato, a CONTRATADA deverá apresentar, juntamente com o documento de cobrança, documentação comprobatória das obrigações trabalhistas e previdenciárias pertinentes ao período faturado.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">11.6. O CONTRATANTE efetuará as retenções tributárias previstas na legislação vigente, quando aplicáveis.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">11.7. Caso os serviços contratados não tenham sido prestados integralmente durante determinado período de cobrança por fato imputável à CONTRATADA, o faturamento poderá ser realizado proporcionalmente aos serviços efetivamente prestados.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">11.8. Serviços executados e previamente autorizados que, por qualquer motivo, não tenham sido faturados na época própria poderão ser incluídos em faturamento posterior, desde que devidamente comprovados e observados os prazos legais aplicáveis.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">11.9. Caso o documento de cobrança seja apresentado em desacordo com este contrato ou com as exigências legais aplicáveis, o CONTRATANTE comunicará a CONTRATADA para que efetue a correção necessária.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">11.10. Após a apresentação do documento de cobrança devidamente corrigido, quando necessária a correção prevista no item anterior, o prazo para pagamento será contado novamente a partir do seu recebimento regular.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">11.11. O atraso no pagamento por motivo comprovadamente decorrente de circunstância prevista neste contrato não caracterizará mora do CONTRATANTE durante o período necessário à regularização da pendência.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">11.12. Por ocasião de cada pagamento, a CONTRATADA deverá apresentar, quando legalmente exigíveis, as certidões ou documentos de regularidade necessários à execução contratual.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">11.13. O CONTRATANTE poderá reter ou compensar valores devidos à CONTRATADA exclusivamente nas hipóteses legalmente permitidas ou expressamente previstas neste contrato, inclusive para ressarcimento de prejuízos comprovados e atribuíveis à CONTRATADA.</p>
        </div>

        <!-- CLÁUSULA DÉCIMA SEGUNDA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA DÉCIMA SEGUNDA – DAS PENALIDADES E RECURSOS ADMINISTRATIVOS</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">12.1. Em caso de inexecução total ou parcial, execução inadequada, atraso injustificado ou descumprimento de obrigação contratual, o CONTRATANTE poderá aplicar à CONTRATADA, observada a gravidade da ocorrência e assegurado o direito de manifestação, as seguintes penalidades:</p>
            </div>
            ${letteredList([
              'a) advertência;',
              'b) multa de até 2% (dois por cento) sobre o valor global do contrato, quando cabível e proporcional à gravidade da infração.'
            ])}
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">12.2. A aplicação de uma penalidade não impedirá a adoção de outras medidas previstas neste contrato ou na legislação, quando cabíveis e proporcionais à ocorrência.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">12.3. Eventual multa regularmente aplicada será formalmente comunicada à CONTRATADA e poderá ser cobrada ou compensada com créditos existentes, observada a legislação.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">12.4. A aplicação de multa não impede que o CONTRATANTE rescinda o contrato quando a gravidade da infração justificar a medida, sem prejuízo da apuração de perdas e danos efetivamente comprovados.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">12.5. As penalidades poderão ser aplicadas isolada ou cumulativamente, quando juridicamente cabível, assegurando-se à CONTRATADA o direito de apresentar manifestação ou defesa.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">12.6. As penalidades previstas nesta cláusula poderão ser afastadas quando o descumprimento decorrer de caso fortuito, força maior ou circunstância comprovadamente alheia à responsabilidade da CONTRATADA.</p>
        </div>

        <!-- CLÁUSULA DÉCIMA TERCEIRA -->
        ${buildHiddenConditionsClause('CLÁUSULA DÉCIMA TERCEIRA – DAS CONDIÇÕES PREEXISTENTES E INTERFERÊNCIAS NÃO IDENTIFICADAS', 13, 'maintenance')}

        <!-- CLÁUSULA DÉCIMA QUARTA -->
        ${buildSuspensionClause('CLÁUSULA DÉCIMA QUARTA – DA SUSPENSÃO DOS SERVIÇOS POR INADIMPLÊNCIA', 14, 'na legislação aplicável')}

        <!-- CLÁUSULA DÉCIMA QUINTA -->
        ${buildWarrantyClause('CLÁUSULA DÉCIMA QUINTA – DA GARANTIA', 15, 'maintenance')}

        <!-- CLÁUSULA DÉCIMA SEXTA -->
        ${buildInsuranceClause('CLÁUSULA DÉCIMA SEXTA – DO SEGURO', 16, 'da Cláusula Quarta, item 4.1.11')}

        <!-- CLÁUSULA DÉCIMA SÉTIMA -->
        ${buildTechnicalResponsibilityClause('CLÁUSULA DÉCIMA SÉTIMA – DA RESPONSABILIDADE TÉCNICA', 17, company)}

        <!-- CLÁUSULA DÉCIMA OITAVA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA DÉCIMA OITAVA – DA RESCISÃO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0 0 2mm 0;">18.1. Sem prejuízo das demais hipóteses previstas em lei, constituem motivos para rescisão do presente contrato:</p>
            </div>
            ${letteredList([
              'a) o descumprimento ou cumprimento irregular das cláusulas contratuais;',
              'b) atraso injustificado no início ou na continuidade dos serviços;',
              'c) cometimento reiterado de falhas na execução dos serviços;',
              'd) decretação de falência, dissolução ou situação de insolvência que comprometa a execução do contrato;',
              'e) alteração societária ou modificação da finalidade ou estrutura da CONTRATADA que prejudique ou impossibilite a execução do objeto contratual;',
              'f) razões de interesse das partes devidamente formalizadas.'
            ])}
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">18.2. A rescisão poderá ocorrer:</p>
            ${letteredList([
              'a) mediante ato unilateral e escrito do CONTRATANTE, quando houver descumprimento contratual grave imputável à CONTRATADA, observadas as garantias previstas neste instrumento e na legislação aplicável;',
              'b) por acordo entre as partes; ou',
              'c) por iniciativa de qualquer das partes, sem necessidade de apresentação de justa causa, mediante comunicação prévia por escrito com antecedência mínima de 30 (trinta) dias, sem prejuízo do pagamento dos serviços efetivamente prestados até a data do encerramento.'
            ])}
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 2mm 0;">18.3. Na hipótese de rescisão decorrente de culpa comprovada da CONTRATADA, esta responderá pelos prejuízos diretamente decorrentes de sua conduta, desde que devidamente demonstrados.</p>
            <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:2mm 0 0 0;">18.4. O CONTRATANTE poderá reter valores estritamente necessários à quitação de obrigações comprovadamente de responsabilidade da CONTRATADA, desde que exista fundamento contratual ou legal para a retenção.</p>
        </div>

        <!-- CLÁUSULA DÉCIMA NONA -->
        <div style="margin-bottom: 3.5mm;">
            <div style="break-inside: avoid; page-break-inside: avoid;">
              <h4 style="font-size:15px; font-weight:900; color:#0f172a; text-transform:uppercase; letter-spacing:1px; margin:0 0 3mm 0; padding-top: 2mm; border-bottom: 2px solid #e2e8f0; padding-bottom: 2mm;">CLÁUSULA DÉCIMA NONA – DO FORO</h4>
              <p style="font-size:14px; color:#475569; line-height:1.6; text-align:justify; margin:0;">19.1. Para dirimir quaisquer dúvidas ou controvérsias decorrentes deste contrato, fica eleito o foro de Brasília – Distrito Federal, ressalvadas as hipóteses de competência legal obrigatória.</p>
            </div>
        </div>

        <div style="break-inside: avoid; page-break-inside: avoid;">
        <div style="margin-top: 10mm; font-size: 14px; color: #475569; line-height: 1.6;">
            <p>E, por estarem justas e contratadas, as partes firmam o presente instrumento em 2 (duas) vias de igual teor e forma, para que produza todos os seus efeitos legais.</p>
            <p style="margin-top: 5mm;">Brasília – DF, ${new Date().getDate()} de ${new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date())} de ${new Date().getFullYear()}.</p>
        </div>
        ${buildSignaturesHtml(customer, company)}
        </div>

        ${buildProposalAnnexHtml(order, customer, company)}
      </div>
    </div>
  `;
};