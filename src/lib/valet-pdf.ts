type Html2Pdf = typeof import('html2pdf.js')

/**
 * Audit fix (§5.5 / valet-pdf XSS): every user-controlled value interpolated
 * into the PDF/print HTML (document content is raw free text stored by
 * PATCH /api/valet/documents/[id]) MUST pass through esc() — the document
 * used to be injected via innerHTML / document.write with zero escaping, so
 * `<img onerror=…>` in document content executed in the app origin.
 */
function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

let html2pdfModule: Html2Pdf | null = null
let html2pdfLoading: Promise<Html2Pdf> | null = null

async function getHtml2Pdf(): Promise<Html2Pdf> {
  if (html2pdfModule) return html2pdfModule
  if (html2pdfLoading) return html2pdfLoading
  html2pdfLoading = (async () => {
    const mod = await import('html2pdf.js')
    html2pdfModule = mod
    return mod
  })()
  return html2pdfLoading
}

export interface PdfGenerationOptions {
  title?: string
  filename?: string
  caseInfo?: {
    internalNumber: string
    clientName: string
    courtName?: string | null
    courtCaseNumber?: string | null
  }
  templateName?: string
  disclaimer?: string
  status?: string
}

/**
 * Build a styled HTML element from raw document content, then convert it to PDF.
 * Works entirely client-side — no server round-trip needed for the PDF bytes.
 */
export async function generateDocumentPdf(
  content: string,
  options: PdfGenerationOptions = {}
): Promise<Blob> {
  const {
    title = 'مستند قانوني',
    caseInfo,
    templateName,
    disclaimer,
    status,
  } = options

  // Build a styled container
  const container = document.createElement('div')
  container.setAttribute('dir', 'rtl')
  container.setAttribute('lang', 'ar')
  container.style.cssText = `
    font-family: 'Noto Sans Arabic', 'Noto Sans SC', 'Arial', sans-serif;
    direction: rtl;
    text-align: right;
    color: #1a1a1a;
    line-height: 1.9;
    font-size: 13px;
    padding: 40px 50px;
    background: white;
    width: 210mm;
    min-height: 297mm;
  `

  // Header section
  let headerHtml = ''
  if (caseInfo) {
    headerHtml = `
      <div style="border-bottom: 2px solid #1e40af; padding-bottom: 12px; margin-bottom: 24px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start;">
          <div>
            <h1 style="font-size: 16px; font-weight: 700; color: #1e40af; margin: 0 0 4px 0;">${esc(title)}</h1>
            ${templateName ? `<p style="font-size: 11px; color: #6b7280; margin: 0;">النموذج: ${esc(templateName)}</p>` : ''}
          </div>
          <div style="text-align: left; font-size: 11px; color: #6b7280;">
            <p style="margin: 0;">رقم القضية: ${esc(caseInfo.internalNumber)}</p>
            ${caseInfo.courtCaseNumber ? `<p style="margin: 0;">رقم الدعوى: ${esc(caseInfo.courtCaseNumber)}</p>` : ''}
            ${caseInfo.courtName ? `<p style="margin: 0;">المحكمة: ${esc(caseInfo.courtName)}</p>` : ''}
            <p style="margin: 0;">الموكل: ${esc(caseInfo.clientName)}</p>
          </div>
        </div>
      </div>
    `
  } else {
    headerHtml = `
      <div style="border-bottom: 2px solid #1e40af; padding-bottom: 12px; margin-bottom: 24px;">
        <h1 style="font-size: 16px; font-weight: 700; color: #1e40af; margin: 0;">${esc(title)}</h1>
        ${templateName ? `<p style="font-size: 11px; color: #6b7280; margin: 4px 0 0 0;">النموذج: ${esc(templateName)}</p>` : ''}
      </div>
    `
  }

  // Status badge
  let statusHtml = ''
  if (status && status !== 'مسودة') {
    const color = status === 'معتمد داخلياً' || status === 'تم تصديره' ? '#059669' : '#d97706'
    statusHtml = `<div style="display: inline-block; background: ${color}15; color: ${color}; border: 1px solid ${color}40; border-radius: 4px; padding: 2px 10px; font-size: 10px; margin-bottom: 16px;">${esc(status)}</div>`
  }

  // Body — convert newlines to paragraphs (content is raw user text → escape)
  const bodyParagraphs = content
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => `<p style="margin: 0 0 8px 0; text-align: justify;">${esc(line)}</p>`)
    .join('')

  // Footer / disclaimer
  let footerHtml = ''
  if (disclaimer) {
    footerHtml = `
      <div style="margin-top: 40px; padding-top: 12px; border-top: 1px solid #e5e7eb;">
        <p style="font-size: 10px; color: #9ca3af; text-align: center;">${esc(disclaimer)}</p>
      </div>
    `
  }
  const dateStr = new Date().toLocaleDateString('ar-AE', {
    year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
  })
  footerHtml += `
    <p style="font-size: 9px; color: #d1d5db; text-align: center; margin-top: 8px;">تم التوليد آلياً بواسطة منظومة WakeelyPro — ${dateStr}</p>
  `

  container.innerHTML = headerHtml + statusHtml + bodyParagraphs + footerHtml

  // Temporarily append to DOM (required by html2pdf)
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '0'
  document.body.appendChild(container)

  try {
    const html2pdf = await getHtml2Pdf()
    const blob: Blob = await html2pdf.default()
      .set({
        margin: [10, 10, 15, 10],
        filename: options.filename || `${title}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, letterRendering: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' as const },
      })
      .from(container)
      .outputPdf('blob')

    return blob
  } finally {
    document.body.removeChild(container)
  }
}

/**
 * Trigger browser download of a Blob as a file.
 */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  setTimeout(() => {
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, 100)
}

/**
 * Combined: generate PDF and download it.
 */
export async function downloadDocumentPdf(
  content: string,
  options: PdfGenerationOptions = {}
) {
  const filename = options.filename || `${options.title || 'مستند قانوني'}.pdf`
  const blob = await generateDocumentPdf(content, options)
  downloadBlob(blob, filename)
}

/**
 * Generate PDF and return a data URL (for preview or upload).
 */
export async function generatePdfDataUrl(
  content: string,
  options: PdfGenerationOptions = {}
): Promise<string> {
  const blob = await generateDocumentPdf(content, options)
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

/* ------------------------------------------------------------------ */
/*  Print helper                                                       */
/* ------------------------------------------------------------------ */

/**
 * Build a print-friendly container and trigger window.print().
 */
export function printDocument(
  content: string,
  options: PdfGenerationOptions = {}
) {
  const {
    title = 'مستند قانوني',
    caseInfo,
    templateName,
    disclaimer,
  } = options

  const printWindow = window.open('', '_blank', 'width=800,height=1000')
  if (!printWindow) {
    alert('يرجى السماح بالنوافذ المنبثقة لاستخدام الطباعة')
    return
  }

  let headerHtml = ''
  if (caseInfo) {
    headerHtml = `
      <div style="border-bottom: 2px solid #1e40af; padding-bottom: 12px; margin-bottom: 24px;">
        <div style="display: flex; justify-content: space-between; align-items: flex-start;">
          <div>
            <h1 style="font-size: 16px; font-weight: 700; color: #1e40af; margin: 0 0 4px 0;">${esc(title)}</h1>
            ${templateName ? `<p style="font-size: 11px; color: #6b7280; margin: 0;">النموذج: ${esc(templateName)}</p>` : ''}
          </div>
          <div style="text-align: left; font-size: 11px; color: #6b7280;">
            <p style="margin: 0;">رقم القضية: ${esc(caseInfo.internalNumber)}</p>
            ${caseInfo.courtCaseNumber ? `<p style="margin: 0;">رقم الدعوى: ${esc(caseInfo.courtCaseNumber)}</p>` : ''}
            ${caseInfo.courtName ? `<p style="margin: 0;">المحكمة: ${esc(caseInfo.courtName)}</p>` : ''}
            <p style="margin: 0;">الموكل: ${esc(caseInfo.clientName)}</p>
          </div>
        </div>
      </div>
    `
  } else {
    headerHtml = `
      <div style="border-bottom: 2px solid #1e40af; padding-bottom: 12px; margin-bottom: 24px;">
        <h1 style="font-size: 16px; font-weight: 700; color: #1e40af; margin: 0;">${esc(title)}</h1>
      </div>
    `
  }

  const bodyParagraphs = content
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => `<p style="margin: 0 0 8px 0; text-align: justify;">${esc(line)}</p>`)
    .join('')

  let footerHtml = ''
  if (disclaimer) {
    footerHtml = `<div style="margin-top: 40px; padding-top: 12px; border-top: 1px solid #e5e7eb;"><p style="font-size: 10px; color: #9ca3af; text-align: center;">${esc(disclaimer)}</p></div>`
  }

  printWindow.document.write(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>${esc(title)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+Arabic:wght@400;600;700&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Noto Sans Arabic', 'Arial', sans-serif;
      direction: rtl;
      text-align: right;
      color: #1a1a1a;
      line-height: 1.9;
      font-size: 13px;
      padding: 40px 50px;
    }
    @media print {
      body { padding: 20px 30px; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  ${headerHtml}
  ${bodyParagraphs}
  ${footerHtml}
  <script>
    window.onload = function() {
      window.print();
      window.onafterprint = function() { window.close(); };
    }
  </script>
</body>
</html>`)
  printWindow.document.close()
}
