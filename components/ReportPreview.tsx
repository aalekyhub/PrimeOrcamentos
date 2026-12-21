import React from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, ZoomIn, ZoomOut, Maximize, FolderDown, Loader2 } from 'lucide-react';
import { runOptimizePageBreaks } from '../services/budgetPdfService';
import { isPdfFolderAvailable, buildPrintableDocument, savePdfToFolder } from '../services/pdfFolder';
import { useNotify } from './ToastProvider';

interface Props {
    onClose: () => void;
    title: string;
    htmlContent: string;
    filename?: string;
    /** Mostra o botão que salva o PDF direto na pasta (quando o programa Prime Salvar PDF está rodando). */
    saveToFolder?: boolean;
    /** Salva o PDF na pasta sozinho, sem mostrar a prévia, e fecha (chama onClose) ao terminar. */
    autoSave?: boolean;
    /** Usado no download em lote: recebe o resultado no lugar do aviso na tela. */
    onResult?: (ok: boolean, error?: string) => void;
}

const ReportPreview: React.FC<Props> = ({
    onClose,
    title,
    htmlContent,
    filename = 'RELATORIO',
    saveToFolder = false,
    autoSave = false,
    onResult
}) => {
    const { notify } = useNotify();
    const [zoom, setZoom] = React.useState(100);
    const [folderReady, setFolderReady] = React.useState(false);
    const [savingToFolder, setSavingToFolder] = React.useState(false);
    const previewRef = React.useRef<HTMLDivElement | null>(null);
    const portalRef = React.useRef<HTMLDivElement | null>(null);

    React.useEffect(() => {
        if (previewRef.current) {
            runOptimizePageBreaks(previewRef.current);
        }
    }, [htmlContent]);

    // O botão de salvar na pasta só aparece se o programa estiver rodando neste computador.
    React.useEffect(() => {
        if (!saveToFolder || autoSave) return;
        let active = true;
        isPdfFolderAvailable().then(ok => { if (active) setFolderReady(ok); });
        return () => { active = false; };
    }, [saveToFolder, autoSave]);

    const safeFileName = (name?: string) => {
        const base = (name || 'RELATORIO')
            .replace(/\.pdf$/i, '')
            .replace(/[\\/:*?"<>|]+/g, '')
            .trim();

        return `${base || 'RELATORIO'}.pdf`;
    };

    const saveToFolderNow = async (silentWhenUnavailable: boolean) => {
        if (!portalRef.current) return false;
        setSavingToFolder(true);
        try {
            if (silentWhenUnavailable && !(await isPdfFolderAvailable())) {
                onResult?.(false, 'o programa de salvar PDF não respondeu');
                return false;
            }
            const name = safeFileName(filename).replace(/\.pdf$/i, '');
            const result = await savePdfToFolder(name, buildPrintableDocument(portalRef.current, name));
            if (onResult) onResult(result.ok, result.erro);
            else if (result.ok) notify(`PDF salvo na pasta ${(result.pasta || '').split(/[\\/]/).pop()}.`);
            else notify(`Não foi possível salvar o PDF na pasta: ${result.erro || 'erro desconhecido'}`, 'warning');
            return result.ok;
        } finally {
            setSavingToFolder(false);
        }
    };

    // Salvamento automático: espera imagens e ajuste de páginas, salva e fecha.
    React.useEffect(() => {
        if (!autoSave) return;
        let active = true;
        const timer = setTimeout(async () => {
            await saveToFolderNow(true);
            if (active) onClose();
        }, 1500);
        return () => { active = false; clearTimeout(timer); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autoSave]);

    const handlePrint = () => {
        try {
            const originalTitle = document.title;
            const tempTitle = safeFileName(filename).replace(/\.pdf$/i, '');
            document.title = tempTitle;

            window.print();

            setTimeout(() => {
                document.title = originalTitle;
            }, 500);
        } catch (error) {
            console.error('Erro ao acionar impressão:', error);
        }
    };

    const modalContent = (
        <div
            id="print-modal-portal"
            ref={portalRef}
            className={autoSave
                ? 'fixed inset-0 z-[99999] flex items-center justify-center p-4 opacity-0 pointer-events-none'
                : 'fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200'}
            aria-hidden={autoSave || undefined}
        >
            <style>{`
                /* =========================
                   VISUALIZAÇÃO EM TELA (PREVIEW)
                ========================== */

                #report-preview-viewport {
                    flex: 1;
                    overflow: auto;
                    background: #cbd5e1;
                    padding: 60px 40px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                }

                #report-preview-content {
                    transform-origin: top center;
                    transition: transform 0.2s ease-in-out;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    width: fit-content;
                }

                .pdf-page-content {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 30px;
                    width: 100%;
                }

                .pdf-page-content > div {
                    background: white !important;
                    width: 210mm !important;
                    min-height: 297mm !important;
                    padding: 15mm !important;
                    box-shadow: 0 10px 40px rgba(0,0,0,0.15);
                    position: relative;
                    box-sizing: border-box;
                    color: #1e293b;
                    font-family: 'Inter', Arial, sans-serif;
                    overflow: hidden;
                }

                .avoid-break {
                    break-inside: avoid !important;
                    page-break-inside: avoid !important;
                }

                .force-page-break {
                    page-break-before: always !important;
                    break-before: page !important;
                }

                .report-header {
                    width: 100%;
                    margin-bottom: 20px;
                }

                .report-footer {
                    width: 100%;
                    margin-top: 20px;
                }

                #report-preview-content table {
                    border-collapse: collapse;
                    width: 100%;
                }

                #report-preview-content img {
                    max-width: 100%;
                    height: auto;
                }

                #report-preview-viewport::-webkit-scrollbar {
                    width: 10px;
                }

                #report-preview-viewport::-webkit-scrollbar-track {
                    background: transparent;
                }

                #report-preview-viewport::-webkit-scrollbar-thumb {
                    background: #94a3b8;
                    border-radius: 10px;
                    border: 2px solid #cbd5e1;
                }

                /* Orçamento: Título 4 em negrito */
                .pdf-page-content .budget-text h4 {
                    font-weight: 700;
                    color: #0f172a;
                }

                /* Tipografia do preview para ficar próxima do editor */
                .pdf-page-content p,
                .pdf-page-content .ql-editor-print p {
                    margin-top: 0 !important;
                    margin-bottom: 10px !important;
                    line-height: 1.15 !important;
                }

                .pdf-page-content h1, .pdf-page-content h2, .pdf-page-content h3,
                .pdf-page-content h4, .pdf-page-content h5, .pdf-page-content h6 {
                    margin-top: 15px !important;
                    margin-bottom: 5px !important;
                    line-height: 1.2 !important;
                    break-after: avoid !important;
                    page-break-after: avoid !important;
                }

                .pdf-page-content ul {
                    list-style-type: disc !important;
                    margin-top: 0 !important;
                    margin-bottom: 8px !important;
                    padding-left: 1.25em !important;
                }

                .pdf-page-content ol {
                    list-style-type: none !important;
                    margin-top: 0 !important;
                    margin-bottom: 8px !important;
                    padding-left: 0 !important;
                }
                .pdf-page-content ol li {
                    display: block;
                    position: relative;
                    padding-left: 2.5em !important;
                    margin-bottom: 4px !important;
                    line-height: 1.5 !important;
                    counter-increment: budget-global-counter;
                }
                .pdf-page-content ol li::before {
                    content: counter(budget-global-counter) ".";
                    position: absolute;
                    left: 0;
                    font-weight: 800;
                    color: #0f172a;
                    width: 2em;
                    text-align: right;
                }
                .print-description-content {
                    counter-reset: budget-global-counter;
                }

                /* cada bloco de texto reinicia a numeração das listas no 1 */
                .print-description-content .ql-editor-print {
                    counter-reset: budget-global-counter;
                }


                .pdf-page-content > div > *:first-child {
                    margin-top: 0 !important;
                }

                /* =========================
                   ESTILOS DE IMPRESSÃO (PDF)
                ========================== */
                @media print {
                    html, body {
                        margin: 0 !important;
                        padding: 0 !important;
                        background: white !important;
                        overflow: visible !important;
                    }

                    body > *:not(#print-modal-portal) {
                        display: none !important;
                    }

                    #print-modal-portal {
                        position: static !important;
                        inset: auto !important;
                        padding: 0 !important;
                        margin: 0 !important;
                        background: white !important;
                        display: block !important;
                        overflow: visible !important;
                        backdrop-filter: none !important;
                    }

                    #report-preview-wrapper {
                        box-shadow: none !important;
                        border: none !important;
                        border-radius: 0 !important;
                        height: auto !important;
                        width: auto !important;
                        max-width: none !important;
                        display: block !important;
                        background: white !important;
                        overflow: visible !important;
                    }

                    .no-print,
                    .sticky,
                    #report-preview-wrapper > div:first-child,
                    #report-preview-wrapper > div:last-child {
                        display: none !important;
                    }

                    #report-preview-viewport {
                        background: white !important;
                        padding: 0 !important;
                        margin: 0 !important;
                        display: block !important;
                        width: 100% !important;
                        height: auto !important;
                        overflow: visible !important;
                    }

                    #report-preview-content {
                        transform: none !important;
                        display: block !important;
                        width: 100% !important;
                        margin: 0 !important;
                        padding: 0 !important;
                    }

                    .pdf-page-content {
                        gap: 0 !important;
                        display: block !important;
                        width: 100% !important;
                    }

                    .pdf-page-content > div {
                        box-shadow: none !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        width: 100% !important;
                        min-height: auto !important;
                        max-width: none !important;
                        page-break-after: always !important;
                        break-after: page !important;
                        display: block !important;
                        box-sizing: border-box !important;
                        background: white !important;
                        overflow: visible !important;
                    }

                    .pdf-page-content p,
                    .pdf-page-content .ql-editor-print p {
                        margin-top: 0 !important;
                        margin-bottom: 10px !important;
                        line-height: 1.15 !important;
                    }

                    .pdf-page-content h1, .pdf-page-content h2, .pdf-page-content h3,
                    .pdf-page-content h4, .pdf-page-content h5, .pdf-page-content h6 {
                        margin-top: 15px !important;
                        margin-bottom: 5px !important;
                        line-height: 1.2 !important;
                        break-after: avoid !important;
                        page-break-after: avoid !important;
                    }

                    .pdf-page-content ul {
                        list-style-type: disc !important;
                        margin-top: 0 !important;
                        margin-bottom: 8px !important;
                        padding-left: 1.25em !important;
                    }
                    .pdf-page-content p,
                    .pdf-page-content .ql-editor-print p {
                        margin-top: 0 !important;
                        margin-bottom: 10px !important;
                        line-height: 1.15 !important;
                    }

                    .pdf-page-content h1, .pdf-page-content h2, .pdf-page-content h3,
                    .pdf-page-content h4, .pdf-page-content h5, .pdf-page-content h6 {
                        margin-top: 15px !important;
                        margin-bottom: 5px !important;
                        line-height: 1.2 !important;
                        break-after: avoid !important;
                        page-break-after: avoid !important;
                    }

                    .pdf-page-content ul {
                        list-style-type: disc !important;
                        margin-top: 0 !important;
                        margin-bottom: 8px !important;
                        padding-left: 1.25em !important;
                    }

                    .pdf-page-content ol {
                        list-style-type: none !important;
                        margin-top: 0 !important;
                        margin-bottom: 8px !important;
                        padding-left: 0 !important;
                    }
                    .pdf-page-content ol li {
                        display: block;
                        position: relative;
                        padding-left: 2.5em !important;
                        margin-bottom: 4px !important;
                        line-height: 1.5 !important;
                        counter-increment: budget-global-counter;
                    }
                    .pdf-page-content ol li::before {
                        content: counter(budget-global-counter) ".";
                        position: absolute;
                        left: 0;
                        font-weight: 800;
                        color: #0f172a;
                        width: 2em;
                        text-align: right;
                    }
                    .print-description-content {
                        counter-reset: budget-global-counter;
                    }

                    /* cada bloco de texto reinicia a numeração das listas no 1 */
                    .print-description-content .ql-editor-print {
                        counter-reset: budget-global-counter;
                    }


                    .pdf-page-content > div > *:first-child {
                        margin-top: 0 !important;
                    }

                    .pdf-page-content > div:last-child {
                        page-break-after: auto !important;
                        break-after: auto !important;
                    }

                    .pdf-page-content > div > * {
                        box-sizing: border-box !important;
                    }

                    * {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                        color-adjust: exact !important;
                    }

                    @page {
                        size: A4;
                        margin: 15mm 15mm 15mm 15mm;

                        /* Ocupa o topo para o navegador não imprimir data e título ali */
                        @top-center {
                            content: " ";
                        }

                        @bottom-center {
                            content: "Página " counter(page) " de " counter(pages);
                            font-size: 10px;
                            color: #475569;
                            font-family: Arial, sans-serif;
                        }
                    }
                }
            `}</style>

            <div
                id="report-preview-wrapper"
                className="bg-slate-200 dark:bg-slate-950 rounded-2xl shadow-2xl w-full max-w-6xl h-[95vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 duration-500"
            >
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 sticky top-0 z-10 no-print">
                    <div>
                        <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">{title}</h3>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Ambiente de Visualização Profissional
                        </p>
                    </div>

                    <div className="flex items-center gap-6">
                        <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-1 gap-1">
                            <button
                                onClick={() => setZoom(Math.max(30, zoom - 10))}
                                className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded transition-colors text-slate-600 dark:text-slate-300"
                                title="Afastar"
                                type="button"
                            >
                                <ZoomOut size={18} />
                            </button>

                            <span className="text-xs font-bold text-slate-500 w-12 text-center">
                                {zoom}%
                            </span>

                            <button
                                onClick={() => setZoom(Math.min(200, zoom + 10))}
                                className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded transition-colors text-slate-600 dark:text-slate-300"
                                title="Aproximar"
                                type="button"
                            >
                                <ZoomIn size={18} />
                            </button>

                            <div className="w-px h-4 bg-slate-300 dark:bg-slate-600 mx-1" />

                            <button
                                onClick={() => setZoom(100)}
                                className="p-1.5 hover:bg-white dark:hover:bg-slate-700 rounded transition-colors text-slate-600 dark:text-slate-300"
                                title="Resetar Zoom"
                                type="button"
                            >
                                <Maximize size={18} />
                            </button>
                        </div>

                        <div className="flex items-center gap-3">
                            {folderReady && (
                                <button
                                    onClick={() => saveToFolderNow(false)}
                                    type="button"
                                    disabled={savingToFolder}
                                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-all font-bold shadow-md hover:shadow-lg active:scale-95"
                                    title="Salva o PDF direto na pasta Orçamentos, sem abrir a janela de impressão"
                                >
                                    {savingToFolder ? <Loader2 size={18} className="animate-spin" /> : <FolderDown size={18} />}
                                    {savingToFolder ? 'SALVANDO...' : 'SALVAR NA PASTA'}
                                </button>
                            )}
                            <button
                                onClick={handlePrint}
                                type="button"
                                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-all font-bold shadow-md hover:shadow-lg active:scale-95"
                            >
                                <Printer size={18} />
                                EXPORTAR PDF
                            </button>

                            <button
                                onClick={onClose}
                                type="button"
                                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all active:scale-90"
                            >
                                <X size={24} />
                            </button>
                        </div>
                    </div>
                </div>

                <div id="report-preview-viewport">
                    <div
                        ref={previewRef}
                        id="report-preview-content"
                        style={{ transform: `scale(${zoom / 100})` }}
                        dangerouslySetInnerHTML={{ __html: htmlContent }}
                    />
                </div>

                <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end z-10 no-print">
                    <button
                        onClick={onClose}
                        type="button"
                        className="px-6 py-2 text-slate-600 dark:text-slate-400 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all"
                    >
                        FECHAR
                    </button>
                </div>
            </div>
        </div>
    );

    return createPortal(modalContent, document.body);
};

export default ReportPreview;