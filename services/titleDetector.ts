// Descobre quais linhas do editor têm cara de título, para o botão "Marcar títulos".

export interface EditorLine {
  text: string;
  isList: boolean;
  isHeader: boolean;
}

const MAX_LENGTH = 70;
const MAX_WORDS = 8;
const GREETING = /^(senhor|prezad|car[oa]s?\b|grat[oa]\b|obrigad|[àa] disposi)/i;
const SIGN_OFF = /^(atenciosamente|cordialmente|respeitosamente|att\b)/i;

const isTitle = (lines: EditorLine[], index: number): boolean => {
  const line = lines[index];
  if (line.isList || line.isHeader) return false;

  const text = line.text.trim();
  if (text.length < 3 || text.length > MAX_LENGTH || text.split(/\s+/).length > MAX_WORDS) return false;
  if (!/[a-zà-ú]/i.test(text)) return false;
  // marcador digitado à mão, frase com pontuação no fim ou saudação
  if (/^[-–—•*]/.test(text) || /[.;,!?]$/.test(text)) return false;
  if (GREETING.test(text) || SIGN_OFF.test(text)) return false;

  if (text.endsWith(':')) return true;
  if (text === text.toUpperCase()) return true;
  if (text.includes(':')) return false; // "Prazo: 15 dias" é informação, não título

  // sem dois-pontos nem maiúsculas: só é título se vier uma lista ou um parágrafo depois
  const next = lines.slice(index + 1).find(l => l.text.trim());
  if (!next) return false;
  const nextText = next.text.trim();
  return next.isList || nextText.length > MAX_LENGTH || (/[.;:]$/.test(nextText) && nextText.length > text.length);
};

/** Índices das linhas que devem virar título. Nada depois da despedida é marcado. */
export const findTitleLines = (lines: EditorLine[]): number[] => {
  const signOff = lines.findIndex(l => SIGN_OFF.test(l.text.trim()));
  const end = signOff === -1 ? lines.length : signOff;
  const found: number[] = [];
  for (let i = 0; i < end; i++) {
    if (isTitle(lines, i)) found.push(i);
  }
  return found;
};
