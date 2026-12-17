/**
 * Salva o PDF direto numa pasta do computador, sem a janela de impressão.
 *
 * Funciona com o programa "Prime Salvar PDF" (pasta prime-salvar-pdf), que roda neste computador,
 * recebe a página pronta e a transforma em PDF com o Chrome. Se o programa não estiver rodando
 * (outro computador, celular), nada acontece e o botão de exportar PDF continua funcionando.
 */

const HELPER_URL = 'http://127.0.0.1:47831';

export interface SavePdfResult {
    ok: boolean;
    arquivo?: string;
    pasta?: string;
    erro?: string;
}

const withTimeout = (ms: number) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    return { signal: controller.signal, done: () => clearTimeout(timer) };
};

/** O programa de salvar PDF está rodando neste computador? */
export const isPdfFolderAvailable = async (): Promise<boolean> => {
    // O primeiro acesso pode pedir permissão do Chrome ("rede local"): dá tempo de responder.
    const t = withTimeout(15000);
    try {
        const res = await fetch(`${HELPER_URL}/ping`, { signal: t.signal });
        return res.ok && (await res.json()).ok === true;
    } catch {
        return false;
    } finally {
        t.done();
    }
};

const escapeAttr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Documento completo (estilos + a prévia já ajustada) para o Chrome do programa imprimir. */
export const buildPrintableDocument = (portal: HTMLElement, title: string): string => {
    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
        .map(node => (node instanceof HTMLLinkElement ? `<link rel="stylesheet" href="${escapeAttr(node.href)}">` : node.outerHTML))
        .join('\n');

    // A janela de prévia (fixa, escurecida ou invisível no salvamento automático) vira só o conteúdo da página.
    const clone = portal.cloneNode(true) as HTMLElement;
    clone.removeAttribute('class');
    clone.removeAttribute('aria-hidden');

    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeAttr(title)}</title><base href="${location.origin}/">${styles}</head><body>${clone.outerHTML}</body></html>`;
};

export const savePdfToFolder = async (name: string, html: string): Promise<SavePdfResult> => {
    const t = withTimeout(150000);
    try {
        const res = await fetch(`${HELPER_URL}/salvar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nome: name, html }),
            signal: t.signal
        });
        return await res.json();
    } catch (error) {
        return { ok: false, erro: (error as Error)?.message || 'sem resposta do programa' };
    } finally {
        t.done();
    }
};
